import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {automatic,live,get,flow,intervalMinutes} from './check.mjs';

// UTC anchor is the first verified renewal. Daily cron expressions reset at midnight.
const anchor=Date.parse('2026-12-23T16:58:00Z');
const interval=intervalMinutes*60_000;
export async function decide(read=get,now=Date.now()){
  const start=anchor+Math.floor((now-anchor)/interval)*interval;
  const next=new Date(start+interval).toISOString();
  const since=encodeURIComponent('>='+new Date(start).toISOString());
  for(let page=1;page<=10;page++){
    const data=await read(flow+'/runs?branch=main&event=workflow_dispatch&created='+since+'&per_page=100&page='+page);
    const runs=data.workflow_runs;
    if(!Array.isArray(runs))throw Error('Invalid run history');
    // Even a failed attempt consumes this window. Never replay a one-use renewal.
    for(const r of runs){
      if(!live(r) || Date.parse(r.created_at)<start)continue;
      if(automatic(r))return {due:false,next};
      // GitHub may still show the default title just after a dispatch.
      if(r.status!=='completed')return {due:false,next,waiting:true};
    }
    if(runs.length<100)return {due:true,next};
  }
  throw Error('Incomplete run history');
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const {due,next,waiting}=await decide();
  const status=waiting?'Waiting for an active dispatch':due?'Seller check due':'Already dispatched';
  const message=status+'. Next window opens at '+next;
  console.log(message);
  appendFileSync(process.env.GITHUB_OUTPUT,'due='+due+'\n');
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,message+'\n');
}
