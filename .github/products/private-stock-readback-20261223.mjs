// One-time read-only stock verification. Manifest is private, fetched via pinned GitHub OIDC.
import {exportCatalog} from '../export/catalog.mjs';
import {cipher,relayClient,withRecovery} from '../oauth/seller.mjs';
import {readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const endpoint="https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/stock-zero-dec23-private";
const publicKey="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA8gA/tI+/zxKmGLuRXLT8\nnKBX1w1fk9guiFC9u3/svvDxBDp9bBVFJzt7DgCqIsGB2SREEOimzNw2FW/z6Qpn\nWJxEDeqVav3dMVPbf2cJDaUxzpug/R0NMRofJnVuI6z/L6zEuqlmM815vWjkUssy\nYjaCTiVH8Z/c401EYvPaBN4ZkwYV3NMlQDG2jq0k59+mxe9Ik56ldYkDV5dCHOaV\nk++qENXqDBEjEP2QU/5LzEo13vv4fcEVZWjLw8hOeb+CQws/MQZmhwAxd/KsKypG\nFOyqe0BMYDADKxU4JLErtYTyOBZuP+SY4/sV0yokAB2qp3KWCaEOPUaRiITQIxT6\npQIDAQAB\n-----END PUBLIC KEY-----\n";
const env=process.env, api='https://api.mercadolibre.com';
const assert=(x)=>{if(!x)throw Error('guard')};
const report=[];
const idRE=/^MLC\d+$/,upRE=/^MLCU\d+$/;

function finish(){
 const key=randomBytes(32), iv=randomBytes(12), c=createCipheriv('aes-256-gcm',key,iv);
 const raw=Buffer.concat([c.update(JSON.stringify(report),'utf8'),c.final()]);
 const payload=Buffer.concat([iv,c.getAuthTag(),raw]).toString('base64');
 const wrapped=publicEncrypt({key:publicKey,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},key).toString('base64');
 console.log('PRIVATE_KEY_WRAP '+wrapped);
 for(let i=0;i<payload.length;i+=2400)console.log('PRIVATE_RESULT '+payload.slice(i,i+2400));
 console.log('Verified inventory reconciliation records: '+report.length);
}
async function manifest(){
 const u=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);u.searchParams.set('audience',endpoint);
 const r=await fetch(u,{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error'});
 assert(r.ok);const {value}=await r.json();assert(typeof value==='string');
 const m=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+value,'Content-Type':'application/json'},body:'{}',redirect:'error'});
 assert(m.ok);const d=await m.json();assert(d.skus.length===283 && new Set(d.skus).size===283);
 return d;
}
async function main(){
 assert(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const plan=await manifest();
 const targets=new Set(plan.skus), alias=new Map(Object.entries(plan.aliases).map(([k,v])=>[v,k]));
 const norm=s=>targets.has(s)?s:typeof s==='string'&&/^\d+$/.test(s)?alias.get(s.replace(/^0+/,'')):undefined;
 const sku=o=>{
   const vals=[...(o.attributes||[]).filter(a=>a.id==='SELLER_SKU').map(a=>a.value_name),o.seller_custom_field].filter(Boolean);
   const normalized=new Set(vals.map(v=>norm(v)||v));
   if(normalized.size!==1)return null;
   const s=[...normalized][0];return targets.has(s)?s:null;
 };
 const secret=env.MELI_CLIENT_SECRET;
 await withRecovery(relay=>exportCatalog({relay,secret,directory:env.RUNNER_TEMP}),{secret});
 const rows=readFileSync(join(env.RUNNER_TEMP,'products.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
 const relay=relayClient(); const initial=await relay('read');
 const {seller,envelope,version}=initial, grant=cipher(secret,seller).open(envelope);
 assert(!grant.pending && grant.access_token && grant.expires>Date.now()+60000);
 const token=grant.access_token;

 async function req(path){
   assert(grant.expires>Date.now()+15000);
   for(let retry=0;;retry++){
     let r=await fetch(api+path,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
     if(retry<3 && [429,500,502,503,504].includes(r.status)){await r.body?.cancel();await sleep(1000*(retry+1));continue;}
     if(!r.ok){const e=Error('http');e.status=r.status;throw e}
     return r.json();
   }
 }
 const me=await req('/users/me');assert(String(me.id)===seller&&me.site_id==='MLC');
 const managed=(me.tags||[]).includes('warehouse_management');
 const found=new Set(),upCache=new Map();
 for(const item of rows){
   const s=sku(item), variants=(item.variations||[]).filter(v=>sku(v));
   if(!s&&!variants.length)continue;
   const matched=[...new Set([s,...variants.map(v=>sku(v))].filter(Boolean))];matched.forEach(x=>found.add(x));
   const row={sku:matched.join('|'),id:item.id,status:'UNKNOWN'};report.push(row);
   try{
     const fresh=await req('/items/'+item.id);
     assert(fresh.id===item.id && fresh.site_id==='MLC' && String(fresh.seller_id)===seller);
     row.listing_status=fresh.status;row.condition=fresh.condition;
     if(!['active','paused'].includes(fresh.status)||fresh.condition!=='new'){row.status='INELIGIBLE_PUBLICATION';row.after=fresh.available_quantity;continue;}
     if(fresh.variations?.length){
       const vs=fresh.variations.map(v=>({id:v.id,sku:sku(v),quantity:v.available_quantity}));
       const select=vs.filter(v=>v.sku&&targets.has(v.sku));assert(select.length);
       if(managed || fresh.shipping?.logistic_type==='fulfillment' || fresh.user_product_id || fresh.variations.some(v=>v.user_product_id)){row.status='VARIATION_POOL_REVIEW';row.after=select.map(v=>[v.id,v.quantity]);continue;}
       assert(select.every(v=>Number.isSafeInteger(v.quantity)&&v.quantity>=0));
       row.after=select.map(v=>[v.id,v.quantity]);row.status=select.every(v=>v.quantity===0)?'VERIFIED_ZERO':'POSITIVE';continue;
     }
     assert(s&&sku(fresh)===s);
     if(managed){
       const up=fresh.user_product_id;
       assert(upRE.test(up));
       if(!upCache.has(up))upCache.set(up,await req('/user-products/'+up+'/stock'));
       const data=upCache.get(up);
       assert(data.id===up&&String(data.user_id)===seller&&Array.isArray(data.locations));
       const loc=data.locations.filter(l=>l.type==='seller_warehouse');
       row.full=data.locations.filter(l=>l.type!=='seller_warehouse').map(l=>[l.type,l.quantity]);
       if(!loc.length){row.status='NO_SELLER_WAREHOUSE';continue;}
       assert(loc.every(l=>Number.isSafeInteger(l.quantity)&&l.quantity>=0));
       row.after=loc.map(l=>[String(l.store_id),l.quantity]);row.status=loc.every(l=>l.quantity===0)?'VERIFIED_ZERO':'POSITIVE';continue;
     }
     row.after=fresh.available_quantity;
     if(fresh.shipping?.logistic_type==='fulfillment'){row.status='FULL_PROTECTED';continue;}
     assert(Number.isSafeInteger(row.after)&&row.after>=0);
     row.status=row.after===0?'VERIFIED_ZERO':'POSITIVE';
   }catch(e){row.status='READ_ERROR';row.http=e.status||null;}
 }
 for(const s of targets)if(!found.has(s))report.push({sku:s,status:'NO_EXACT_LISTING'});
}
try{await main();}catch{console.error('Private read-only inventory operation stopped; inspect encrypted result.');process.exitCode=1;}finally{finish();rmSync(join(env.RUNNER_TEMP,'products.jsonl'),{force:true});}
