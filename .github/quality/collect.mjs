// Fetch only audit evidence for IDs already verified by the export. Never store description text or seller details.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

function category(data) {
  if (!Array.isArray(data) || !data.length) return null;
  return data.filter(a=>/^[A-Z0-9_]+$/.test(a.id) && !a.tags?.hidden && !a.tags?.read_only)
    .map(a=>({id:a.id, name:a.name || a.id, required:!!a.tags?.required, new:!!a.tags?.new_required,
      catalog:!!a.tags?.catalog_listing_required, conditional:!!a.tags?.conditional_required}));
}

export function performance(data, id, listings) {
  if (data?.entity_id!==id || !Array.isArray(data.buckets) ||
    !Number.isFinite(data.score) || data.score<0 || data.score>100) return null;
  const pending=[];
  for (const bucket of data.buckets) {
    if (!['CHARACTERISTICS','USER_PRODUCT','OFFER',...listings].includes(bucket.key)) continue;
    for (const v of bucket.variables || []) {
      for (const r of v.rules || []) {
        if (r.status!=='PENDING' || !/^[A-Z0-9_]+$/.test(r.key)) continue;
        pending.push({key:r.key.replace(/^UP_/,''),warning:r.mode==='WARNING',
          listing:listings.includes(bucket.key)?bucket.key:null,
          label:String(r.wordings?.label || v.title || r.key).slice(0,150)});
      }
    }
  }
  return {score:data.score,level:data.level_wording || data.level || '',pending};
}

export async function collect({source,directory,get,now=Date.now,sleep=pause,log=console.log}) {
  const rows=readFileSync(source,'utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line));
  const categories=new Map(), groups=new Map(), descriptions=new Map(), scores=new Map();
  const tasks=[];
  const disabled=new Set();
  let requests=0;
  const start=now();
  // Treat inaccessible optional evidence as unknown, never as a publication defect.
  async function read(kind,path) {
    if (disabled.has(kind)) return null;
    requests++;
    let response;
    try {
      response=await get(path,kind,[400,403,404],true);
    } catch (error) {
      // An isolated missing resource or transient failure is not evidence of a missing product field.
      if (/HTTP 5[0-9]{2}/.test(error.message) || ['TimeoutError','TypeError','SyntaxError'].includes(error.name)) return null;
      if (/HTTP 429|rate limit/.test(error.message)) { disabled.add(kind); return null; }
      throw error;
    }
    if (response.status===403) disabled.add(kind);
    return response;
  }
  const cats=[...new Set(rows.map(r=>r.category_id))];
  for (const id of cats) {
    if (!/^MLC\d+$/.test(id)) continue;
    tasks.push(async()=>categories.set(id,category((await read('Category','/categories/'+id+'/attributes'))?.data)));
  }
  for (const r of rows) {
    if (r.status==='closed') continue;
    if (!/^MLC\d+$/.test(r.id)) throw Error('Invalid listing ID');
    const id=/^MLCU\d+$/.test(r.user_product_id)?r.user_product_id:r.id;
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(r.id);
  }
  for (const [id,ids] of groups) {
    tasks.push(async()=>{
      const path=(id.startsWith('MLCU')?'/user-product/':'/item/')+id+'/performance';
      const result=await read('Performance',path);
      scores.set(id,performance(result?.data,id,ids));
    });
    for (const item of ids) tasks.push(async()=>{
      const result=await read('Description','/items/'+item+'/description');
      const text=result?.data?.plain_text;
      descriptions.set(item,typeof text==='string'? (text.trim()?'presente':'vacía') :
        result?.status===404?'sin respuesta (404)':'no verificada');
    });
  }
  let next=0, done=0, nextStart=0;
  async function worker() {
    while (next<tasks.length && now()-start<640000) {
      const task=tasks[next++];
      // Bound aggregate request starts across all workers. The shared GET client handles backoff.
      const time=Math.max(now(),nextStart);
      nextStart=time+45;
      if (time>now()) await sleep(time-now());
      await task();
      if (++done%1000===0) log('Audit checks processed: '+done+' / '+tasks.length);
    }
  }
  await Promise.all(Array.from({length:8},worker));
  const evidence={categories:Object.fromEntries(categories),scores:Object.fromEntries(scores),
    descriptions:Object.fromEntries(descriptions),requests,done,total:tasks.length};
  writeFileSync(join(directory,'evidence.json'),JSON.stringify(evidence),{mode:0o600,flag:'wx'});
  log('Quality checks processed: '+done+' / '+tasks.length+'. Optional GET requests: '+requests+'.');
}
