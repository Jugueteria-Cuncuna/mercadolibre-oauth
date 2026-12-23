import {Expired,expired,retryGet} from '../oauth/recovery.mjs';
// Manual only. Plan the entire batch with read access before enabling any write.
import {readFileSync, realpathSync, statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {selectWarehouse, stores, warehouseStock} from './warehouse.mjs';
import {cipher, relayClient, withRecovery} from '../oauth/seller.mjs';

const api = 'https://api.mercadolibre.com';
const operations = ['import', 'inventory', 'prices', 'update', 'pictures'];
export class Problem extends Error {}
function check(ok, message) { if (!ok) throw new Problem(message); }
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function inputCSV(value) {
  // The web form is a single-line field. Accept backslash-n there for short batches.
  if (!value.includes('\n') && value.includes('\\n')) return value.replaceAll('\\n','\n');
  if (!/^batches\/[a-zA-Z0-9_-]+\.csv$/.test(value)) return value;
  const path = resolve(value);
  check(realpathSync(path) === path && statSync(path).isFile() && statSync(path).size <= 8000000,
    'Expected a regular CSV under batches.');
  return readFileSync(path, 'utf8');
}

export function parseCSV(op, text) {
  check(operations.includes(op), 'Choose a product operation.');
  check(typeof text === 'string' && text.trim() && !/APP_USR-|Bearer\s|(?:access_token|refresh_token|client_secret)\s*[=:]/i.test(text),
    'Missing CSV or suspected credentials.');
  const {status,stdout,stderr} = spawnSync('python3', ['-I', fileURLToPath(new URL('csv_tool.py', import.meta.url)), 'parse', op],
    {input:text, encoding:'utf8', maxBuffer:18000000, env:{PATH:process.env.PATH}});
  if (status !== 0) {
    const reason = stderr?.trim() || '';
    throw new Problem(/^[a-zA-Z0-9 .-]{1,90}$/.test(reason) ? reason : 'CSV validation failed.');
  }
  return JSON.parse(stdout);
}

function integer(value, min=0) {
  check(typeof value === 'string' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) &&
    Number(value) >= min, 'Expected a whole number with no currency or separators.');
  return Number(value);
}

function creation(row) {
  check(row.family_name && /^MLC\d+$/.test(row.category_id), 'Missing family name or invalid category.');
  check(/^https:\/\/[^\s/]+\/.+$/i.test(row.picture_url), 'Use an HTTPS picture URL.');
  const picture = new URL(row.picture_url);
  check(!picture.username && !picture.password, 'Invalid picture URL.');
  const attributes = [];
  for (const [field,id] of [['brand','BRAND'],['sku','SELLER_SKU'],['gtin','GTIN']]) {
    if (row[field]) attributes.push({id,value_name:row[field]});
  }
  if (row.attributes_json) {
    let extras;
    try { extras = JSON.parse(row.attributes_json); } catch { throw new Problem('Invalid attributes_json.'); }
    check(Array.isArray(extras), 'Expected an array of additional attributes.');
    for (const a of extras) {
      check(a && typeof a.id==='string' && /^[A-Z0-9_]+$/.test(a.id) &&
        !attributes.some(x=>x.id===a.id) && (a.value_name || a.value_id) &&
        Object.entries(a).every(([k,v])=>['id','value_id','value_name'].includes(k) && typeof v==='string'),
        'Invalid or repeated attribute.');
      attributes.push(a);
    }
  }
  check(['new','used'].includes(row.condition || 'new') && /^[a-z_]+$/.test(row.listing_type_id || 'gold_special'),
    'Invalid condition or listing type.');
  return {family_name:row.family_name, category_id:row.category_id, currency_id:'CLP', price:integer(row.price,1),
    available_quantity:integer(row.available_quantity), condition:row.condition || 'new', buying_mode:'buy_it_now',
    listing_type_id:row.listing_type_id || 'gold_special', pictures:[{source:row.picture_url}], attributes};
}

async function automatedPrices(get, seller) {
  const ids = new Set();
  for (let offset=0;;) {
    const page = await get('/pricing-automation/users/'+seller+'/items?offset='+offset+'&limit=100');
    check(Array.isArray(page?.items) && Number.isSafeInteger(page.paging?.total) && page.paging.total>=0,
      'Cannot verify pricing automation.');
    for (const id of page.items) {
      check(typeof id==='string' && /^MLC\d+$/.test(id) && !ids.has(id), 'Invalid automation response.');
      ids.add(id);
    }
    offset += page.items.length;
    if (offset===page.paging.total) return ids;
    check(page.items.length && offset<page.paging.total, 'Incomplete automation response.');
  }
}

const catalogPhotoHosts = new Set(['yek5shop.sirv.com', 'zayndrm.sirv.com', 'ik.imagekit.io']);
const pictureId = /^[a-zA-Z0-9_-]{1,100}$/;
function galleryIDs(item) {
  check(Array.isArray(item.pictures) && item.pictures.length>0 &&
    item.pictures.every(p=>p && typeof p.id==='string' && pictureId.test(p.id)),
    'Invalid current gallery.');
  const ids = item.pictures.map(p=>p.id);
  check(new Set(ids).size===ids.length,'Duplicate photo IDs.');
  return ids;
}
async function photoDigest(source,mediaHttp) {
  let url;
  try { url = new URL(source); } catch { throw new Problem('Invalid picture URL.'); }
  check(url.protocol==='https:' && catalogPhotoHosts.has(url.hostname) && !url.username && !url.password &&
    !url.port && !url.search && !url.hash && /\.jpe?g$/i.test(url.pathname) &&
    (url.hostname!=='ik.imagekit.io'||url.pathname.startsWith('/6hepxee400/')),
    'Use a versioned HTTPS JPG from a catalog host.');
  const r=await mediaHttp(url.href,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Accept:'image/jpeg'}});
  check(r.ok && /^image\/jpeg(?:;|$)/i.test(r.headers.get('content-type')||''), 'Photo not an accessible JPEG.');
  check(Number(r.headers.get('content-length')||0)<=2000000,'Photo exceeds 2 MB.');
  const parts=[];let size=0;
  for await (const part of r.body) {
    size+=part.length;check(size<=2000000,'Photo exceeds 2 MB.');parts.push(Buffer.from(part));
  }
  const raw=Buffer.concat(parts);
  check(raw.length>=12 && raw.readUInt16BE(0)===0xffd8,'Invalid JPEG header.');
  // Inspect SOF marker dimensions without decoding or changing pixels.
  let width=0,height=0;
  for(let i=2;i+7<raw.length;){
    check(raw[i++]===0xff,'Invalid JPEG marker.');
    while(raw[i]===0xff)i++;
    const marker=raw[i++];
    if(marker===0xda || marker===0xd9)break;
    check(i+2<=raw.length,'Truncated JPEG segment.');
    const len=raw.readUInt16BE(i);
    check(len>=2 && i+len<=raw.length,'Truncated JPEG segment.');
    if([0xc0,0xc1,0xc2].includes(marker)){
      check(len>=8,'Invalid JPEG dimensions.');
      height=raw.readUInt16BE(i+3);width=raw.readUInt16BE(i+5);break;
    }
    i+=len;
  }
  check(width===height && width>=500 && width<=2200, 'Use a square JPEG, 500–2200 px.');
  return createHash('sha256').update(raw).digest('hex');
}
async function plan(op, rows, seller, me, get, mediaHttp) {
  const seen = new Set(), pools = new Set(), skus = new Set(), categories = new Map(), planned = [];
  const blocked = op==='prices' ? await automatedPrices(get,seller) : null;
  const managed=me.tags?.includes('warehouse_management');
  const warehouses=managed && op==='import' ? await stores(seller,get,check) : null;
  for (const {record,values:row} of rows) {
    try {
      check(!row.store_id || managed, 'Unexpected store_id for a single-address seller.');
      if (op==='import') {
        const body = creation(row);
        const key = fingerprint(body);
        check(!seen.has(key) && !(row.sku && skus.has(row.sku)), 'Duplicate import or SKU in batch.');
        seen.add(key);
        if (row.sku) skus.add(row.sku);
        if (!categories.has(body.category_id)) categories.set(body.category_id, await get('/categories/'+body.category_id));
        const category = categories.get(body.category_id);
        check(category?.id===body.category_id && category.settings?.listing_allowed!==false &&
          !category.children_categories?.length, 'Use a valid leaf category that accepts listings.');
        check(!category.settings?.max_title_length || body.family_name.length<=category.settings.max_title_length,
          'Family name exceeds category limit.');
        if (managed) {
          const warehouse=selectWarehouse(warehouses,row.store_id,check);
          body.stock_locations=[{...warehouse,quantity:body.available_quantity}];
          delete body.available_quantity;
        }
        planned.push({record,method:'POST',path:managed?'/items/multiwarehouse':'/items',body});
        continue;
      }

      const id = row.id;
      check(/^MLC\d+$/.test(id) && !seen.has(id), 'Invalid or repeated listing ID.');
      seen.add(id);
      let path = '/items/'+id;
      const item = await get(path);
      check(item?.id===id && item.site_id==='MLC' && String(item.seller_id)===seller, 'Seller or site mismatch.');
      check(['active','paused'].includes(item.status), 'Listing is not active or paused.');
      const before = {status:item.status,user_product_id:item.user_product_id};
      const body = {};
      if (op==='inventory') {
        check(!item.variations?.length && item.shipping?.logistic_type!=='fulfillment',
          'Use explicit variation or fulfillment management for this listing.');
        const pool = item.user_product_id || id;
        check(!pools.has(pool), 'Shared stock already targeted in this batch.');
        pools.add(pool);
        before.available_quantity = item.available_quantity;
        check(row.available_quantity===undefined || integer(row.available_quantity)===item.available_quantity,
          'Current stock differs from CSV. Export again.');
        const quantity=integer(row.new_quantity);
        if (managed) {
          const stock=await warehouseStock(item,seller,row.store_id,quantity,get,check);
          if (stock) planned.push({record,method:'PUT',...stock});
          continue;
        }
        body.available_quantity = quantity;
      } else if (op==='prices') {
        check(!blocked.has(id) && item.currency_id==='CLP' && !item.variations?.length,
          'Automated, non-CLP or variant price cannot be changed here.');
        before.price = item.price;
        check(row.price===undefined || integer(row.price,1)===item.price, 'Current price differs from CSV. Export again.');
        body.price = integer(row.new_price,1);
      } else if (op==='pictures') {
        check(row.sku && Array.isArray(item.attributes) &&
          item.attributes.filter(a=>a.id==='SELLER_SKU').length===1 &&
          item.attributes.find(a=>a.id==='SELLER_SKU').value_name===row.sku,
          'Seller SKU mismatch.');
        check(item.catalog_listing===false && !item.catalog_product_id && !item.variations?.length,
          'Catalog or variation images require explicit management.');
        const ids=galleryIDs(item);
        check(ids[0]===row.expected_primary_id,'Primary photo changed. Export again.');
        if (item.user_product_id) {
          check(/^MLCU\d+$/.test(item.user_product_id),'Unexpected user product ID.');
          const siblings=await get('/users/'+seller+'/items/search?user_product_id='+item.user_product_id+'&limit=50');
          check(siblings?.paging?.total===1 && Array.isArray(siblings.results) &&
            siblings.results.length===1 && siblings.results[0]===id,
            'Shared user product. No photo write.');
        }
        before.picture_ids=ids;
        before.price=item.price;before.available_quantity=item.available_quantity;
        before.source_sha256=await photoDigest(row.new_primary_picture_url,mediaHttp);
        body.pictures=[{source:row.new_primary_picture_url},...ids.slice(1).map(id=>({id}))];
      } else if (row.new_description) {
        check(!row.new_status && !row.new_family_name, 'Send a description separately from item edits.');
        path += '/description';
        before.plain_text = (await get(path)).plain_text;
        body.plain_text = row.new_description;
      } else {
        if (row.new_status) {
          check(['active','paused'].includes(row.new_status), 'Use active or paused.');
          body.status = row.new_status;
        }
        if (row.new_family_name) {
          check(item.family_name, 'Listing does not have a family name.');
          before.family_name = item.family_name;
          body.family_name = row.new_family_name;
        }
      }
      check(Object.keys(body).length, 'No product changes.');
      if (Object.keys(body).some(k=>before[k]!==body[k])) planned.push({record,method:'PUT',path,before,body});
    } catch (error) {
      throw new Problem('Record '+record+' — '+(error instanceof Problem ? error.message : 'Invalid data or failed read.'));
    }
  }
  return planned;
}

export async function batch({op,csv,secret,dryRun=true,confirmation='',attempt='1',
  relay=relayClient(),http=fetch,mediaHttp=fetch,now=Date.now,log=console.log}) {
  check(typeof dryRun==='boolean' && (dryRun ? !confirmation : attempt==='1' && /^APPLY [a-f0-9]{64}$/.test(confirmation)),
    'Preview first. Live writes require the exact preview confirmation on the first attempt.');
  const rows = parseCSV(op,csv);
  check(op!=='pictures' || rows.length===1,'One reviewed listing per photo update.');
  const first = await relay('read');
  const {seller,envelope,version} = first;
  check(typeof seller==='string' && /^\d+$/.test(seller) && envelope && Number.isSafeInteger(version), 'Missing connection.');
  const grant = cipher(secret,seller).open(envelope);
  const token=grant.access_token;
  check(!grant.pending && typeof token==='string' && token && !/\s/.test(token) && Number.isSafeInteger(grant.expires),
    'Incomplete seller connection.');
  check(![token,secret,grant.refresh_token,envelope].some(s=>s && csv.includes(s)), 'Credential in CSV.');
  let reads=0, writes=0, approved=false;
  async function request(path,method='GET',body,stockVersion,includeVersion=false) {
    if(method==='GET' && !approved && !writes && grant.expires<=now())
      throw Object.assign(new Expired('Expired.'),{revision:version});
    check(grant.expires>now()+15000, 'Token expired or expiring. No renewal attempted.');
    const opts={method, redirect:'error', signal:AbortSignal.timeout(20000), headers:{Authorization:'Bearer '+token}};
    if (method==='GET') reads++;
    else {
      check(!dryRun && approved && ((method==='POST' && ['/items','/items/multiwarehouse'].includes(path)) ||
        (method==='PUT' && /^\/items\/MLC\d+(?:\/description)?$/.test(path)) ||
        (method==='PUT' && /^\/user-products\/MLCU\d+\/stock\/type\/seller_warehouse$/.test(path) &&
          typeof stockVersion==='string' && /^\d+$/.test(stockVersion))), 'Write denied.');
      if (stockVersion) opts.headers['x-version']=stockVersion;
      opts.headers['Content-Type']='application/json';
      opts.body=JSON.stringify(body);
      writes++;
    }
    const response=method==='GET'?await retryGet(http,api+path,opts):await http(api+path,opts);
    if(method==='GET' && !approved && !writes && await expired(response))
      throw Object.assign(new Expired('Expired.'),{revision:version});
    check(response.ok, method+' failed with HTTP '+response.status+'.');
    const data=response.status===204 ? {} : await response.json();
    return includeVersion ? {data,version:response.headers.get('x-version')} : data;
  }
  async function unchanged() {
    const last=await relay('read');
    check(last.version===version && last.envelope===envelope && last.seller===seller, 'Connection changed. Stop.');
  }
  const me=await request('/users/me');
  check(String(me.id)===seller && me.site_id==='MLC', 'Unexpected seller or site.');
  const plans=await plan(op,rows,seller,me,(path,version=false)=>request(path,'GET',undefined,undefined,version),mediaHttp);
  await unchanged();
  const digest=fingerprint({seller,op,plans,rows});
  if (dryRun) {
    log('DRY RUN '+op+' — '+rows.length+' rows, '+plans.length+' planned, '+reads+' GET, 0 writes. Stored grant unchanged.');
    for (const p of plans.slice(0,20)) {
      log('Record '+p.record+' would send '+p.method+' '+p.path+' ('+Object.keys(p.body).join(', ')+')');
    }
    if (plans.length) log('Batch fingerprint '+digest);
  } else {
    check(plans.length && confirmation==='APPLY '+digest, 'Batch or current values changed. Preview again.');
    approved=true;
    for (const p of plans) {
      try {
        const result=await request(p.path,p.method,p.body,p.version);
        check(!result?.warning && !result?.warnings?.length, 'API warning.');
        if (p.method==='POST') check(/^MLC\d+$/.test(result.id) && String(result.seller_id)===seller, 'Unconfirmed creation.');
        if (op==='prices') check(result.price===p.body.price,'Unconfirmed price.');
        if (op==='pictures') {
          log('Accepted primary picture request.');
          const expectedId=result?.pictures?.[0]?.id;
          const actual=await request(p.path);
          const ids=galleryIDs(actual);
          check(actual.id===p.path.split('/').pop() && String(actual.seller_id)===seller &&
            actual.site_id==='MLC' && actual.user_product_id===p.before.user_product_id &&
            actual.price===p.before.price && actual.available_quantity===p.before.available_quantity &&
            actual.status===p.before.status && ids.length===p.before.picture_ids.length &&
            ids[0]!==p.before.picture_ids[0] && ids[0]===expectedId &&
            ids.slice(1).every((id,i)=>id===p.before.picture_ids[i+1]),'Gallery verification pending.');
          log('Gallery verified. New public picture ID '+ids[0]);
          const u=actual.pictures[0].secure_url;
          if(typeof u==='string' && /^https:\/\/http2\.mlstatic\.com\/[A-Za-z0-9_.-]+$/.test(u))
            log('New public picture URL '+u);
        }
        log('Accepted record '+p.record+(p.method==='POST' ? ' '+result.id : ''));
      } catch {
        throw new Problem('Stopped at record '+p.record+'. Verify earlier rows and this row before resubmitting.');
      }
    }
    await unchanged();
  }
  return {digest,reads,writes,planned:plans.length};
}

export function runBatch(options){
  return withRecovery(relay=>batch({...options,relay}),{secret:options.secret});
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const env=process.env;
    const inputs=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8')).inputs;
    check(env.GITHUB_EVENT_NAME==='workflow_dispatch' && env.GITHUB_REF==='refs/heads/main' &&
      inputs.export_catalog!=='true' && inputs.replace!=='true' && !inputs.pairing,
      'Do not combine product operations, export or pairing.');
    await runBatch({op:inputs.product_operation,csv:inputCSV(inputs.product_csv || ''),secret:env.MELI_CLIENT_SECRET,
      dryRun:inputs.dry_run!=='false',confirmation:inputs.confirmation || '',attempt:env.GITHUB_RUN_ATTEMPT});
  } catch (error) {
    console.error('::error::'+(error instanceof Problem ? error.message : 'Product operation stopped. Check inputs and seller access.'));
    process.exitCode=1;
  }
}
