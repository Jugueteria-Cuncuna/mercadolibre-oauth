import test from 'node:test';
import assert from 'node:assert/strict';
import {decide} from './clock.mjs';
const start=Date.parse('2026-12-23T16:58:00Z');
const minute=60_000;
const run={id:51388172292,workflow_id:465456823,head_repository:{id:1482649681},head_branch:'main',
  event:'workflow_dispatch',display_title:'Five-hour seller check',status:'completed',
  conclusion:'success',created_at:'2026-12-23T16:58:03Z'};
const check=(items,mins)=>decide(async()=>({workflow_runs:items}),start+mins*minute);
test('migration preserves the last renewal and a delayed tick catches up once',async()=>{
  assert.deepEqual(await check([run],299),{due:false,next:'2026-12-23T21:58:00.000Z'});
  assert.equal((await check([run],300)).due,true);
  assert.equal((await check([run],310)).due,true);
  for(const conclusion of ['success','failure','cancelled']){
    const attempt={...run,display_title:'Five-hour seller check',created_at:'2026-12-23T22:08:12Z',conclusion};
    assert.equal((await check([attempt,run],320)).due,false);
  }
});
test('fixed UTC windows do not drift with delays, midnight or month boundaries',async()=>{
  let last=run;
  for(let i=1;i<=200;i++){
    const tick=300*i;
    assert.equal((await check([last],tick-1)).due,false);
    const result=await check([last],tick);
    assert.equal(result.due,true);
    assert.equal(Date.parse(result.next),start+(tick+300)*minute);
    last={...run,display_title:'Five-hour seller check',created_at:new Date(start+(tick+10)*minute).toISOString()};
  }
});
test('ordinary runs cannot mask an overdue check, ambiguous metadata fails closed',async()=>{
  for(const delta of [{display_title:'Export'},{head_branch:'other'},{event:'push'},{head_repository:{id:1}}])
    assert.equal((await check([{...run,...delta}],30)).due,true);
  assert.equal((await check([{...run,status:'queued',display_title:'pending'}],30)).waiting,true);
  await assert.rejects(decide(async()=>({})),/Invalid/);
  await assert.rejects(decide(async()=>{throw Error('offline')}),/offline/);
});
test('the timer checks additional pages before dispatching',async()=>{
  const pages=[];
  const read=async path=>{
    pages.push(path);
    return {workflow_runs:pages.length===1?Array(100).fill({...run,display_title:'manual'}):[run]};
  };
  assert.equal((await decide(read,start+minute)).due,false);
  assert.match(pages[1],/page=2$/);
});
