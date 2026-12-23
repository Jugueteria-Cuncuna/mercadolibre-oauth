// Pure simulation of the unmodified production worker. No production storage or network.
import {run,cipher} from '../oauth/seller.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const hour=3600000;
const secret='synthetic-key',seller='123';
function setup(){
  const box=cipher(secret,seller);
  let version=1,clock=0,rotations=0,checks=0;
  let envelope=box.seal({expires:6*hour,access_token:'access0',refresh_token:'refresh0'});
  const relay=async (op,b)=>{
    if(op==='read')return {version,seller,envelope};
    assert.equal(op,'save');
    assert.equal(b.version,version);
    envelope=b.envelope;
    return {version:++version};
  };
  const http=async (url,o)=>{
    if(url==='https://api.mercadolibre.com/users/me'){
      assert.equal(o.headers.Authorization,'Bearer access'+rotations);
      checks++;
      return {id:123,site_id:'MLC'};
    }
    assert.equal(url,'https://api.mercadolibre.com/oauth/token');
    assert.equal(o.body.get('grant_type'),'refresh_token');
    assert.equal(o.body.get('refresh_token'),'refresh'+rotations);
    assert.equal(o.body.get('client_secret'),secret);
    assert.deepEqual(box.open(envelope),{pending:true,startedAt:clock});
    rotations++;
    return {user_id:123,expires_in:21600,access_token:'access'+rotations,refresh_token:'refresh'+rotations};
  };
  return {tick:(time,fiveHourCheck=false)=>{clock=time;return run({secret,relay,http,fiveHourCheck,now:()=>clock});},
    counts:()=>({rotations,checks,version})};
}
test('48 hourly invocations reuse each saved grant and perform 12 one-time rotations',async()=>{
  const f=setup();
  for(let i=1;i<=48;i++)assert.equal(await f.tick(i*hour),i%4===0?'renewed':'verified');
  assert.deepEqual(f.counts(),{rotations:12,checks:48,version:25});
});
test('no early rotation or second rotation on a repeated check',async()=>{
  const f=setup();
  assert.equal(await f.tick(4*hour-1),'verified');
  assert.equal(await f.tick(4*hour),'renewed');
  assert.equal(await f.tick(4*hour+1),'verified');
  assert.equal(await f.tick(9*hour),'renewed');
  assert.equal(f.counts().rotations,2);
});

test('five-hour checks rotate once per interval across midnight and reuse fresh grants',async()=>{
  const f=setup();
  for(let i=1;i<=12;i++){
    const at=i*5*hour;
    assert.equal(await f.tick(at,true),'renewed');
    assert.equal(await f.tick(at+1000,true),'verified');
  }
  assert.deepEqual(f.counts(),{rotations:12,checks:24,version:25});
});
test('a grant issued between checks must last until the following check plus the buffer',async()=>{
  const f=setup();
  assert.equal(await f.tick(hour/2-1,true),'verified');
  assert.equal(await f.tick(hour/2,true),'renewed');
  assert.equal(await f.tick(5*hour,true),'renewed');
  assert.equal(await f.tick(10*hour+hour/2,true),'renewed');
});
