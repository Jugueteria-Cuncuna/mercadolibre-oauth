import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,inspect,classify} from './check.mjs';

const active={state:'active',path:'.github/workflows/seller.yml'};
const now=Date.parse('2026-12-24T12:00:00Z');
const live={id:123,workflow_id:465456823,head_repository:{id:1482649681},head_branch:'main',
  event:'workflow_dispatch',display_title:'Five-hour seller check',status:'completed',conclusion:'success',created_at:new Date(now-60000).toISOString()};
const job={name:'Verify seller and renew when due',conclusion:'success',
  steps:[{name:'Verify hosted connection',conclusion:'success'}]};
const manual={...live,id:130,display_title:'Mercado Libre seller connection'};
const result=(items,t=now)=>assess(active,items,t);
const health={current:true,outcome:'verified',checked:new Date(now).toISOString(),due:now+60000,expires:now+3660000};
test('manual activity cannot hide an overdue, stale or blocked grant',async()=>{
  const read=async path=>path.endsWith('jobs')?{jobs:[job]}:path.includes('?')?{workflow_runs:[manual]}:active;
  for(const delta of [{current:false},{outcome:'blocked'},{due:now-16*60000},{checked:new Date(now-16*60000).toISOString()}]){
    assert.ok((await inspect(read,now,'',async()=>({...health,...delta}))).error);
  }
});
test('fail closed on disabled, missing or stalled workflows',()=>{
  assert.ok(assess({...active,state:'disabled_inactivity'},[live],now).error);
  assert.ok(result([]).error);
  assert.ok(result([{...manual,status:'queued',created_at:new Date(now-26*60000).toISOString()},live]).error);
  assert.ok(assess(active,[live],now,'999').error);
});
test('all non-success conclusions alert, including skipped and cancelled',()=>{
  for(const conclusion of ['failure','cancelled','skipped','timed_out','action_required',null])
    assert.ok(result([{...live,conclusion}]).error);
  assert.ok(assess(active,[{...manual,id:101,conclusion:'failure'},live],now,'101').error);
});
test('ignore other workflows, pull requests, forks and non-main branches',()=>{
  for(const delta of [{event:'pull_request'},{workflow_id:5},{head_repository:{id:1}},{head_branch:'test'}])
    assert.equal(result([live,{...manual,...delta,conclusion:'failure'}]).id,live.id);
});
test('a test job or skipped live step cannot establish a connection',()=>{
  assert.equal(classify([{...job,name:'Tests'}]),false);
  assert.equal(classify([{...job,steps:[{...job.steps[0],conclusion:'skipped'}]}]),false);
  assert.equal(classify([job]),true);
});
test('read only the workflow, run list and real seller job metadata',async()=>{
  const calls=[];
  const read=async path=>{
    calls.push(path);
    if(path.endsWith('/jobs'))return {jobs:[job]};
    if(path.includes('?'))return {workflow_runs:[live,manual]};
    return active;
  };
  const check=await inspect(read,now,'123',async()=>health);
  assert.equal(check.error,undefined);
  assert.deepEqual(calls,['workflows/465456823','workflows/465456823/runs?branch=main&per_page=50','runs/130/jobs','runs/123/jobs']);
  await assert.rejects(inspect(async()=>{throw Error('unavailable');},now));
});
