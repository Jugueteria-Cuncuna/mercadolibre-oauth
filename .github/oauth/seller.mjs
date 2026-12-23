import {createCipheriv,createDecipheriv,createHash,generateKeyPairSync,hkdfSync,privateDecrypt,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const app='345824660990592';
const uri='https://jugueteria-cuncuna.github.io/mercadolibre-oauth/';
const edge='https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-standalone';
const api='https://api.mercadolibre.com';
const b64=x=>Buffer.from(x).toString('base64url');
const random=()=>randomBytes(32).toString('hex');
import {SafeError,Expired,expired,retryRead,timing} from './recovery.mjs';
import {health} from '../monitor/health.mjs';
function requireThat(ok,msg){if(!ok)throw new SafeError(msg);}
const tokenOK=t=>typeof t==='string' && t.length>0 && !/\s/.test(t);

export function cipher(secret,seller){
  const context=Buffer.from('mlc-standalone:v1:'+app+':'+seller);
  const key=hkdfSync('sha256',secret,'mercadolibre-oauth',context,32);
  return {
    seal(data){
      const iv=randomBytes(12);
      const c=createCipheriv('aes-256-gcm',key,iv);
      c.setAAD(context);
      return b64(Buffer.concat([iv,c.update(JSON.stringify(data)),c.final(),c.getAuthTag()]));
    },
    open(value){
      try{
        const raw=Buffer.from(value,'base64url');
        const c=createDecipheriv('aes-256-gcm',key,raw.subarray(0,12));
        c.setAAD(context);
        c.setAuthTag(raw.subarray(-16));
        return JSON.parse(Buffer.concat([c.update(raw.subarray(12,-16)),c.final()]).toString());
      }catch{throw new SafeError('Cannot read encrypted grant. Check the secret or authorize again.');}
    }
  };
}

async function request(url,options,stage){
  const r=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(18000)});
  if(!r.ok){
    if(stage==='Seller verification' && await expired(r))throw new Expired('Access token expired.');
    const code=stage==='Token exchange'?(await r.json().catch(()=>null))?.error:null;
    const reason=['invalid_grant','invalid_client','unauthorized_client'].includes(code)?' '+code:'';
    const e=new SafeError(stage+' failed (HTTP '+r.status+').'+reason);
    const after=Number(r.headers.get('retry-after')||0);
    e.transient=[429,500,502,503,504].includes(r.status) && after>=0 && after<=60;
    if(after>0)e.retryAfter=after*1000;
    throw e;
  }
  return r.json();
}
export function relayClient(){
  let jwt,deadline=0;
  return async (op,fields={})=>{
    if(Date.now()>=deadline){
      const u=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
      u.searchParams.set('audience',edge);
      const identity=await request(u,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}},'GitHub identity');
      jwt=identity.value;
      deadline=Date.now()+120000;
    }
    return request(edge,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+jwt},
      body:JSON.stringify({op,...fields})},'Storage '+op);
  };
}

export async function run({secret,pairing='',pkce=false,replace=false,verifyOnly=false,expiredVersion,report=async()=>{},relay=relayClient(),http=request,now=Date.now,sleep=delay}){
  requireThat(tokenOK(secret),'Configure MELI_CLIENT_SECRET.');
  const read=()=>retryRead(()=>relay('read'),sleep);
  const first=await read();
  const {seller}=first;
  requireThat(/^\d+$/.test(seller) && Number.isSafeInteger(first.version),'Invalid storage configuration.');
  const box=cipher(secret,seller);
  let version=first.version;
  let previous=first.envelope;
  // Reconcile lost storage acknowledgments with the identical ciphertext and revision.
  // Never retry the provider POST. Reject every competing version, even after a timeout.
  async function save(data){
    const envelope=box.seal(data);
    for(let i=0;i<3;i++){
      let ack;
      try{ack=await relay('save',{version,envelope})}catch{}
      let saved;
      try{saved=await read()}catch{if(i===2)throw new SafeError('Storage unavailable. Check rotation status.');}
      if(saved){
        requireThat(saved.seller===seller,'Unexpected storage identity.');
        if(saved.version===version+1 && saved.envelope===envelope){
          requireThat(!ack||ack.version===saved.version,'Storage acknowledgement mismatch.');
          version=saved.version;
          previous=envelope;
          return box.open(envelope);
        }
        requireThat(saved.version===version && saved.envelope===previous && !ack,'Encrypted state verification failed.');
      }
      if(i<2)await sleep(1000*2**i);
    }
    throw new SafeError('Encrypted state verification failed.');
  }
  async function finish(data,outcome){
    await report({op:'report',revision:version,outcome,...timing(data)});
    return outcome;
  }
  async function blocked(){
    await report({op:'report',revision:version,outcome:'blocked'}).catch(()=>{});
  }
  async function verify(data){
    const user=await retryRead(()=>http(api+'/users/me',{headers:{Authorization:'Bearer '+data.access_token}},'Seller verification'),sleep);
    requireThat(String(user.id)===seller && user.site_id==='MLC','Unexpected seller or site.');
  }
  async function exchange(fields){
    const t=await http(api+'/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({...fields,client_id:app,client_secret:secret})},'Token exchange');
    requireThat(String(t.user_id)===seller && tokenOK(t.access_token) && tokenOK(t.refresh_token) &&
      Number.isSafeInteger(t.expires_in) && t.expires_in>60,'Invalid token response, seller or offline access.');
    const issued=now();
    return {access_token:t.access_token,refresh_token:t.refresh_token,issued,expires:issued+t.expires_in*1000};
  }
  if(pairing){
    requireThat(/^[a-f0-9]{64}$/.test(pairing),'Use the public pairing ID shown by the callback page.');
    requireThat(!first.envelope || replace,'A grant exists. Choose replacement only for fresh consent.');
    const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:4096});
    const state=random();
    const verifier=pkce?b64(randomBytes(48)):'';
    const challenge=pkce?createHash('sha256').update(verifier).digest('base64url'):'';
    const key=b64(publicKey.export({type:'spki',format:'der'}));
    await relay('open',{gate:pairing,key,state,challenge});
    let ok=false;
    try{
      const end=now()+600000;
      while(now()<end){
        await sleep(5000);
        const msg=await relay('claim');
        if(msg.phase==='ready')continue;
        const code=privateDecrypt({key:privateKey,oaepHash:'sha256',oaepLabel:Buffer.from(state)},
          Buffer.from(msg.packet,'base64url')).toString();
        requireThat(/^[A-Za-z0-9._-]{1,440}$/.test(code),'Invalid authorization response.');
        const grant=await exchange({grant_type:'authorization_code',redirect_uri:uri,code,
          ...(pkce?{code_verifier:verifier}:{})});
        await verify(grant);
        await save(grant);
        ok=true;
        return await finish(grant,'connected');
      }
      throw new SafeError('Authorization expired. Start a new pairing.');
    }finally{await relay('finish',{ok}).catch(()=>{});}
  }
  if(!first.envelope)return 'pending';
  const current=box.open(first.envelope);
  if(current.pending){
    await blocked();
    throw new SafeError('Incomplete rotation. Reauthorize with a new pairing.');
  }
  requireThat(tokenOK(current.access_token) && tokenOK(current.refresh_token) &&
    Number.isSafeInteger(current.expires),'Invalid stored grant.');
  // A recovery request may rotate only the exact version that received an expiry response.
  if(expiredVersion!==undefined && expiredVersion!==version){
    await verify(current);
    return finish(current,'verified');
  }
  // Single operator-requested rotation. Retain the normal CAS and no-replay marker.
  const once=verifyOnly && process.env.GITHUB_EVENT_NAME==='push' &&
    process.env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth' &&
    process.env.GITHUB_REF==='refs/heads/main' && process.env.GITHUB_RUN_ATTEMPT==='1' &&
    version===3 && current.expires===1798066726033 && now()<Date.parse('2026-12-23T19:30:00Z');
  if(!once && (verifyOnly || (expiredVersion===undefined && now()<timing(current).due))){
    try{
      await verify(current);
      return await finish(current,'verified');
    }catch(e){
      if(verifyOnly || !(e instanceof Expired))throw e;
    }
  }
  const operation=random();
  // PREPARING is local. Persist the exclusive marker before starting the exchange.
  await save({pending:true,phase:'EXCHANGE_STARTED',operation,startedAt:now()});
  let next;
  try{
    next=await exchange({grant_type:'refresh_token',refresh_token:current.refresh_token});
    requireThat(next.refresh_token!==current.refresh_token,'Refresh token did not rotate.');
  }catch(e){
    await blocked();
    throw e;
  }
  // PERSISTING. A failure after this point can only retry storage, never OAuth.
  const saved=await save({...next,operation});
  await verify(saved);
  return finish(saved,expiredVersion===undefined?'renewed':'recovered');
}

// Only restart a read phase once. Never re-run a product write or reuse a stale approval.
export async function withRecovery(task,{secret,relay=relayClient(),http=request,report=health,now=Date.now,sleep=delay}){
  try{return await task(relay)}catch(e){
    if(!(e instanceof Expired) || !Number.isSafeInteger(e.revision))throw e;
    await run({secret,relay,http,report,now,sleep,expiredVersion:e.revision});
    return task(relay);
  }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const status=await run({secret:process.env.MELI_CLIENT_SECRET,pairing:process.env.PAIRING,
      verifyOnly:process.env.GITHUB_EVENT_NAME==='push', report:health,
      pkce:process.env.PKCE==='true',replace:process.env.REPLACE==='true'});
    if(status==='pending'){
      console.log('::warning::Seller authorization pending. Open the callback page and pair once.');
      process.exitCode=2;
    }else console.log('Seller status: '+status);
  }catch(e){
    console.log('::error::'+(e instanceof SafeError?e.message:'Connection attempt failed. Check status before retrying.'));
    process.exitCode=1;
  }
}
