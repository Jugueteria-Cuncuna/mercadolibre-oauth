import test from 'node:test';
import assert from 'node:assert/strict';
import {decide} from './clock.mjs';
import {severity} from './health.mjs';
const minute=60000;
const due=Date.parse('2028-02-29T23:58:00Z');
const grant={current:true,due,expires:due+60*minute,outcome:'renewed'};
const run={id:1,workflow_id:465456823,head_repository:{id:1482649681},head_branch:'main',
  event:'workflow_dispatch',display_title:'Five-hour seller check',status:'completed',
  conclusion:'success',created_at:new Date(due).toISOString()};
const check=(items,mins,g=grant)=>decide(async()=>({workflow_runs:items}),due+mins*minute,async()=>g);
test('issue-based deadlines cross midnight and alert before expiry',async()=>{
  for(const [offset,level] of [[-1,'healthy'],[0,'due'],[15,'warning'],[30,'critical'],[45,'emergency'],[60,'expired']]){
    assert.equal(severity(grant,due+offset*minute),level);
    assert.equal((await check([],offset)).due,offset>=0);
  }
});
test('a failed or cancelled run no longer consumes an entire window',async()=>{
  for(const conclusion of ['failure','cancelled','skipped','timed_out','success']){
    const r={...run,conclusion};
    assert.equal((await check([r],4)).due,false);
    assert.equal((await check([r],5)).due,true);
    assert.equal((await check([r],6,{...grant,due:due+300*minute,expires:due+360*minute})).due,false);
  }
});
test('do not replay a blocked exchange or overlap a queued check',async()=>{
  assert.ok((await check([],1,{...grant,outcome:'blocked'})).error);
  assert.ok((await check([{...run,status:'queued'}],1)).waiting);
  assert.ok((await check([{...run,status:'queued'}],30)).error);
  for(const delta of [{display_title:'Export'},{head_branch:'other'},{event:'push'},{head_repository:{id:1}}])
    assert.equal((await check([{...run,...delta}],1)).due,true);
  await assert.rejects(decide(async()=>({}),due,async()=>grant),/Invalid/);
  await assert.rejects(decide(async()=>{throw Error('offline')},due,async()=>grant),/offline/);
});
test('pagination and unknown metadata use the guarded coordinator',async()=>{
  const pages=[];
  const read=async path=>{pages.push(path);return {workflow_runs:pages.length===1?Array(100).fill({...run,display_title:'manual'}):[run]}};
  assert.equal((await decide(read,due+minute,async()=>null)).due,false);
  assert.match(pages[1],/page=2$/);
  assert.equal((await check([],1,{current:false})).due,true);
});
