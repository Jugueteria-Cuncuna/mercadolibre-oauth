// Read-only seller reputation audit. Only encrypted, minimized data is logged.
import {cipher,relayClient} from '../oauth/seller.mjs';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const env=process.env,api='https://api.mercadolibre.com';
const publicKey="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwdWEchZLnNSAz2Z4zDzU\nwHktUprJWkuNsuypPD6Md7Ww01rImEpUpHblesapX7IrYt6L9nkfJM5VYE+cIyly\nOW/FFqxF0pHFaRKIIWZlQcPhAewYiX0Fy0NxT7NOnncjjPvfOEMZZy7s5+a2rMWz\n3e8ecB2Xkh8H+k91v3J9uJR28g14KroIJaBLD5rbD04jgLLagf+0vWAEwcCfKH0e\nKuy23k+5VvQJi69K8W8+glPH5ixGwUssryX0olBqoccM5x9FFOUd82x92FFGAgg4\ndt+1Mwu6PCcaYz9ULClNAAKzY9XWUXsRZ6aldnkCFwFG2yle+Rfugdij+OwWKMnf\ncwIDAQAB\n-----END PUBLIC KEY-----\n";
const report={checked:new Date().toISOString(),errors:[],orders:[],claims:[],shipments:[],coverage:{}};
const assert=(x)=>{if(!x)throw Error('guard')};
function finish(){
 const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv);
 const raw=Buffer.concat([c.update(JSON.stringify(report),'utf8'),c.final()]);
 const payload=Buffer.concat([iv,c.getAuthTag(),raw]).toString('base64');
 const wrap=publicEncrypt({key:publicKey,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},k).toString('base64');
 console.log('PRIVATE_KEY_WRAP '+wrap);
 for(let i=0;i<payload.length;i+=2400)console.log('PRIVATE_RESULT '+payload.slice(i,i+2400));
 console.log('Reputation read-only audit finished; encrypted results only.');
}
const keys=(x,a)=>Object.fromEntries(a.filter(k=>x&&Object.hasOwn(x,k)).map(k=>[k,x[k]]));
const id=x=>String(x||'');
const num=x=>/^\d+$/.test(id(x));
let next=0,token,expires;
async function req(path,params={},headers={}){
 checkPath(path);
 const u=new URL(api+path);for(const [k,v] of Object.entries(params))if(v!=null)u.searchParams.set(k,String(v));
 for(let i=0;i<4;i++){
  if(expires<Date.now()+15000)return {status:401,data:null,error:'expiring'};
  const at=Math.max(next,Date.now());next=at+140;await sleep(Math.max(0,at-Date.now()));
  try{
   const r=await fetch(u,{method:'GET',headers:{Authorization:'Bearer '+token,...headers},redirect:'error',signal:AbortSignal.timeout(20000)});
   let d=null;try{d=await r.json()}catch{}
   if([429,500,502,503,504].includes(r.status)&&i<3){let delay=Math.min(60,Math.max(1,Number(r.headers.get('retry-after'))||2**i));next=Math.max(next,Date.now()+delay*1000);await sleep(delay*1000);continue;}
   return {status:r.status,data:d,missing:r.headers.get('x-content-missing')};
  }catch(e){if(i===3)return {status:0,error:e.name,data:null};await sleep(1000*(i+1));}
 }
 return {status:0,data:null};
}
function checkPath(p){assert(p==='/users/me'||p==='/orders/search'||/^\/orders\/\d+$/.test(p)||p==='/post-purchase/v1/claims/search'||/^\/post-purchase\/v1\/claims\/\d+\/affects-reputation$/.test(p)||/^\/shipments\/\d+(?:\/delays|\/sla)?$/.test(p))}
async function pool(items,fn,concurrency=3){let cursor=0;await Promise.all(Array.from({length:Math.min(items.length,concurrency)},async()=>{for(;;){let i=cursor++;if(i>=items.length)return;try{await fn(items[i])}catch(e){report.errors.push({phase:'worker',index:i,error:e.name})}}}));}
function slimOrder(o){
 return {id:id(o.id),date_created:o.date_created,date_closed:o.date_closed,date_last_updated:o.date_last_updated,status:o.status,fulfilled:o.fulfilled,shipping_id:o.shipping?.id?id(o.shipping.id):null,pack_id:o.pack_id?id(o.pack_id):null,tags:(o.tags||[]).filter(t=>typeof t==='string'),cancel:keys(o.cancel_detail,['group','code','requested_by','date']),feedback_sale:keys(o.feedback?.sale,['rating','fulfilled']),context:keys(o.context,['channel','site'])};
}
async function main(){
 assert(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const relay=relayClient();const g=await relay('read');const seller=g.seller;const grant=cipher(env.MELI_CLIENT_SECRET,seller).open(g.envelope);
 assert(!grant.pending&&grant.access_token&&grant.expires>Date.now()+60000);token=grant.access_token;expires=grant.expires;
 const me=await req('/users/me');assert(me.status===200&&id(me.data.id)===seller&&me.data.site_id==='MLC');
 report.reputation=me.data.seller_reputation;
 const metrics=report.reputation?.metrics||{};
 let periods=Object.values(metrics).map(v=>parseInt(v?.period)).filter(v=>v===60||v===365);
 const days=periods.includes(365)?365:60;
 const now=new Date(report.checked),end=new Date(now.getTime()+3600000).toISOString();
 const start=new Date(now.getTime()-(days+Math.min(7,365-days))*86400000).toISOString();
 report.coverage={days,start,end,periods,order_queries:[],claims_queries:[],shipments_total:0};
 const orders=new Map();
 async function orderSearch(status){
   let offset=0,total=null,seen=new Set(),pageCount=0;
   for(;offset<5000;){
     const params={seller,'order.date_created.from':start,'order.date_created.to':end,'sort':'date_desc',limit:50,offset};
     if(status)params['order.status']=status;
     const r=await req('/orders/search',params);
     if(r.status!==200||!Array.isArray(r.data?.results)){report.errors.push({phase:'orders',status_filter:status||'all',http:r.status});break;}
     const p=r.data.paging||{};total=p.total??total;const list=r.data.results;pageCount++;
     if(!list.length)break;
     let newCount=0;
     for(const o of list){
      if(id(o.seller?.id)!==seller||!num(o.id))continue;
      if(!seen.has(id(o.id))){seen.add(id(o.id));newCount++}
      if(Date.parse(o.date_created)<Date.parse(start)-86400000||Date.parse(o.date_created)>Date.parse(end)+86400000){report.errors.push({phase:'orders',error:'date_filter_mismatch'});continue;}
      const v=slimOrder(o);if(!orders.has(v.id)||status)orders.set(v.id,v);
     }
     if(!newCount){report.errors.push({phase:'orders',error:'repeated_page'});break;}
     offset+=list.length;if(total!==null&&offset>=total)break;
   }
   report.coverage.order_queries.push({status:status||'all',total,seen:seen.size,pages:pageCount});
 }
 // Seller order search returned 403; do not replay the rejected route.
 const claims=new Map();
 for(const role of ['respondent','complainant']) for(const state of ['opened','closed']){
   let total=null,offset=0,seen=new Set();
   for(;offset<3000;){
     const r=await req('/post-purchase/v1/claims/search',{'players.user_id':seller,'players.role':role,status:state,range:'date_created:after:'+start.replace('Z','+00:00')+',before:'+end.replace('Z','+00:00'),sort:'date_created:desc',limit:50,offset});
     if(r.status!==200||!Array.isArray(r.data?.data||r.data?.results)){report.errors.push({phase:'claims',role,state,http:r.status,details:keys(r.data,['error','message','status'])});break;}
     const list=r.data.data||r.data.results;total=r.data.paging?.total??r.data.total??total;
     if(!list.length)break;
     let fresh=0;
     for(const c of list){
       if(!num(c.id))continue;if(!seen.has(id(c.id))){seen.add(id(c.id));fresh++}
       const existing=claims.get(id(c.id));
       if(existing){existing.roles=[...new Set([...existing.roles,role])];continue}
       claims.set(id(c.id),{id:id(c.id),type:c.type,stage:c.stage,status:c.status,resource:c.resource,resource_id:id(c.resource_id),order_id:c.order_id?id(c.order_id):null,reason_id:c.reason_id,date_created:c.date_created,last_updated:c.last_updated,labels:(c.labels||[]).filter(x=>typeof x==='string'),resolution:keys(c.resolution,['reason','date_created','closed_by']),roles:[role]})
     }
     if(!fresh){report.errors.push({phase:'claims',role,error:'repeated_page'});break;}
     offset+=list.length;if(total!==null&&offset>=total)break;
   }
   report.coverage.claims_queries.push({role,state,total,seen:seen.size});
 }
 report.claims=[...claims.values()];
 await pool(report.claims,async c=>{
    const r=await req('/post-purchase/v1/claims/'+c.id+'/affects-reputation');
    c.impact_http=r.status;c.impact=keys(r.data,['affects_reputation','has_incentive','due_date']);
    const order=c.order_id||(c.resource==='order'?c.resource_id:null);
    if(num(order)&&!orders.has(order)){
      const q=await req('/orders/'+order);
      if((q.status===200||q.status===206)&&id(q.data?.seller?.id)===seller&&id(q.data.id)===order){orders.set(order,slimOrder(q.data));}
      else {c.order_read_http=q.status;c.order_error=keys(q.data,['error','message','status'])};
    }
 },3);
 report.orders=[...orders.values()];
 const shipments=[...new Set(report.orders.filter(o=>o.shipping_id&&num(o.shipping_id)).map(o=>o.shipping_id))];
 report.coverage.shipments_total=shipments.length;
 await pool(shipments,async s=>{
   const r=await req('/shipments/'+s+'/delays',{}, {'x-format-new':'true'});
   const entry={id:s,http:r.status};
   if(r.status===200&&Array.isArray(r.data?.delays)){
     entry.delays=r.data.delays.map(x=>keys(x,['type','date','source']));
     if(entry.delays.length){
       const [sla,det]=await Promise.all([req('/shipments/'+s+'/sla'),req('/shipments/'+s,{}, {'x-format-new':'true'})]);
       entry.sla_http=sla.status;entry.sla=keys(sla.data,['status','expected_date','last_updated','service']);
       entry.detail_http=det.status;entry.detail=keys(det.data,['status','substatus','logistic_type','date_created','last_updated','status_history','tags']);
     }
   }else if(r.status===404){entry.not_found=true;}else entry.error=true;
   report.shipments.push(entry);
 },4);
}
try{await main()}catch(e){report.errors.push({phase:'main',error:e.name});process.exitCode=1}finally{finish()}
