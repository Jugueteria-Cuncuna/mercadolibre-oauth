import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {run,cipher} from './seller.mjs';

const secret='synthetic-secret';
const seller='123';
const fixture=()=>{
  let clock=1700000000000, version=0, envelope=null, session, packet, done;
  const requests=[];
  const box=cipher(secret,seller);
  const grant=n=>({access_token:'test-access-'+n,refresh_token:'test-refresh-'+n,user_id:123,expires_in:21600});
  const options={secret,now:()=>clock,sleep:async()=>{},relay:async(op,b)=>{
    if(op==='read')return {seller,version,envelope};
    if(op==='save'){
      assert.equal(b.version,version);
      assert.match(b.envelope,/^[a-zA-Z0-9_-]{60,12000}$/);
      assert.ok(!b.envelope.includes('test-'));
      envelope=b.envelope;
      return {version:++version};
    }
    if(op==='open'){session=b;return {};}
    if(op==='claim')return {packet};
    if(op==='finish'){done=b.ok;return {};}
    assert.fail('unexpected operation');
  },http:async(url,{body,headers})=>{
    if(url==='https://api.mercadolibre.com/users/me'){
      requests.push(headers.Authorization);
      return {id:123,site_id:'MLC'};
    }
    assert.equal(url,'https://api.mercadolibre.com/oauth/token');
    const data=Object.fromEntries(body);
    assert.equal(data.client_id,'345824660990592');
    assert.equal(data.client_secret,secret);
    requests.push(data.grant_type);
    if(data.grant_type==='authorization_code'){
      assert.equal(data.code,'test-code');
      assert.equal(data.redirect_uri,'https://jugueteria-cuncuna.github.io/mercadolibre-oauth/');
      assert.equal(createHash('sha256').update(data.code_verifier).digest('base64url'),session.challenge);
      return grant(1);
    }
    assert.equal(data.refresh_token,'test-refresh-1');
    assert.deepEqual(box.open(envelope),{pending:true,phase:'EXCHANGE_STARTED',operation:box.open(envelope).operation,startedAt:clock});
    assert.match(box.open(envelope).operation,/^[a-f0-9]{64}$/);
    return grant(2);
  }};
  return {options,requests,get session(){return session;},get done(){return done;},
    set packet(p){packet=p;},advance:ms=>clock+=ms,
    seed:()=>{envelope=box.seal({...grant(1),expires:clock+1});},
    value:()=>box.open(envelope)};
};

test('actual browser callback, first consent, delayed refresh, readback and reuse',async()=>{
  const f=fixture(), storage=new Map(), elements={}, page='https://jugueteria-cuncuna.github.io/mercadolibre-oauth/';
  const script=readFileSync('hosted.js','utf8');
  let start,auth,proof;
  const window={}; window.self=window.top=window;
  const context={URL,URLSearchParams,TextEncoder,Uint8Array,crypto:webcrypto,atob,btoa,AbortSignal,window,
    location:{href:page,search:'',hash:'',pathname:'/mercadolibre-oauth/',replace:u=>{auth=new URL(u);}},
    history:{replaceState(){}},sessionStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k),removeItem:k=>storage.delete(k)},
    document:{querySelector:k=>elements[k]??={dataset:{},addEventListener:(_,fn)=>{start=fn;}}}};
  let resume;
  context.setTimeout=fn=>{resume=fn;};
  context.fetch=async(url,{body})=>{
    assert.equal(url,'https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-standalone');
    const b=JSON.parse(body);
    proof??=b.proof;
    assert.equal(b.proof,proof);
    assert.equal(createHash('sha256').update(proof).digest('hex'),f.session.gate);
    assert.ok(!body.includes('test-code'));
    if(b.op==='submit'){assert.equal(b.state,f.session.state);f.packet=b.packet;}
    return {ok:true,json:async()=>({...f.session,phase:f.done?'connected':'ready'})};
  };
  await vm.runInNewContext(script,context);
  const waiting=start();
  while(!resume)await new Promise(r=>setImmediate(r));
  let finish;
  f.options.sleep=async()=>{
    resume();await waiting;
    assert.equal(auth.origin,'https://auth.mercadolibre.cl');
    assert.equal(auth.searchParams.get('client_id'),'345824660990592');
    assert.equal(auth.searchParams.get('code_challenge'),f.session.challenge);
    context.location.search='?code=test-code&state='+auth.searchParams.get('state');
    resume=null;
    finish=vm.runInNewContext(script,context);
    while(!resume)await new Promise(r=>setImmediate(r));
  };
  const pairing=elements['#pairing'].textContent;
  assert.equal(await run({...f.options,pairing,pkce:true}),'connected');
  resume();await finish;
  assert.equal(elements.article.dataset.status,'ok');
  assert.equal(storage.size,0);
  assert.equal(await run(f.options),'verified');
  f.advance(5*3600*1000);
  assert.equal(await run(f.options),'renewed');
  assert.equal(f.value().refresh_token,'test-refresh-2');
  assert.equal(await run(f.options),'verified');
  assert.deepEqual(f.requests,['authorization_code','Bearer test-access-1','Bearer test-access-1',
    'refresh_token','Bearer test-access-2','Bearer test-access-2']);
});
test('missing grant is pending, never treated as verified',async()=>{
  const f=fixture();
  assert.equal(await run(f.options),'pending');
  await assert.rejects(run({...f.options,secret:''}),/MELI_CLIENT_SECRET/);
  await assert.rejects(run({...f.options,pairing:'invalid'}),/pairing ID/);
});
test('missing or wrong keys fail closed',async()=>{
  const f=fixture();f.seed();
  await assert.rejects(run({...f.options,secret:'wrong'}),/Cannot read/);
  assert.deepEqual(f.requests,[]);
});
test('a lost refresh response stops all replay',async()=>{
  const f=fixture();f.seed();
  let calls=0;
  const http=async()=>{calls++;throw Error('lost');};
  await assert.rejects(run({...f.options,http}),/lost/);
  await assert.rejects(run({...f.options,http}),/Incomplete rotation/);
  assert.equal(calls,1);
});
test('a failed durable marker prevents exchange',async()=>{
  const f=fixture();f.seed();
  const relay=async(op,b)=>op==='save'?{version:1}:f.options.relay(op,b);
  await assert.rejects(run({...f.options,relay}),/verification failed/);
  assert.deepEqual(f.requests,[]);
});
test('wrong seller and unchanged refresh token are rejected',async()=>{
  for(const [id,token] of [[888,'changed'],[123,'test-refresh-1']]){
    const f=fixture();f.seed();
    const http=async()=>({user_id:id,access_token:'token',refresh_token:token,expires_in:21600});
    await assert.rejects(run({...f.options,http}),/Invalid token|did not rotate/);
    assert.equal(f.value().pending,true);
  }
});
