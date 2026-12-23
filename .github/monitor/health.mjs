import {setTimeout as wait} from 'node:timers/promises';
const endpoint='https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-renewal-health';
export async function health(fields={op:'read'}){
  for(let i=0;i<3;i++){
    try{
      const u=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
      u.searchParams.set('audience',endpoint);
      const get=await fetch(u,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},
        redirect:'error',signal:AbortSignal.timeout(8000)});
      if(!get.ok)throw Error();
      const {value}=await get.json();
      const res=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer '+value,'Content-Type':'application/json'},body:JSON.stringify(fields)});
      if(res.ok)return await res.json();
      if(res.status===409)break;
    }catch{}
    if(i<2)await wait(1000*(i+1));
  }
  throw Error('Renewal metadata unavailable');
}
export function severity(r,now){
  if(!r?.current)return 'unknown';
  if(r.outcome==='blocked')return 'blocked';
  if(!Number.isSafeInteger(r.due)||!Number.isSafeInteger(r.expires)||r.due<=0||r.expires<=r.due)return 'unknown';
  if(now>=r.expires)return 'expired';
  for(const [name,minutes] of [['emergency',45],['critical',30],['warning',15]]){
    if(now>=Math.min(r.due+minutes*60000,r.expires-(60-minutes)*60000))return name;
  }
  return now>=r.due?'due':'healthy';
}
