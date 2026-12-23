import {test} from 'node:test';
import assert from 'node:assert/strict';
import {run,cipher,withRecovery} from './seller.mjs';
import {hour,Expired,expired,retryGet,timing} from './recovery.mjs';

function fixture({age=5*hour,failure='',lost=0,conflicts=0,failVerify=0}={}){
  const secret='test-only',seller='123',box=cipher(secret,seller);
  let version=3,posts=0,reads=0;
  let envelope=box.seal({access_token:'original-a',refresh_token:'original-r',issued:0,expires:6*hour});
  const reports=[];
  const options={secret,now:()=>age,sleep:async()=>{},report:async d=>reports.push(d),
    relay:async(op,args)=>{
      if(op==='read')return {seller,envelope,version};
      assert.equal(op,'save');
      if(args.version!==version)throw Error('409');
      if(version===4 && conflicts-->0)throw Error('offline');
      envelope=args.envelope;version++;
      if(lost-->0)throw Error('ack lost');
      return {version};
    },
    http:async(url,o)=>{
      if(url.endsWith('/users/me')){
        reads++;
        if(failVerify-->0)throw Error('offline');
        return {id:123,site_id:'MLC'};
      }
      assert.equal(url,'https://api.mercadolibre.com/oauth/token');
      assert.equal(o.method,'POST');
      assert.equal(o.body.get('refresh_token'),'original-r');
      posts++;
      if(failure)throw Error(failure);
      return {user_id:123,access_token:'changed-a',refresh_token:'changed-r',expires_in:21600};
    }};
  return {options,reports,snapshot:()=>({version,posts,reads,data:box.open(envelope)})};
}
test('100 simultaneous attempts consume one refresh token',async()=>{
  const f=fixture();
  const results=await Promise.allSettled(Array.from({length:100},()=>run(f.options)));
  assert.equal(results.filter(r=>r.value==='renewed').length,1);
  assert.equal(f.snapshot().posts,1);
  assert.equal(f.snapshot().version,5);
});
test('lost storage acknowledgements and pre-commit outages reuse identical ciphertext',async()=>{
  for(const flags of [{lost:2},{conflicts:2},{failVerify:2}]){
    const f=fixture(flags);
    assert.equal(await run(f.options),'renewed');
    assert.equal(f.snapshot().posts,1);
    assert.equal(f.snapshot().data.refresh_token,'changed-r');
    assert.deepEqual(f.reports,[{op:'report',revision:5,outcome:'renewed',issued:5*hour,due:10*hour,expires:11*hour}]);
  }
});
test('uncertain exchanges and rejected grants never replay',async()=>{
  for(const failure of ['timeout','invalid_grant','400','401','403','429','500','502','503','504']){
    const f=fixture({failure});
    await assert.rejects(run(f.options));
    await assert.rejects(run(f.options),/Incomplete/);
    assert.equal(f.snapshot().posts,1);
    assert.equal(f.reports.at(-1).outcome,'blocked');
  }
});
test('verify-only pushes and legacy grants respect issuance',async()=>{
  const f=fixture();
  assert.equal(await run({...f.options,verifyOnly:true}),'verified');
  assert.equal(f.snapshot().posts,0);
  assert.equal(timing({expires:6*hour}).due,5*hour);
  assert.equal(timing({issued:hour,expires:3*hour}).due,2*hour);
});
test('recover an expired safe read once, never a permission failure or stale version',async()=>{
  for(const [status,error,want] of [[401,'expired_token',true],[401,'unauthorized_scopes',false],
      [401,'invalid_token',false],[403,'expired_token',false],[401,'revoked',false]]){
    assert.equal(await expired(Response.json({error},{status})),want);
  }
  for(const revision of [3,2]){
    const f=fixture({age:hour});
    let calls=0;
    await assert.rejects(withRecovery(async()=>{calls++;throw Object.assign(new Expired(),{revision})},f.options),Expired);
    assert.equal(calls,2);
    assert.equal(f.snapshot().posts,revision===3?1:0);
  }
});
test('safe reads back off, writes are never retried',async()=>{
  for(const status of [429,500,502,503,504]){
    let n=0;
    const result=await retryGet(async()=>new Response(null,{status:++n<3?status:200}),'mock',{method:'GET'},async()=>{});
    assert.equal(result.status,200);assert.equal(n,3);
  }
  for(const method of ['POST','PUT','PATCH','DELETE']){
    let calls=0;
    await assert.rejects(retryGet(async()=>{calls++},'mock',{method}));
    assert.equal(calls,0);
  }
});
