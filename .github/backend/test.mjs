import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const code=stripTypeScriptTypes(readFileSync('.github/backend/index.ts','utf8').replace(/^import .*$/gm,''));
const repo='Jugueteria-Cuncuna/mercadolibre-oauth';
const flow=repo+'/.github/workflows/seller.yml@refs/heads/main';
const claims={repository_id:'1482649681',repository_owner_id:'369469888',repository:repo,ref:'refs/heads/main',workflow_ref:flow,job_workflow_ref:flow,event_name:'workflow_dispatch',run_attempt:'1',run_id:'42'};
let handle;
const db={pairing:null,seller:'123',version:0,envelope:null};
const sql={begin:fn=>fn(tx)};
const tx=(q,...v)=>{
 const s=q.join('?');
 if(s.startsWith('select'))return [structuredClone(db)];
 if(s.includes('set pairing='))db.pairing=v[0]??null;
 else if(s.includes('set version=')){db.version++;db.envelope=v[0];}
 else throw new Error(s);
};
tx.json=v=>structuredClone(v);
vm.runInNewContext(code,{Deno:{env:{get:()=>''},serve:fn=>handle=fn},crypto,URL,Response,TextEncoder,
 postgres:()=>sql,createRemoteJWKSet:()=>{},jwtVerify:async()=>({payload:claims})});
const origin='https://jugueteria-cuncuna.github.io';
const proof='7'.repeat(64);
const gate=createHash('sha256').update(proof).digest('hex');
const state='8'.repeat(64);
async function send(op,extra={},auth=true,expected=200){
 const body=JSON.stringify({op,...extra});
 const res=await handle(new Request('https://example.com',{method:'POST',headers:{'content-type':'application/json',
 'content-length':String(body.length),...(auth?{authorization:'Bearer test'}:{origin})},body}));
 assert.equal(res.status,expected,op);
 return await res.json();
}
await send('read',{},false,401);
claims.event_name='pull_request';
await send('read',{},true,403);
claims.event_name='workflow_dispatch';
assert.equal((await send('read')).version,0);
await send('open',{gate,state,key:'a'.repeat(730),challenge:''});
assert.equal((await send('status',{proof:gate},false)).phase,'waiting');
assert.equal((await send('status',{proof},false)).phase,'ready');
const packet='p'.repeat(683);
await send('submit',{proof:gate,state,packet},false,403);
await send('submit',{proof,state,packet},false);
await send('submit',{proof,state,packet},false,409);
assert.equal((await send('claim')).packet,packet);
await send('claim',{},true,409);
const envelope='x'.repeat(100);
await send('save',{envelope,version:0});
await send('save',{envelope,version:0},true,409);
assert.equal((await send('read')).envelope,envelope);
await send('finish',{ok:true});
assert.equal((await send('status',{proof},false)).phase,'connected');
console.log('Relay handshake, access controls, replay and version conflict passed');

// Exercise the production worker against the actual relay validation rules.
const {cipher,run}=await import('../oauth/seller.mjs');
const secret='synthetic-key', box=cipher(secret,db.seller);
const now=()=>1700000000000;
const grant={access_token:'access0',refresh_token:'refresh0',expires:now()+3*3600000};
await send('save',{envelope:box.seal(grant),version:db.version});
let exchanges=0;
const http=async url=>{
  if(url.endsWith('/users/me'))return {id:123,site_id:'MLC'};
  assert.equal(url,'https://api.mercadolibre.com/oauth/token');
  assert.deepEqual(box.open(db.envelope),{pending:true,startedAt:now()});
  exchanges++;
  return {user_id:123,access_token:'access1',refresh_token:'refresh1',expires_in:21600};
};
const options={secret,now,http,relay:send,fiveHourCheck:true};
assert.equal(await run(options),'renewed');
assert.equal(await run(options),'verified');
assert.equal(exchanges,1);
console.log('Relay accepted the renewal marker and the next check reused the saved grant');
