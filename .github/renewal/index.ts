// Separate from the token store. Reads only its monotonic version.
import postgres from "npm:postgres@3.4.7";
import {createRemoteJWKSet,jwtVerify} from "npm:jose@6.1.3";
const sql=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:1,idle_timeout:8,connect_timeout:5});
const issuer="https://token.actions.githubusercontent.com";
const keys=createRemoteJWKSet(new URL(issuer+"/.well-known/jwks"));
const audience="https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-renewal-health";
const repo="Jugueteria-Cuncuna/mercadolibre-oauth";
const flow=(name:string)=>repo+"/.github/workflows/"+name+".yml@refs/heads/main";
const reply=(code:number,data:unknown={})=>Response.json(data,{status:code,headers:{"Cache-Control":"no-store"}});
Deno.serve(async req=>{
  if(req.method!=="POST" || req.headers.has("origin") || Number(req.headers.get("content-length"))>2048)return reply(400);
  let b,writer=false;
  try{
    const auth=req.headers.get("authorization")||"";
    if(!auth.startsWith("Bearer "))return reply(401);
    const {payload:p}=await jwtVerify(auth.slice(7),keys,{issuer,audience,algorithms:["RS256"],
      requiredClaims:["exp","iat","sub","run_id","run_attempt"],maxTokenAge:"6m",clockTolerance:5});
    if(p.repository_id!=="1482649681" || p.repository_owner_id!=="369469888" || p.repository!==repo ||
       p.ref!=="refs/heads/main" || p.workflow_ref!==p.job_workflow_ref ||
       !["push","workflow_dispatch","schedule","workflow_run"].includes(String(p.event_name)))return reply(403);
    writer=p.workflow_ref===flow("seller") && ["push","workflow_dispatch","schedule"].includes(String(p.event_name));
    if(!writer && ![flow("seller-clock"),flow("watchdog")].includes(String(p.workflow_ref)))return reply(403);
    b=await req.json();
    if(b.op!=="read" && (!writer || b.op!=="report"))return reply(403);
  }catch{return reply(401)}
  try{
    if(b.op==="report"){
      const {revision,issued,due,expires,outcome}=b;
      if(!Number.isSafeInteger(revision) || !["verified","renewed","connected","recovered","blocked"].includes(outcome))return reply(400);
      const blocked=outcome==="blocked";
      if(!blocked && (![issued,due,expires].every(Number.isSafeInteger) || issued<=0 || issued>Date.now()+60000 ||
          due<=issued || due>issued+18000000 || due>=expires))return reply(400);
      const changed=await sql.begin(async tx=>{
        const updated=await tx`update mlc_standalone.renewal_health h
          set revision=${revision},issued_ms=${blocked?null:issued},due_ms=${blocked?null:due},
          expires_ms=${blocked?null:expires},outcome=${outcome},observed_at=now(),
          rotated_at=case when ${outcome}::text in ('renewed','connected','recovered') then now() else rotated_at end
          where h.singleton and h.revision<=${revision}
            and exists(select 1 from mlc_standalone.connection where singleton and version=${revision})
          returning singleton`;
        if(!updated.length)return false;
        await tx`select mlc_standalone.evaluate_renewal()`;
        return true;
      });
      return reply(changed?200:409);
    }
    const [row]=await sql`select h.revision=c.version as current_version,h.due_ms,h.expires_ms,h.outcome,
      h.checked_at,h.severity,h.recovery_requested from mlc_standalone.renewal_health h
      cross join mlc_standalone.connection c where h.singleton and c.singleton`;
    return reply(200,{current:row.current_version,due:Number(row.due_ms),expires:Number(row.expires_ms),
      outcome:row.outcome,checked:row.checked_at,severity:row.severity,recovery:row.recovery_requested});
  }catch{return reply(503)}
});
