import {setTimeout as delay} from 'node:timers/promises';
export const hour=3600000;
export function timing(grant){
  // Older encrypted records have only the expiry of a six-hour grant.
  const issued=grant.issued??(grant.expires-6*hour);
  const lifetime=grant.expires-issued;
  if(!Number.isSafeInteger(issued)||!Number.isSafeInteger(grant.expires)||lifetime<=60000)
    throw Error('Invalid grant lifetime');
  return {issued,due:Math.min(issued+5*hour,grant.expires-Math.min(hour,Math.floor(lifetime/2))),expires:grant.expires};
}
export class SafeError extends Error {}
export class Expired extends SafeError {}
export async function expired(response){
  if(response.status!==401)return false;
  const body=await response.clone().json().catch(()=>({}));
  const code=String(body?.error||body?.code||'').toLowerCase();
  return ['token_expired','expired_token','access_token_expired','expired_access_token'].includes(code) ||
    (['','invalid_token','unauthorized'].includes(code) &&
    /^(?:the )?access[ _]token (?:has |is )?expired[.!]?$/i.test(String(body?.message||body?.error_description||'').trim()));
}
export async function retryRead(read,sleep=delay){
  for(let i=0;;i++){
    try{return await read()}catch(e){
      if(i>=2 || e instanceof SafeError && !e.transient)throw e;
      await sleep(e.retryAfter??(1000*2**i));
    }
  }
}
export async function retryGet(fetcher,url,options,sleep=delay){
  if(options.method!=='GET')throw new SafeError('Only GET can be retried.');
  for(let i=0;;i++){
    let res;
    try{res=await fetcher(url,{...options,signal:AbortSignal.timeout(20000)})}
    catch(e){if(i===2)throw e}
    if(res && (i===2 || ![429,500,502,503,504].includes(res.status)))return res;
    const seconds=Number(res?.headers.get('retry-after')||2**i);
    if(!(seconds>0 && seconds<=60))return res;
    await res?.body?.cancel();
    await sleep(seconds*1000);
  }
}
