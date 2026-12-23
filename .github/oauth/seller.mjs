import {createCipheriv,createDecipheriv,createHash,generateKeyPairSync,hkdfSync,privateDecrypt,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const app='345824660990592';
const uri='https://jugueteria-cuncuna.github.io/mercadolibre-oauth/';
const edge='https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-standalone';
const api='https://api.mercadolibre.com';
const b64=x=>Buffer.from(x).toString('base64url');
const random=()=>randomBytes(32).toString('hex');
class SafeError extends Error {}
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
  requireThat(r.ok,stage+' failed (HTTP '+r.status+').');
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

export async function run({secret,pairing='',pkce=false,replace=false,fiveHourCheck=false,relay=relayClient(),http=request,now=Date.now,sleep=delay}){
  requireThat(tokenOK(secret),'Configure MELI_CLIENT_SECRET.');
  const first=await relay('read');
  const {seller}=first;
  requireThat(/^\d+$/.test(seller) && Number.isSafeInteger(first.version),'Invalid storage configuration.');
  const box=cipher(secret,seller);
  let version=first.version;
  async function save(data){
    const envelope=box.seal(data);
    const written=await relay('save',{version,envelope});
    const saved=await relay('read');
    requireThat(written.version===version+1 && saved.version===written.version &&
      saved.envelope===envelope && saved.seller===seller,'Encrypted state verification failed.');
    version=written.version;
    return box.open(saved.envelope);
  }
  async function verify(data){
    const user=await http(api+'/users/me',{headers:{Authorization:'Bearer '+data.access_token}},'Seller verification');
    requireThat(String(user.id)===seller && user.site_id==='MLC','Unexpected seller or site.');
  }
  async function exchange(fields){
    const t=await http(api+'/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({...fields,client_id:app,client_secret:secret})},'Token exchange');
    requireThat(String(t.user_id)===seller && tokenOK(t.access_token) && tokenOK(t.refresh_token) &&
      Number.isSafeInteger(t.expires_in) && t.expires_in>60,'Invalid token response, seller or offline access.');
    return {access_token:t.access_token,refresh_token:t.refresh_token,expires:now()+t.expires_in*1000};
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
        return 'connected';
      }
      throw new SafeError('Authorization expired. Start a new pairing.');
    }finally{await relay('finish',{ok}).catch(()=>{});}
  }
  if(!first.envelope)return 'pending';
  const current=box.open(first.envelope);
  requireThat(!current.pending && tokenOK(current.access_token) && tokenOK(current.refresh_token) &&
    Number.isSafeInteger(current.expires),'Incomplete rotation. Reauthorize with a new pairing.');
  // Cover the next scheduled interval and 30 minutes of queueing. A duplicate
  // check just after a six-hour grant was saved still reuses that grant.
  const renewWithinMinutes=fiveHourCheck ? 5*60+30 : 120;
  if(current.expires>now()+renewWithinMinutes*60_000){
    await verify(current);
    return 'verified';
  }
  // Persist a one-use marker BEFORE the POST. Never retry an uncertain rotation.
  await save({pending:true,startedAt:now()});
  const next=await exchange({grant_type:'refresh_token',refresh_token:current.refresh_token});
  requireThat(next.refresh_token!==current.refresh_token,'Refresh token did not rotate.');
  const saved=await save(next);
  await verify(saved);
  return 'renewed';
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const status=await run({secret:process.env.MELI_CLIENT_SECRET,pairing:process.env.PAIRING,
      fiveHourCheck:process.env.FIVE_HOUR_CHECK==='true',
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
