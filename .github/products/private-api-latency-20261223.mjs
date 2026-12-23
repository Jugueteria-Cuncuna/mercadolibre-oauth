import {cipher,relayClient} from '../oauth/seller.mjs';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
const env=process.env,api='https://api.mercadolibre.com';
const emit=x=>console.log('BENCH '+JSON.stringify(x));
const check=x=>{if(!x)throw new Error('identity or response guard')};
let token,seller,managed,item,stage;
async function req(path){
 const t=performance.now();
 try{
  const r=await fetch(api+path,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
  const body=await r.text();
  emit({type:'http',stage,method:'GET',http:r.status,ms:+(performance.now()-t).toFixed(2)});
  if(!r.ok)throw new Error('HTTP '+r.status);
  return JSON.parse(body);
 }catch(e){if(!/^HTTP /.test(e.message))emit({type:'transport_or_parse',stage,ms:+(performance.now()-t).toFixed(2),error:e.name});throw e}
}
async function measure(name,n,fn){
 const t=performance.now();stage=name+':'+n;
 try{check(await fn());emit({type:'operation',stage:name,sample:n,ok:true,ms:+(performance.now()-t).toFixed(2)});}
 catch(e){emit({type:'operation',stage:name,sample:n,ok:false,ms:+(performance.now()-t).toFixed(2),error:/^HTTP \d+$/.test(e.message)?e.message:e.name});}
}
try{
 check(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const t=performance.now();const relay=relayClient();const d=await relay('read');seller=d.seller;
 const grant=cipher(env.MELI_CLIENT_SECRET,seller).open(d.envelope);check(!grant.pending&&grant.access_token&&grant.expires>Date.now()+30000);
 token=grant.access_token;emit({type:'operation',stage:'secure_grant_read',sample:1,ok:true,ms:+(performance.now()-t).toFixed(2)});
 await measure('seller_account',1,async()=>{const u=await req('/users/me');managed=u.tags?.includes('warehouse_management');return String(u.id)===seller&&u.site_id==='MLC'});
 for(let n=1;n<=3;n++){
  await measure('product',n,async()=>{item=await req('/items/MLC2400640675');return item.id==='MLC2400640675'&&String(item.seller_id)===seller&&item.site_id==='MLC'});
  if(managed&&/^MLCU\d+$/.test(item?.user_product_id)){
   await measure('inventory',n,async()=>{const x=await req('/user-products/'+item.user_product_id+'/stock');return x.id===item.user_product_id&&String(x.user_id)===seller&&Array.isArray(x.locations)});
  }else if(item&&Number.isSafeInteger(item.available_quantity)){
   await measure('inventory_via_item',n,async()=>{const x=await req('/items/MLC2400640675');return x.id==='MLC2400640675'&&String(x.seller_id)===seller&&Number.isSafeInteger(x.available_quantity)});
  }
  await sleep(1000);
 }
}catch(e){emit({type:'operation',stage:'setup',sample:1,ok:false,error:e.name});process.exitCode=1}
