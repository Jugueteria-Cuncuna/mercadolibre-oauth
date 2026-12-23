// A dedicated reviewed main-branch request. No secret or seller data in the manifest.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {runBatch,Problem} from './batch.mjs';

const path='batches/picture-request.json';
const sha=/^[a-f0-9]{40}$/;
const required=['id','sku','expected_primary_id','new_primary_picture_url'];
function check(ok,message){if(!ok)throw new Error(message);}
function equalData(a,b){return required.every(k=>a[k]===b[k]);}
function csvCell(x){return /[;\r\n"]/.test(x)?'"'+x.replaceAll('"','""')+'"':x;}
export function photoRequest({event,head,parent,changes,request,previous,attempt='1'}) {
  check(event?.ref==='refs/heads/main' && event.forced===false && event.deleted===false &&
    sha.test(event.before) && sha.test(event.after) && event.after===head && event.before===parent &&
    attempt==='1' && changes.length===1 && changes[0]===path,'Not an isolated first-attempt main-branch request.');
  check(request && Object.getPrototypeOf(request)===Object.prototype &&
    ['preview','apply'].includes(request.mode) && Object.keys(request).every(k=>
      ['mode','confirmation',...required].includes(k)) &&
    required.every(k=>typeof request[k]==='string' && request[k] && request[k].length<=2048),
    'Invalid photo request.');
  const dryRun=request.mode==='preview';
  if(dryRun)check(!request.confirmation,'Preview cannot carry approval.');
  else check(previous?.mode==='preview' && !previous.confirmation && equalData(request,previous) &&
    /^APPLY [a-f0-9]{64}$/.test(request.confirmation),'Apply requires matching immediately preceding preview.');
  return {op:'pictures',csv:required.join(';')+'\n'+required.map(k=>csvCell(request[k])).join(';'),
    dryRun,confirmation:request.confirmation||'',attempt};
}
function git(...args){return execFileSync('git',args,{encoding:'utf8',timeout:10000,maxBuffer:1000000}).trim();}
function pushInfo(){
  const env=process.env;
  check(env.GITHUB_EVENT_NAME==='push' && env.GITHUB_REF==='refs/heads/main','Expected main branch push.');
  const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
  check(sha.test(event.before) && sha.test(event.after) && event.after===env.GITHUB_SHA,'Invalid event commit.');
  const head=git('rev-parse','HEAD');
  check(head===event.after,'Unexpected checkout commit.');
  const changes=git('diff','--name-only',event.before,event.after,'--').split('\n').filter(Boolean);
  return {env,event,head,changes};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const p=pushInfo();
    if(process.argv[2]==='--detect')console.log(p.changes.includes(path)?'photo':'none');
    else {
      check(p.changes.includes(path),'No dedicated photo request.');
      const parent=git('rev-parse','HEAD^');
      const request=JSON.parse(git('show',p.head+':'+path));
      let previous;
      if(request.mode==='apply')previous=JSON.parse(git('show',p.event.before+':'+path));
      const options=photoRequest({...p,parent,request,previous,attempt:p.env.GITHUB_RUN_ATTEMPT});
      await runBatch({...options,secret:p.env.MELI_CLIENT_SECRET});
    }
  }catch(error){
    // Avoid shell output, API response bodies, environment and any secret.
    console.error('::error::'+(error instanceof Problem?error.message:'Dedicated picture request stopped. Verify request and run results before retrying.'));
    process.exitCode=1;
  }
}
