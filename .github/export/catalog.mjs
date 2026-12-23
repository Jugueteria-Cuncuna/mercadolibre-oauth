import {Expired,expired} from '../oauth/recovery.mjs';
// Manual catalog export. Only the CLI coordinator may recover a confirmed expiry once.
import {readFileSync, openSync, closeSync, writeFileSync, renameSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {cipher, relayClient, withRecovery} from '../oauth/seller.mjs';

const api = 'https://api.mercadolibre.com';
const itemId = /^MLC[0-9]+$/;
class ExportError extends Error {}
function check(ok, reason) {
  if (!ok) throw new ExportError(reason);
}

// Only include named product fields, even inside arrays. Never copy the user profile or raw API body.
const fields = ('id site_id title family_name category_id domain_id user_product_id catalog_product_id ' +
  'catalog_listing condition buying_mode listing_type_id currency_id price base_price original_price ' +
  'available_quantity initial_quantity sold_quantity status permalink thumbnail warranty date_created last_updated').split(' ');
const scalar = (row, names) => Object.fromEntries(names.filter(k => Object.hasOwn(row,k) &&
  (row[k] === null || ['string','number','boolean'].includes(typeof row[k]))).map(k => [k, row[k]]));
const attributes = values => (values ?? []).map(v => scalar(v, ['id','name','value_id','value_name']));
function product(item) {
  const row = scalar(item, fields);
  row.sub_status = (item.sub_status ?? []).filter(x => typeof x === 'string');
  row.attributes = attributes(item.attributes);
  row.sale_terms = attributes(item.sale_terms);
  row.pictures = (item.pictures ?? []).map(p => scalar(p, ['id','secure_url','url']));
  row.shipping = scalar(item.shipping ?? {}, ['mode','logistic_type','free_shipping','local_pick_up']);
  row.variations = (item.variations ?? []).map(v => ({
    ...scalar(v, ['id','price','available_quantity','sold_quantity','user_product_id']),
    attribute_combinations: attributes(v.attribute_combinations),
    attributes: attributes(v.attributes),
    picture_ids: (v.picture_ids ?? []).filter(id => typeof id === 'string')
  }));
  return row;
}

async function scan(get, seller) {
  const ids = new Set();
  let cursor, total;
  for (;;) {
    const params = new URLSearchParams({search_type:'scan'});
    if (cursor) params.set('scroll_id', cursor);
    const page = await get('/users/' + seller + '/items/search?' + params, 'Listing scan');
    if (page === null && cursor) break;
    if (total === undefined) {
      total = page?.paging?.total;
      check(Number.isSafeInteger(total) && total >= 0, 'Missing seller listing count.');
    }
    const results = page?.results;
    if (results === null || (Array.isArray(results) && results.length === 0)) break;
    check(Array.isArray(results), 'Invalid scan page.');
    for (const id of results) {
      check(typeof id === 'string' && itemId.test(id) && !ids.has(id), 'Invalid or repeated listing ID.');
      ids.add(id);
    }
    if (ids.size >= total) break;
    cursor = page.scroll_id || cursor;
    check(typeof cursor === 'string' && cursor.length > 0, 'Incomplete scan without cursor.');
  }
  check(ids.size === total, 'Listing count mismatch. Run a fresh scan.');
  return [...ids];
}

async function details(get, ids) {
  // A bulk route may be unavailable on some accounts. Individual reads remain authenticated.
  const response = await get('/items/bulk?ids=' + ids.join(','), 'Bulk lookup', [400,403,404,405]);
  const entries = Array.isArray(response) ? response : response?.results;
  const found = new Map();
  if (Array.isArray(entries)) {
    for (const entry of entries) {
      if ((entry.status_code ?? entry.code) !== 200) continue;
      const id = entry.body?.id;
      check(ids.includes(id) && !found.has(id) && (!entry.id || entry.id === id), 'Unexpected bulk listing ID.');
      found.set(id, entry.body);
    }
  }
  for (const id of ids) {
    if (!found.has(id)) found.set(id, await get('/items/' + id, 'Individual listing'));
  }
  return found;
}

export async function exportCatalog({secret, directory, audit=false, relay = relayClient(), http = fetch, now = Date.now, sleep = wait}) {
  const first = await relay('read');
  const {seller, envelope, version} = first;
  check(typeof seller === 'string' && /^[0-9]+$/.test(seller) && envelope && Number.isSafeInteger(version),
    'Existing seller connection unavailable.');
  const grant = cipher(secret, seller).open(envelope);
  const token = grant.access_token;
  check(!grant.pending && typeof token === 'string' && token && !/\s/.test(token) &&
    Number.isSafeInteger(grant.expires), 'Existing connection is incomplete.');
  async function get(path, stage, optional = [], withStatus = false) {
    for (let attempt = 0; ; attempt++) {
      if(grant.expires<=now())throw Object.assign(new Expired('Expired.'),{revision:version});
      check(grant.expires > now() + 15000, 'Access token expired or expiring. No renewal attempted.');
      const r = await http(api + path, {method:'GET', redirect:'error', signal:AbortSignal.timeout(20000),
        headers:{Authorization:'Bearer ' + token}});
      if(await expired(r))throw Object.assign(new Expired('Expired.'),{revision:version});
      if (optional.includes(r.status)) {
        await r.body?.cancel();
        return withStatus ? {status:r.status} : null;
      }
      if (attempt < 3 && [429,500,502,503,504].includes(r.status)) {
        await r.body?.cancel();
        const delay = Number(r.headers.get('retry-after')) || 2 ** attempt;
        check(delay > 0 && delay <= 60, 'Retry later due to rate limit.');
        await sleep(delay * 1000);
        continue;
      }
      check(r.ok, stage + ' failed (HTTP ' + r.status + ').');
      return withStatus ? {status:r.status, data:await r.json()} : r.json();
    }
  }
  const me = await get('/users/me', 'Seller verification');
  check(String(me.id) === seller && me.site_id === 'MLC', 'Unexpected seller or site.');
  const ids = await scan(get, seller);
  const partial = join(directory, 'products.partial');
  const fd = openSync(partial, 'wx', 0o600);
  let count = 0;
  try {
    try {
      for (let start = 0; start < ids.length; start += 20) {
        const batch = ids.slice(start, start + 20);
        const items = await details(get, batch);
        for (const id of batch) {
          const item = items.get(id);
          check(item?.id === id && String(item.seller_id) === seller && item.site_id === 'MLC',
            'Listing ownership or site mismatch.');
          const line = JSON.stringify(product(item));
          check(![token, grant.refresh_token, secret, envelope].some(s => s && line.includes(s)) &&
            !/APP_USR-|Bearer\s|(?:access_token|refresh_token|client_secret)=/i.test(line),
            'Credential-like content detected. No file published.');
          writeFileSync(fd, line + '\n');
          count++;
        }
      }
    } finally {
      closeSync(fd);
    }
    if (audit) {
      const {collect} = await import('../quality/collect.mjs');
      await collect({source:partial,directory,get,now,sleep});
      const evidence = readFileSync(join(directory,'evidence.json'),'utf8');
      check(![token,grant.refresh_token,secret,envelope].some(s=>s && evidence.includes(s)) &&
        !/APP_USR-|Bearer\s|(?:access_token|refresh_token|client_secret)=/i.test(evidence),'Unexpected credential in quality data.');
    }
    const last = await relay('read');
    check(last.version === version && last.seller === seller && last.envelope === envelope,
      'Stored connection changed during export.');
    check(count === ids.length, 'Incomplete export.');
    renameSync(partial, join(directory, 'products.jsonl'));
    return count;
  } finally {
    rmSync(partial, {force:true});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const env = process.env;
    check(env.GITHUB_EVENT_NAME === 'workflow_dispatch' && (env.EXPORT_CATALOG === 'true' || env.QUALITY_AUDIT === 'true') &&
      !env.PAIRING && env.REPLACE !== 'true', 'Select only export. Leave pairing empty and replacement off.');
    const secret=env.MELI_CLIENT_SECRET;
    const count=await withRecovery(relay=>exportCatalog({relay,secret,directory:env.RUNNER_TEMP,
      audit:env.QUALITY_AUDIT==='true'}),{secret});
    console.log('Verified seller and final grant. Exported ' + count + ' unique listings matching scan total.');
  } catch (error) {
    // Do not log exception details, URLs, seller profile or API response bodies on this public runner.
    console.error('::error::' + (error instanceof ExportError ? error.message : 'Catalog export failed. No file published.'));
    process.exitCode = 1;
  }
}
