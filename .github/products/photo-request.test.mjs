import test from 'node:test';
import assert from 'node:assert/strict';
import {photoRequest} from './photo-request.mjs';
const sha='1'.repeat(40),prev='2'.repeat(40),path='batches/picture-request.json';
const event={ref:'refs/heads/main',before:prev,after:sha,forced:false,deleted:false};
const base={mode:'preview',id:'MLC123',sku:'SKU',expected_primary_id:'111-MLC123_122026',new_primary_picture_url:'https://yek5shop.sirv.com/test.jpg'};
const apply={...base,mode:'apply',confirmation:'APPLY '+'3'.repeat(64)};
test('dedicated preview and apply push are constrained to exact immutable data',()=>{
  assert.equal(photoRequest({event,head:sha,parent:prev,changes:[path],request:base}).dryRun,true);
  const ready=photoRequest({event,head:sha,parent:prev,changes:[path],request:apply,previous:base});
  assert.equal(ready.op,'pictures');assert.equal(ready.dryRun,false);
  assert.match(ready.csv,/MLC123;SKU/);
  assert.throws(()=>photoRequest({event,head:sha,parent:prev,changes:[path],request:apply,previous:{...base,sku:'OTHER'}}));
  assert.throws(()=>photoRequest({event,head:sha,parent:prev,changes:[path],request:apply,previous:apply}));
});
test('forced pushes, nonmain, mixed commits, replay attempts and non-parent commits cannot apply',()=>{
  for(const overrides of [{event:{...event,forced:true}},{event:{...event,ref:'refs/heads/test'}},
    {changes:[path,'other.js']},{parent:'3'.repeat(40)},{attempt:'2'},{head:'3'.repeat(40)}])
    assert.throws(()=>photoRequest({event,head:sha,parent:prev,changes:[path],request:apply,previous:base,...overrides}));
});
