import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {automatic,live,get,flow} from './check.mjs';
import {health,severity} from './health.mjs';
const minute=60000;

// The durable grant determines eligibility. GitHub metadata only throttles duplicate starts.
export async function decide(read=get,now=Date.now(),status=health){
  const state=await status().catch(()=>null);
  const level=severity(state,now);
  if(level==='blocked')return {due:false,level,error:'Authorization requires recovery. No replay.'};
  if(level==='healthy')return {due:false,level,next:new Date(state.due).toISOString()};
  const since=encodeURIComponent('>='+new Date(now-60*minute).toISOString());
  const recent=[];
  for(let page=1;page<=10;page++){
    const data=await read(flow+'/runs?branch=main&event=workflow_dispatch&created='+since+'&per_page=100&page='+page);
    if(!Array.isArray(data?.workflow_runs))throw Error('Invalid run history');
    for(const r of data.workflow_runs){
      if(!live(r))continue;
      const age=now-Date.parse(r.created_at);
      if(!Number.isFinite(age))throw Error('Invalid run timestamp');
      if(r.status!=='completed' && (automatic(r)||age<minute)){
        if(age>25*minute)return {due:false,level,error:'Automatic job stalled'};
        return {due:false,level,waiting:true};
      }
      if(automatic(r))recent.push(age);
    }
    if(data.workflow_runs.length<100)break;
    if(page===10)throw Error('Incomplete run history');
  }
  // A fresh job rechecks the encrypted record under version control, even after metadata outages.
  const failures=recent.filter(age=>age<60*minute).length;
  const pause=failures>=5?20:failures>=3?10:5;
  return {due:!recent.some(age=>age<pause*minute),level};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const result=await decide();
    if(result.error)throw Error();
    const message='Renewal check '+result.level+'. '+(result.due?'Dispatch due.':result.next?'Next target '+result.next:'Waiting for prior check.');
    console.log(message);
    appendFileSync(process.env.GITHUB_OUTPUT,'due='+result.due+'\n');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,message+'\n');
  }catch{
    console.log('::error::Cannot safely schedule seller renewal. Check the watchdog.');
    process.exitCode=1;
  }
}
