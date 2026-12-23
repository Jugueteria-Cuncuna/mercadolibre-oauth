import postgres from "npm:postgres@3.4.7";
import {createRemoteJWKSet,jwtVerify} from "npm:jose@6.1.3";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {prepare:false, max:1, idle_timeout:8,connect_timeout:5});
const origin = "https://jugueteria-cuncuna.github.io";
const issuer = "https://token.actions.githubusercontent.com";
const audience = "https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-standalone";
const keys = createRemoteJWKSet(new URL(issuer+"/.well-known/jwks"));
const repo = "Jugueteria-Cuncuna/mercadolibre-oauth";
const flow = repo+"/.github/workflows/seller.yml@refs/heads/main";
const headers = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS",
  "Access-Control-Allow-Headers":"content-type","Cache-Control":"no-store","Referrer-Policy":"no-referrer"};
const reply=(status:number,data:unknown={})=>Response.json(data,{status,headers});
const hex=(s:unknown)=>typeof s==="string" && /^[a-f0-9]{64}$/.test(s);
Deno.serve(async req=>{
  const site=req.headers.get("origin");
  if (site && site!==origin) return reply(403);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST" || req.headers.get("content-type")!=="application/json" ||
    !(Number(req.headers.get("content-length"))<=16000 && Number(req.headers.get("content-length"))>0))return reply(400);
  let b;
  try { b=await req.json(); } catch { return reply(400); }
  if(!b || typeof b.op!=="string")return reply(400);
  let run="", gate="", manual=false;
  if(["status","submit"].includes(b.op)){
    if(site!==origin || !hex(b.proof))return reply(403);
    const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(b.proof));
    gate=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
  }else{
    try{
      const token=req.headers.get("authorization")||"";
      if(!token.startsWith("Bearer "))return reply(401);
      const {payload:p}=await jwtVerify(token.slice(7),keys,{issuer,audience,algorithms:["RS256"],
        requiredClaims:["sub","iat","exp","run_id","run_attempt"],maxTokenAge:"6m",clockTolerance:5});
      if(p.repository_id!=="1482649681" || p.repository_owner_id!=="369469888" || p.repository!==repo ||
          p.ref!=="refs/heads/main" || p.workflow_ref!==flow || p.job_workflow_ref!==flow ||
          !["workflow_dispatch","schedule","push"].includes(String(p.event_name)))return reply(403);
      manual=p.event_name==="workflow_dispatch" && p.run_attempt==="1";
      run=p.run_id+"/"+p.run_attempt;
    }catch{return reply(401)}
  }
  try{
    return await sql.begin(async tx=>{
      const [row]=await tx`select seller,version,envelope,pairing from mlc_standalone.connection where singleton for update`;
      const now=Date.now();
      let p=row.pairing;
      if(p && p.until<=now){p=null;await tx`update mlc_standalone.connection set pairing=null where singleton`;}
      if(run && b.op==="read")return reply(200,{seller:row.seller,version:row.version,envelope:row.envelope});
      if(run && b.op==="save"){
        if(b.version!==row.version)return reply(409);
        if(typeof b.envelope!=="string" || !/^[A-Za-z0-9_-]{60,12000}$/.test(b.envelope))return reply(400);
        await tx`update mlc_standalone.connection set version=version+1,envelope=${b.envelope} where singleton`;
        return reply(200,{version:row.version+1});
      }
      if(run && b.op==="open" && manual && hex(b.gate) && hex(b.state) &&
          typeof b.key==="string" && /^[A-Za-z0-9_-]{500,900}$/.test(b.key) &&
          (b.challenge==="" || /^[A-Za-z0-9_-]{43}$/.test(b.challenge))){
        p={run,gate:b.gate,state:b.state,key:b.key,challenge:b.challenge,phase:"ready",until:now+600000};
      }else if(run && p?.run===run && b.op==="claim"){
        if(p.phase==="ready")return reply(200,{phase:"ready"});
        if(p.phase!=="sent")return reply(409);
        const packet=p.packet;
        delete p.packet;
        p.phase="claimed";p.until=now+120000;
        await tx`update mlc_standalone.connection set pairing=${tx.json(p)} where singleton`;
        return reply(200,{packet});
      }else if(run && p?.run===run && b.op==="finish"){
        p.phase=b.ok===true && p.phase==="claimed"?"connected":"failed";
        delete p.packet;p.until=now+120000;
      }else if(gate && gate===p?.gate){
        if(b.op==="status")return reply(200,{phase:p.phase,state:p.state,key:p.key,challenge:p.challenge});
        if(p.phase!=="ready" || b.state!==p.state || typeof b.packet!=="string" ||
            !/^[A-Za-z0-9_-]{683}$/.test(b.packet))return reply(409);
        p.phase="sent";p.packet=b.packet;
      }else if(gate && b.op==="status")return reply(200,{phase:"waiting"});
      else return reply(403);
      await tx`update mlc_standalone.connection set pairing=${tx.json(p)} where singleton`;
      return reply(200,{ok:true});
    });
  }catch{return reply(503)}
});
