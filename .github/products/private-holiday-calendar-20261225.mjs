import {cipher,relayClient} from '../oauth/seller.mjs';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
const env=process.env,pk="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAjQevwRt9q4wDGyfXR2g1\nQf7fdL//B3ex3JegADhtY3lmwsTiFQ3RSblLkMglgELq74EL5L3yOrhEg7QetvfY\nnpkrPWc/5aZsuLJ0kEpd6aomZYlk751HAn4kS+88ufUuc+H5WJjOGX6Ib3lAXNWq\nYwdGk/joAXUoTbpDYB+pZs3NBQkc1V2mP2b+jAByMaN0v15S+nKFABVk3GE1mTM9\nZCwPcY6pSfqxIQOsGtOn4FqM82dyBvF3ZDqBLZGGyIQquqfm4P+aWdujiEQlA3W8\nyxj/5x8Ps+kJAmkZe7gACaoNIOEiY+gp1zqtqoiAKvI9f7AYzgfCRgFLf2gzwU+A\ntQIDAQAB\n-----END PUBLIC KEY-----\n",date='2026-12-25',api='https://api.mercadolibre.com';
const report={checked:new Date().toISOString(),general:{},services:[],errors:[]};
const assert=(x)=>{if(!x)throw Error('guard')},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function main(){
 assert(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const now=new Date();assert(now.toISOString().slice(0,10)==='2026-12-24');
 const relay=relayClient(),g=await relay('read'),seller=g.seller,grant=cipher(env.MELI_CLIENT_SECRET,seller).open(g.envelope);
 assert(!grant.pending&&grant.expires>Date.now()+60000&&/^\d+$/.test(seller));
 const root='/shipping/seller/'+seller+'/working_day_middleend';
 const flex='/flex/sites/MLC/users/'+seller,sub=flex+'/subscriptions/v1';
 let allowed=new Set(['/users/me',root,root+'/optout?date='+date,sub]);
 async function req(path,method='GET',body){
  assert(allowed.has(path));assert(method==='GET'||method==='PUT'&&path!==sub&&path!=='/users/me'&&!path.includes('optout'));
  const r=await fetch(api+path,{method,headers:{Authorization:'Bearer '+grant.access_token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(20000)});
  let data=null;try{data=await r.json()}catch{}return {http:r.status,data};
 }
 const me=await req('/users/me');assert(me.http===200&&String(me.data.id)===seller&&me.data.site_id==='MLC');
 const general=await req(root);report.general.http=general.http;
 if(general.http===200&&Array.isArray(general.data?.dates)){
  const old=general.data.dates,match=old.filter(x=>x.date===date);
  report.general.before=match;
  const opt=await req(root+'/optout?date='+date);report.general.optout_http=opt.http;report.general.optout=(opt.data?.dates||[]).filter(x=>x.date===date);
  if(match.length===1&&match[0].checked===true){report.general.result='already_nonworking'}
  else if(match.length===1&&match[0].enabled===true&&match[0].finalized===false&&match[0].closed===false&&match[0].checked===false&&old.every(x=>typeof x.checked==='boolean'&&typeof x.date==='string'&&typeof x.description==='string')){
   const again=await req(root);assert(again.http===200&&same(again.data.dates,old));
   const dates=old.map(x=>({date:x.date,description:x.description,checked:x.date===date?true:x.checked}));
   const update=await req(root,'PUT',{site_id:'MLC',dates}); report.general.put_http=update.http;
   const v=await req(root);const other=(x)=>x.filter(a=>a.date!==date).map(a=>[a.date,a.checked]).sort();
   report.general.after=v.data?.dates?.filter(x=>x.date===date);report.general.result=update.http===200&&report.general.after?.length===1&&report.general.after[0].checked===true&&same(other(v.data.dates),other(old))?'verified_nonworking':'not_verified';
  }else report.general.result=report.general.optout.length?'already_opted_out':match.length?'not_editable_or_ambiguous':'date_not_listed';
 }else report.general.result='read_blocked';
 const subs=await req(sub);report.subscription_http=subs.http;
 if(subs.http===200&&Array.isArray(subs.data)){
  const active=subs.data.filter(x=>x.site_id==='MLC'&&String(x.user_id)===seller&&['FLEX','TURBO'].includes(x.mode)&&x.status==='in');
  report.subscription_count=active.length;
  for(const s of active){
   if(!/^\d+$/.test(String(s.service_id)))continue;
   const item={service:String(s.service_id),mode:s.mode,holidays_enabled:s.configuration?.set?.holidays};report.services.push(item);
   const path=flex+'/services/'+s.service_id+'/configurations/holidays/v1';allowed.add(path);
   const a=await req(path);item.http=a.http;
   if(a.http!==200||!Array.isArray(a.data?.holidays)){item.result='read_blocked';continue}
   const old=a.data.holidays,match=old.filter(x=>x.date===date);item.before=match;
   if(match.length===1&&match[0].selected===true){item.result='already_nonworking';continue}
   if(match.length!==1||match[0].selected!==false||item.holidays_enabled!==true||!old.every(x=>typeof x.selected==='boolean'&&typeof x.date==='string'&&typeof x.description==='string')){item.result=match.length?'not_editable_or_ambiguous':'date_not_listed';continue}
   // Mercado Libre update documentation explicitly defines selected:true as holiday/non-working.
   const again=await req(path);if(again.http!==200||!same(again.data?.holidays,old)){item.result='concurrent_change';continue}
   const holidays=old.map(x=>({date:x.date,description:x.description,selected:x.date===date?true:x.selected}));
   const w=await req(path,'PUT',{holidays});item.put_http=w.http;
   const v=await req(path);item.after=v.data?.holidays?.filter(x=>x.date===date);
   const other=(x)=>x.filter(a=>a.date!==date).map(a=>[a.date,a.selected]).sort();
   item.result=w.http===204&&item.after?.length===1&&item.after[0].selected===true&&same(other(v.data.holidays),other(old))?'verified_nonworking':'not_verified';
  }
 }
}
try{await main()}catch(e){report.errors.push({phase:'main',error:e.name})}
finally{
 const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv);
 const raw=Buffer.concat([c.update(JSON.stringify(report),'utf8'),c.final()]);
 const payload=Buffer.concat([iv,c.getAuthTag(),raw]).toString('base64');
 const wrap=publicEncrypt({key:pk,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},k).toString('base64');
 console.log('PRIVATE_KEY_WRAP '+wrap);
 for(let i=0;i<payload.length;i+=2400)console.log('PRIVATE_RESULT '+payload.slice(i,i+2400));
 console.log('Holiday calendar operation finished; encrypted verification only.');
}
