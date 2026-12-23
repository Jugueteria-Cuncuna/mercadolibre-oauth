import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

const repo = 'Jugueteria-Cuncuna/mercadolibre-oauth';
const base = 'https://api.github.com/repos/' + repo + '/actions/';
export const flow = 'workflows/465456823';
const minute = 60_000;
const events = ['workflow_dispatch','push'];
export const intervalMinutes = 5*60;
const deadlineMinutes = intervalMinutes+30;
export const automatic = r => r.event==='workflow_dispatch' && r.display_title==='Five-hour seller check';
export const live = r => r.workflow_id === 465456823 && r.head_repository?.id === 1482649681 &&
  r.head_branch === 'main' && events.includes(r.event) && Number.isSafeInteger(r.id);
const link = id => 'https://github.com/' + repo + '/actions/runs/' + id;

export function assess(workflow, runs, now, completedId) {
  if (workflow.state !== 'active' || workflow.path !== '.github/workflows/seller.yml')
    return {error:'Seller workflow disabled or changed'};
  const eligible = runs.filter(live).sort((a,b)=>b.id-a.id);
  const complete = eligible.filter(r=>r.status==='completed');
  const latest = complete[0];
  if (completedId) {
    const trigger = complete.find(r=>String(r.id)===completedId);
    if (!trigger) return {error:'Cannot confirm the triggering run'};
    if (trigger.conclusion !== 'success') return {error:'Seller check did not succeed', id:trigger.id};
  }
  const stalled = eligible.find(r=>r.status!=='completed' && now-Date.parse(r.created_at)>25*minute);
  if (stalled) return {error:'Seller check has stalled', id:stalled.id};
  if (!latest) return {error:'No completed seller check'};
  if (latest.conclusion !== 'success') return {error:'Latest seller check did not succeed', id:latest.id};
  const scheduled = complete.find(automatic);
  if (scheduled && scheduled.conclusion!=='success')
    return {error:'Unsuccessful automatic check',id:scheduled.id};
  // Anchor the initial grace period to the first confirmed login, never a later manual run.
  const last = scheduled?.created_at || '2026-12-23T13:13:19Z';
  const age = now-Date.parse(last);
  if (!Number.isFinite(age) || age>deadlineMinutes*minute)
    return {error:'No automatic seller check within '+deadlineMinutes+' minutes',id:scheduled?.id||latest.id};
  return {id:latest.id,scheduled:scheduled?.id};
}

export function classify(jobs) {
  const job=jobs.find(j=>j.name==='Verify seller and renew when due');
  const step=job?.steps?.find(s=>s.name==='Verify hosted connection');
  return job?.conclusion==='success' && step?.conclusion==='success';
}

export async function get(path) {
  // Fixed GitHub origin and read-only metadata. Never fetch artifacts, token contents or job logs.
  for(let attempt=0;attempt<3;attempt++){
    try {
      const r=await fetch(base+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(12000),
        headers:{Authorization:'Bearer '+process.env.GH_READ,Accept:'application/vnd.github+json'}});
      if(r.ok) return await r.json();
      if(r.status<500 && r.status!==429) break;
    } catch {}
    if(attempt<2) await wait(2000*(attempt+1));
  }
  throw Error('Monitoring API unavailable');
}

export async function inspect(read=get,now=Date.now(),trigger=process.env.COMPLETED_ID){
  const [workflow,runs]=await Promise.all([read(flow),read(flow+'/runs?branch=main&per_page=50')]);
  const result=assess(workflow,runs.workflow_runs,now,trigger);
  if(result.error) return result;
  const ids=new Set([result.id,result.scheduled,Number(trigger)].filter(Boolean));
  for (const id of ids) {
    const data=await read('runs/'+id+'/jobs');
    if(!classify(data.jobs)) return {error:'Live seller verification missing or skipped',id};
  }
  return result;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=await inspect().catch(()=>({error:'Monitoring unavailable. Seller status is unknown'}));
  const info=result.id ? ' '+link(result.id) : '';
  const message=result.error || (result.scheduled ? 'Recent schedule and live seller check confirmed' :
    'Live seller check confirmed. Waiting for first scheduled check');
  if(result.error){
    console.log('::error title=Mercado Libre connection alert::'+message+info);
    process.exitCode=1;
  }else console.log(message+info);
  if(process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,message+info+'\n');
}
