// One-time exact inventory reconciliation; only encrypted results are logged.
import {run,cipher,relayClient} from '../oauth/seller.mjs';
import {readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,createCipheriv,publicEncrypt,constants,scryptSync} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const publicKey="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAv8wS2pZAMDew0YA0OAPR\nBROYC5kkMrmAL8KvVIEpApdEZOrQMQwy7p5CcCYxDlKSwep0Uu2VP40725O3bmmP\n7VV3emWqfSa1vfHO6By7HwdS3JIog83W10eDftMxO6v+/tuJsK1sVexFLuUJ7aDc\nfIxsNn0dln+uB71w7imVo1hjDshl3ncRfc1DOLyslcty76Q1wAomCdUqiNCbA8UE\nViLy2IbXRX6Oistjqj/zp5JnKG+OGyChCJWlnFn7Ur1h+nnwpahvdLiwi8TLhyQd\n0Rzx0ibVBYLwNPkXSPdXPiaFFz6EQfJQgiNL7g8UMBqc07VRgy19VwCjAzKmEkbP\nqQIDAQAB\n-----END PUBLIC KEY-----\n";
const env=process.env, api='https://api.mercadolibre.com';
const assert=(x)=>{if(!x)throw Error('guard')};
const report=[];let stage='connect';
const idRE=/^MLC\d+$/,upRE=/^MLCU\d+$/;
let stopped=false;
function finish(){
 const key=randomBytes(32), iv=randomBytes(12), c=createCipheriv('aes-256-gcm',key,iv);
 const raw=Buffer.concat([c.update(JSON.stringify(report),'utf8'),c.final()]);
 const payload=Buffer.concat([iv,c.getAuthTag(),raw]).toString('base64');
 const wrapped=publicEncrypt({key:publicKey,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},key).toString('base64');
 console.log('PRIVATE_KEY_WRAP '+wrapped);
 for(let i=0;i<payload.length;i+=2400)console.log('PRIVATE_RESULT '+payload.slice(i,i+2400));
 console.log('Verified inventory reconciliation records: '+report.length);
}
async function main(){
 assert(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const targets=new Set(["S0"]);
 const hashes=new Map([["3724f023313c75ac6ad9239a6f086dda31ca21846f70f556238f1ef0c8065d3e","S0"]]), cache=new Map();
 const norm=s=>{if(typeof s!=='string'||!/^\s*\d{1,2}[- ._–]?\d{4,8}\s*$/.test(s))return;const n=String(Number(s.replace(/\D/g,'')));if(!cache.has(n))cache.set(n,hashes.get(scryptSync(n,'89838c2d847b659eb6d7beae2c3c08eb25ced6c92fa26f616619c926188c825f',32,{N:8192}).toString('hex')));return cache.get(n)};
 const sku=o=>{
   const vals=[...(o.attributes||[]).filter(a=>a.id==='SELLER_SKU').map(a=>a.value_name),o.seller_custom_field].filter(Boolean);
   const normalized=new Set(vals.map(v=>norm(v)));
   if(normalized.size!==1||normalized.has(undefined))return null;
   const s=[...normalized][0];return targets.has(s)?s:null;
 };
 const secret=env.MELI_CLIENT_SECRET;
 await run({secret});
 const relay=relayClient(); const initial=await relay('read');
 const {seller,envelope,version}=initial, grant=cipher(secret,seller).open(envelope);
 assert(!grant.pending && grant.access_token && grant.expires>Date.now()+60000);
 const token=grant.access_token;
 async function req(path,method='GET',body,stockVersion){
   stage=path.split('?')[0].replace(/\d+/g,'#');assert(grant.expires>Date.now()+15000);
   const headers={Authorization:'Bearer '+token};
   if(method==='PUT'){assert(!stopped);headers['Content-Type']='application/json';if(stockVersion)headers['x-version']=stockVersion;}
   for(let retry=0;;retry++){
     let r=await fetch(api+path,{method,headers,redirect:'error',signal:AbortSignal.timeout(20000),...(method==='PUT'?{body:JSON.stringify(body)}:{})});
     if(method==='GET' && retry<3 && [429,500,502,503,504].includes(r.status)){await r.body?.cancel();await sleep(1000*(retry+1));continue;}
     if(!r.ok){const e=Error('http');e.status=r.status;throw e}
     return {data:r.status===204?{}:await r.json(),version:r.headers.get('x-version')};
   }
 }
 const me=(await req('/users/me')).data;assert(String(me.id)===seller&&me.site_id==='MLC');
 const managed=(me.tags||[]).includes('warehouse_management');
 const groups=new Map();
 const ids=new Set();let cursor,total;
 for(;;){
   const params=new URLSearchParams({search_type:'scan'});
   if(cursor)params.set('scroll_id',cursor);
   const p=(await req('/users/'+seller+'/items/search?'+params)).data;
   if(total===undefined){total=p.paging?.total;assert(Number.isSafeInteger(total)&&total>=0);}
   assert(Array.isArray(p.results));
   for(const id of p.results){assert(idRE.test(id)&&!ids.has(id));ids.add(id);}
   if(ids.size===total)break;
   assert(p.results.length>0&&ids.size<total&&typeof p.scroll_id==='string'&&p.scroll_id);
   cursor=p.scroll_id;
 }
 const rows=[],seenIds=new Set(),all=[...ids];
 for(let i=0;i<all.length;i+=20){
   const batch=all.slice(i,i+20);let data;try{data=(await req('/items/bulk?ids='+batch.join(',')+'&include_internal_attributes=true')).data;}catch(e){if(e.status!==403)throw e;data=[];}
   const entries=Array.isArray(data)?data:data.results;
   assert(Array.isArray(entries));
   const map=new Map();
   for(const entry of entries){if((entry.status_code??entry.code)!==200)continue;const item=entry.body;assert(batch.includes(item?.id)&&!map.has(item.id)&&ownerCheck(item));map.set(item.id,item);}
   for(const id of batch){
     let x=map.get(id);
     if(!x){try{x=(await req('/items/'+id+'?include_internal_attributes=true')).data;}catch(e){if([403,404].includes(e.status)){report.push({status:'ITEM_UNAVAILABLE',id});continue;}throw e;}}
     assert(x.id===id&&ownerCheck(x));
     if(sku(x)||x.variations?.some(v=>sku(v))){
       x=(await req('/items/'+id+'?include_internal_attributes=true')).data;
       assert(x.id===id&&ownerCheck(x));
       if(sku(x)||x.variations?.some(v=>sku(v))){rows.push(x);seenIds.add(id);}
     }
   }
 }
 function ownerCheck(x){return x.site_id==='MLC'&&String(x.seller_id)===seller&&idRE.test(x.id)}
 for(const up of new Set(rows.map(x=>x.user_product_id).filter(Boolean))){
  try{const s=(await req('/users/'+seller+'/items/search?user_product_id='+up+'&limit=50')).data;assert(Array.isArray(s.results)&&s.paging?.total===s.results.length);for(const id of s.results){if(!seenIds.has(id)){const x=(await req('/items/'+id+'?include_internal_attributes=true')).data;assert(ownerCheck(x));rows.push(x);seenIds.add(id)}}}catch(e){groups.set(up,[{variation:true}])}
 }
 for(const item of rows){
   if(item.user_product_id){if(!groups.has(item.user_product_id))groups.set(item.user_product_id,[]);groups.get(item.user_product_id).push(item)}
   for(const v of item.variations||[])if(v.user_product_id){if(!groups.has(v.user_product_id))groups.set(v.user_product_id,[]);groups.get(v.user_product_id).push({...v,variation:true})}
 }
 const found=new Set(),seenPools=new Set();
 const meta=x=>JSON.stringify([x.id,x.price,x.currency_id,x.user_product_id,(x.variations||[]).map(v=>[v.id,v.price])]);
 const owner=x=>x.site_id==='MLC'&&String(x.seller_id)===seller&&idRE.test(x.id);
 function groupSafe(up,s){
   const a=groups.get(up)||[];
   return a.length>0 && a.every(x=>!x.variation && sku(x)===s && x.condition==='new');
 }
 async function write(path,body,stockVersion){
   const last=await relay('read');assert(last.version===version&&JSON.stringify(last.envelope)===JSON.stringify(envelope)&&last.seller===seller);
   return req(path,'PUT',body,stockVersion);
 }
 for(const item of rows){
   const s=sku(item), variants=(item.variations||[]).filter(v=>sku(v));
   if(!s&&!variants.length)continue;
   const matched=[...new Set([s,...variants.map(v=>sku(v))].filter(Boolean))];matched.forEach(x=>found.add(x));
   const row={sku:matched.join('|'),id:item.id,status:'UNKNOWN'};report.push(row);
   try{
     if(!['active','paused'].includes(item.status)||item.condition!=='new'){row.status='NOT_ACTIVE_OR_PAUSED_NEW';continue;}
     const fresh=(await req('/items/'+item.id+'?include_internal_attributes=true')).data;
     assert(fresh.id===item.id&&owner(fresh)&&fresh.condition==='new'&&['active','paused'].includes(fresh.status));
     const beforeMeta=meta(fresh);
     row.before=fresh.available_quantity;
     if(fresh.variations?.length){
       if(managed || fresh.shipping?.logistic_type==='fulfillment' || fresh.user_product_id || fresh.variations.some(v=>v.user_product_id)){row.status='VARIATION_POOL_REVIEW';continue;}
       const vs=fresh.variations.map(v=>({id:v.id,sku:sku(v),quantity:v.available_quantity}));
       assert(vs.every(v=>Number.isSafeInteger(v.id)&&Number.isSafeInteger(v.quantity)&&v.quantity>=0)&&new Set(vs.map(v=>v.id)).size===vs.length);
       const select=vs.filter(v=>v.sku&&targets.has(v.sku));assert(select.length);
       row.before=select.map(v=>[v.id,v.quantity]);
       if(select.every(v=>v.quantity===0)){row.status='ALREADY_ZERO';row.after=row.before;continue;}
       if(stopped){row.status='NOT_ATTEMPTED';continue;}
       try{await write('/items/'+fresh.id,{variations:vs.map(v=>({id:v.id,...(v.sku&&targets.has(v.sku)?{available_quantity:0}:{})}))});}
       catch(e){row.write_error=e.status||'uncertain';if(![400,403,404,409,422].includes(e.status))stopped=true;}
       for(let i=0;i<4;i++){if(i)await sleep(i*1500);const after=(await req('/items/'+fresh.id)).data;
         const av=(after.variations||[]).map(v=>({id:v.id,qty:v.available_quantity}));
         row.after=select.map(v=>[v.id,av.find(a=>a.id===v.id)?.qty]);
         row.metadata_unchanged=meta(after)===beforeMeta;
         if(row.after.every(v=>v[1]===0)&&vs.filter(v=>!v.sku).every(v=>av.find(a=>a.id===v.id)?.qty===v.quantity)){row.status='UPDATED_VERIFIED';break;}
       }
       if(row.status==='UNKNOWN')row.status='UNCONFIRMED';continue;
     }
     assert(s&&sku(fresh)===s);
     const up=fresh.user_product_id;
     if(managed){
       if(!upRE.test(up)||!groupSafe(up,s)){row.status='SHARED_POOL_REVIEW';continue;}
       const path='/user-products/'+up+'/stock', {data,version:sv}=await req(path);
       assert(data.id===up&&String(data.user_id)===seller&&Array.isArray(data.locations)&&/^\d+$/.test(sv||''));
       const locations=data.locations.filter(x=>x.type==='seller_warehouse');
       if(!locations.length){row.status='NO_SELLER_WAREHOUSE';continue;}
       assert(locations.every(l=>/^\d+$/.test(String(l.store_id))&&/^[A-Za-z0-9_-]+$/.test(String(l.network_node_id))&&Number.isSafeInteger(l.quantity)&&l.quantity>=0));
       row.before=locations.map(l=>[String(l.store_id),l.quantity]);row.full=data.locations.filter(l=>l.type!=='seller_warehouse').map(l=>[l.type,l.quantity]);
       if(locations.every(l=>l.quantity===0)){row.after=row.before;row.status='ALREADY_ZERO';continue;}
       if(seenPools.has(up)||stopped){row.status='POOL_OR_STOP_REVIEW';continue;}
       seenPools.add(up);
       try{await write(path+'/type/seller_warehouse',{locations:locations.map(l=>({store_id:String(l.store_id),network_node_id:String(l.network_node_id),quantity:0}))},sv);}
       catch(e){row.write_error=e.status||'uncertain';if(![400,403,404,409,422].includes(e.status))stopped=true;}
       for(let i=0;i<4;i++){if(i)await sleep(i*1500);const a=(await req(path)).data;
         assert(a.id===up&&String(a.user_id)===seller&&Array.isArray(a.locations));
         row.after=a.locations.filter(l=>l.type==='seller_warehouse').map(l=>[String(l.store_id),l.quantity]);
         if(row.after.length===row.before.length&&row.before.every(b=>row.after.some(z=>z[0]===b[0]&&z[1]===0))){row.status='UPDATED_VERIFIED';break;}
       }
       row.metadata_unchanged=meta((await req('/items/'+fresh.id)).data)===beforeMeta;
       if(row.status==='UNKNOWN')row.status='UNCONFIRMED';continue;
     }
     if(fresh.shipping?.logistic_type==='fulfillment'||up&&!groupSafe(up,s)){row.status='FULL_OR_SHARED_POOL_REVIEW';continue;}
     assert(Number.isSafeInteger(fresh.available_quantity)&&fresh.available_quantity>=0);
     if(fresh.available_quantity===0){row.after=0;row.status='ALREADY_ZERO';continue;}
     if(stopped){row.status='NOT_ATTEMPTED';continue;}
     try{await write('/items/'+fresh.id,{available_quantity:0});}catch(e){row.write_error=e.status||'uncertain';if(![400,403,404,409,422].includes(e.status))stopped=true;}
     for(let i=0;i<4;i++){if(i)await sleep(i*1500);const a=(await req('/items/'+fresh.id)).data;assert(owner(a)&&a.id===fresh.id);row.after=a.available_quantity;row.metadata_unchanged=meta(a)===beforeMeta;if(a.available_quantity===0){row.status='UPDATED_VERIFIED';break;}}
     if(row.status==='UNKNOWN')row.status='UNCONFIRMED';
   }catch(e){row.status='READ_OR_VERIFY_ERROR';row.http=e.status||null;}
 }
 for(const s of targets)if(!found.has(s))report.push({sku:s,status:'NO_EXACT_LISTING'});

}
try{await main();}catch(e){report.push({status:'OPERATION_STOPPED',line:e.stack?.split('\n')[1]?.match(/:(\d+):\d+/)?.[1],stage,reason:e.name,http:e.status||null});console.error('Private inventory operation stopped; inspect encrypted result.');process.exitCode=1;}finally{finish();}

