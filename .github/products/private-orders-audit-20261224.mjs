import {cipher,relayClient} from '../oauth/seller.mjs';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
const env=process.env, pk="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEApygnwVfBVJyb53nj5ef+\nbi/L2+2KxnDKY4uP3Fk+hLCW1PvMHcKiu1MxicK9KBlO4otU5swpj+wOXMLECjQw\nXtyYwcRnTwJ1JEI3NwAdeCuycmeW/f0cEJymwbrFpTUmjJ5MROLVZBxIYES4+eik\n6EpgJ/Peg4jwaI9d5Gxvj2YhRcMH0GAaF+AWKwfivNZJnQIvxIbOobMf39o8URfz\nGLVUkICrA/Saw/aoEGKgjMcGh+o29XLmv4pD00SAp87YJBQ0kzMADUlKAfxTmtAG\nIZAj46Z9lp/SJF40GYz9tVGVNznRS8UP8h/yesTRWuJOjZCBRG1nLoVeRYsgiSA1\ndwIDAQAB\n-----END PUBLIC KEY-----\n", report={checked:new Date().toISOString(),orders:[],errors:[],coverage:{}};
let token,expires;
const assert=(x)=>{if(!x)throw Error('guard')}, id=x=>String(x??'');
async function req(path,params={},headers={}) {
 assert(path==='/users/me'||path==='/orders/search'||/^\/shipments\/\d+(?:\/sla)?$/.test(path));
 const url=new URL('https://api.mercadolibre.com'+path);
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));
 if(Date.now()+15000>=expires)return {http:401};
 for(let attempt=0;attempt<3;attempt++){
  const r=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+token,...headers},redirect:'error',signal:AbortSignal.timeout(20000)});
  if([429,500,502,503,504].includes(r.status)&&attempt<2){await new Promise(r=>setTimeout(r,1000*(attempt+1)));continue}
  const data=r.ok?await r.json():null;return {http:r.status,data};
 }
}
async function main(){
 assert(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const relay=relayClient(),g=await relay('read'),seller=g.seller,grant=cipher(env.MELI_CLIENT_SECRET,seller).open(g.envelope);
 assert(!grant.pending&&grant.access_token&&grant.expires>Date.now()+60000); token=grant.access_token;expires=grant.expires;
 const me=await req('/users/me');report.coverage.me_http=me.http;assert(me.http===200&&id(me.data.id)===seller&&me.data.site_id==='MLC');
 const from=new Date(Date.now()-90*86400000).toISOString(),to=report.checked;
 let offset=0,total=null;const seen=new Set();report.coverage={...report.coverage,from,to,complete:false};
 for(let page=0;page<100;page++){
  const q=await req('/orders/search',{seller,'order.date_created.from':from,'order.date_created.to':to,sort:'date_desc',limit:50,offset});
  report.coverage.orders_http=q.http;
  if(q.http!==200||!Array.isArray(q.data?.results)){report.errors.push({phase:'orders',http:q.http});return}
  const data=q.data.results,validTotal=q.data.paging?.total;
  if(!Number.isInteger(validTotal)||total!==null&&validTotal!==total){report.errors.push({phase:'pagination'});return}
  total=validTotal;
  for(const o of data){
   if(id(o.seller?.id)!==seller||!/^[0-9]+$/.test(id(o.id))||seen.has(id(o.id))){report.errors.push({phase:'identity_or_duplicate'});return}
   seen.add(id(o.id));
   const ship=id(o.shipping?.id);
   const current=o.status!=='cancelled'&&!o.fulfilled&&!['delivered','shipped'].includes(o.status);
   const purchasedToday=Date.parse(o.date_created)>=Date.parse('2026-12-24T00:00:00-03:00');
   if(!current&&!purchasedToday)continue;
   report.orders.push({id:id(o.id),pack_id:id(o.pack_id),date_created:o.date_created,status:o.status,fulfilled:o.fulfilled,shipping_id:ship,tags:(o.tags||[]).filter(t=>typeof t==='string'),items:(o.order_items||[]).map(i=>({sku:i.item?.seller_sku||i.item?.seller_custom_field||'',product:i.item?.title||'',quantity:i.quantity}))});
  }
  offset+=data.length;
  if(offset===total){report.coverage.complete=true;break}
  if(!data.length||offset>total){report.errors.push({phase:'incomplete'});break}
 }
 report.coverage.scanned=seen.size;report.coverage.total=total;
 if(!report.coverage.complete)return;
 const shipments=new Map();
 for(const o of report.orders){
  if(!/^\d+$/.test(o.shipping_id))continue;
  if(!shipments.has(o.shipping_id)){
   const s=await req('/shipments/'+o.shipping_id,{}, {'x-format-new':'true'});
   if(s.http===200){const d=s.data;const sla=await req('/shipments/'+o.shipping_id+'/sla');shipments.set(o.shipping_id,{http:s.http,status:d.status,substatus:d.substatus,logistic_type:d.logistic_type,shipping_option:{estimated_handling_limit:d.shipping_option?.estimated_handling_limit,estimated_delivery_limit:d.shipping_option?.estimated_delivery_limit},sla_http:sla.http,sla:sla.http===200?{status:sla.data.status,expected_date:sla.data.expected_date}:null})}
   else shipments.set(o.shipping_id,{http:s.http});
  }
  o.shipment=shipments.get(o.shipping_id);
 }
}
try{await main()}catch(e){report.errors.push({phase:'main',error:e.name})}
finally{
 const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv);
 const enc=Buffer.concat([c.update(JSON.stringify(report),'utf8'),c.final()]);
 const payload=Buffer.concat([iv,c.getAuthTag(),enc]).toString('base64');
 const wrap=publicEncrypt({key:pk,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},k).toString('base64');
 console.log('PRIVATE_KEY_WRAP '+wrap);
 for(let i=0;i<payload.length;i+=2400)console.log('PRIVATE_RESULT '+payload.slice(i,i+2400));
 console.log('Read-only order audit completed; encrypted data only.');
}
