import {exportCatalog} from '../export/catalog.mjs';
import {cipher,relayClient,withRecovery} from '../oauth/seller.mjs';
import {readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {createHash,randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const env=process.env,pk="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEArXk5vX1aEQPK5P9zOsEq\n0REEhvKErfGT8pQbD8b04rBiGw/+/d5w+U3H2ZObVXoRTpGQb9DVfXzXZ1Ynqmjo\n+KK6P0v6JeloeXwG8y+SflHknHLxGlNGFM+ONa7YCy0KOMseZZKQvbQlxfAhDyWC\nQx08a6gqm3JbBOsMVEAjQfPD0NLi1E9Tio5AkKeXkJGOOVTFIvC73nnLWiYUQy/p\nUWNBnMREGMdxO6fVgAPVX3P6niZF02rGS7jgFMeJBDjmkvdgsMCwhOn3pSnVLLjS\nr+97VBYoIB9uUg7t7p+6S59wzSOF/Ae/x/zsuUxVWTG2W1mflpEcvCRadt83t3z4\n2QIDAQAB\n-----END PUBLIC KEY-----\n", api='https://api.mercadolibre.com';
const h=s=>createHash('sha256').update(s).digest('hex');
const hashes=new Set(['6963ca9204324beb948ddc487c8139a1b2d46a474ca07e1948d53364c447971a','7728fe5c8d6fd571503c27e541b4e3c8e0c938958c291c982fb9baf266c7ec74']);
const isMatch=v=>typeof v==='string'&&hashes.has(h(v.trim()));
const codes=o=>[...(o.attributes||[]).filter(x=>x.id==='SELLER_SKU').map(x=>x.value_name),o.seller_custom_field].filter(Boolean);
const exact=o=>codes(o).length>0&&codes(o).every(isMatch);
const assert=c=>{if(!c)throw Error('guard')};
let report={checked:new Date().toISOString(),rows:[],errors:[]};
async function main(){
 assert(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const secret=env.MELI_CLIENT_SECRET;
 await withRecovery(relay=>exportCatalog({relay,secret,directory:env.RUNNER_TEMP}),{secret});
 const data=readFileSync(join(env.RUNNER_TEMP,'products.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
 const relay=relayClient(),g=await relay('read'),seller=g.seller,grant=cipher(secret,seller).open(g.envelope);
 assert(!grant.pending&&grant.expires>Date.now()+60000);
 async function req(path,method='GET',body){
  assert(path==='/users/me'||/^\/items\/MLC\d+$/.test(path));
  assert(method==='GET'||method==='PUT'&&path.startsWith('/items/')&&Object.keys(body).join()==='status'&&body.status==='paused');
  assert(grant.expires>Date.now()+15000);
  const r=await fetch(api+path,{method,headers:{Authorization:'Bearer '+grant.access_token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!r.ok){let e=Error('http');e.status=r.status;throw e}
  return r.json();
 }
 const me=await req('/users/me');assert(String(me.id)===seller&&me.site_id==='MLC');
 report.scanned=data.length;
 for(const row of data){
  if(!codes(row).some(isMatch)&&!(row.variations||[]).some(v=>codes(v).some(isMatch)))continue;
  const r={id:row.id};report.rows.push(r);
  try{
   assert(/^MLC\d+$/.test(row.id));
   const x=await req('/items/'+row.id);assert(x.id===row.id&&String(x.seller_id)===seller&&x.site_id==='MLC');
   r.title=x.title;r.before=x.status;r.quantity=x.available_quantity;r.price=x.price;r.skus=[...codes(x),...(x.variations||[]).flatMap(codes)];
   const vars=x.variations||[];
   const matching=exact(x)||vars.some(exact);
   if(!matching||!/timbre/i.test(x.title||'')||!/animal/i.test(x.title||'')){r.result='IDENTITY_REVIEW';continue}
   if(vars.length&&!vars.every(exact)){r.result='MIXED_VARIANTS_REVIEW';continue}
   if(x.status!=='active'){r.result=['paused','closed','under_review','inactive','payment_required'].includes(x.status)?'ALREADY_NOT_ACTIVE':'STATUS_REVIEW';r.after=x.status;continue}
   await req('/items/'+row.id,'PUT',{status:'paused'});
   await sleep(1000);const y=await req('/items/'+row.id);
   assert(y.id===x.id&&String(y.seller_id)===seller);
   r.after=y.status;r.quantityAfter=y.available_quantity;r.priceAfter=y.price;
   r.result=y.status==='paused'?'PAUSED_VERIFIED':'NOT_CONFIRMED';
  }catch(e){r.result='ERROR_OR_UNCONFIRMED';r.http=e.status||null}
 }
 if(!report.rows.length)report.result='NO_EXACT_SKU_FOUND';
}
try{await main()}catch(e){report.errors.push({phase:'main',http:e.status||null,error:e.name})}
finally{
 const key=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);
 const raw=Buffer.concat([c.update(JSON.stringify(report),'utf8'),c.final()]);
 const payload=Buffer.concat([iv,c.getAuthTag(),raw]).toString('base64');
 const wrap=publicEncrypt({key:pk,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},key).toString('base64');
 console.log('PRIVATE_KEY_WRAP '+wrap);
 for(let i=0;i<payload.length;i+=2400)console.log('PRIVATE_RESULT '+payload.slice(i,i+2400));
 rmSync(join(env.RUNNER_TEMP,'products.jsonl'),{force:true});
 console.log('Exact seller listing status operation finished; encrypted results only.');
}
