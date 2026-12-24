import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const ID='MLC2400588099',CATEGORY='MLC1161',SKU='08-20400310',UP='MLCU5771167869';
const sources=[["view1","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1150400310_L_0.jpg?v=1793347438","b8ea05fd0d2730d66c9c71d6f44e756b8a6a844bc9c498a9f5c7d0b249b20d16"],["view5","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1150400310_content_0.jpg?v=1793347438","67e81cbf26ab4e39c3591381e735fc6158b9b4e3ce910ec673ffea82dce9be55"],["view6","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1150400310_boxcontent_0.jpg?v=1793347438","9a291fa227b6c46b7895e09cfed163256317b64ab1928a896e8eae515711ab1e"],["view2","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1150400310_R_13.jpg?v=1793347438","c9ff398e5df822e3a244938980ddc35821709def9cb3947b9731e3184f2b6ee0"],["view3","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1150400310_F_14.jpg?v=1793347438","f081062f549cec5db5cc5ab96f568f47823bcefb47b28a4c2e5a2454aed376ee"],["view4","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1150400310_B_15.jpg?v=1793347438","3a1fa4948d73bc3f94fb7f67accaa6691ca6d9297dab2a8c3aa3d4be9d48aa11"],["view7","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1150400310_LS_01_amazonpic.jpg?v=1793347437","396fb4518adbc0ff8ec94649e95a39d69de7d6556a90e0c15f18155bd3ff2ef6"],["view8","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1150400310_LS_02_amazonpic.jpg?v=1793347437","58d3384397959a1286532bb0eade111944e166fdb65b82b1aa436bfd3d7eb31b"]],desired=[{"id":"ALPHANUMERIC_MODEL","value_name":"1150400310"},{"id":"ESTIMATED_PLAYING_TIME","value_name":"60 min"},{"id":"GAME_COMPONENTS","value_name":"Tarjetas, sobre de respuesta, bolsa de evidencia, lápiz UV, tubos de ensayo, gafas, herramientas y materiales de experimentación"},{"id":"WITH_LIGHT","value_id":"242085","value_name":"Sí"},{"id":"POWER_SUPPLY_TYPE","value_id":"53615778","value_name":"Operación manual/Pila"},{"id":"CELL_BATTERY_TYPE","value_name":"Botón"},{"id":"INCLUDES_CELL_BATTERIES","value_id":"242085","value_name":"Sí"}],originalIds=['832936-MLC120893301083_112026'],newDesc="Investiga el Fuego Galt – Unlock Science: Fire Fire! (modelo 1150400310).\n\nUn juego de investigación científica y misterio en el que los niños asumen el papel de detectives. Un incendio amenaza la selva: hay diez sospechosos y deberán reunir pistas, analizar evidencias y resolver desafíos para descubrir al responsable. Fomenta la observación, el pensamiento lógico y el aprendizaje STEM mediante actividades prácticas.\n\nIncluye tarjetas de sospechosos, sobre de respuesta, bolsa de evidencias, bloque de residuos, carta secreta, lápiz UV con luz, dos tubos de ensayo y soporte, cifrados y códigos, gafas de protección, cucharilla, cincel, pincel, adhesivos y materiales de experimentación.\n\nEdad recomendada: desde 8 años. Duración orientativa: 60 minutos. Para uno o más participantes. Medidas de la caja: 24 x 24 x 7 cm. Materiales principales: cartón y plástico.\n\nAdvertencias: no apto para menores de 8 años. Usar bajo la supervisión de un adulto. Contiene sustancias químicas que pueden ser perjudiciales; leer y conservar las instrucciones, evitar el contacto con la piel, boca y ojos y mantener el kit fuera del alcance de niños pequeños y animales. El lápiz contiene una pila de botón; mantener pilas nuevas y usadas fuera del alcance de los niños y desecharlas de forma segura.";
const old={"ALPHANUMERIC_MODEL":"08-20400310","ESTIMATED_PLAYING_TIME":"8+","GAME_COMPONENTS":"Kit de juego con materiales y tarjetas/hojas de evidencia","WITH_LIGHT":"No","POWER_SUPPLY_TYPE":"Sin baterías","CELL_BATTERY_TYPE":null,"INCLUDES_CELL_BATTERIES":"No"};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),read=relayClient(),sha=x=>createHash('sha256').update(x).digest('hex');
let stage='connection',temp;
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+120000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 const auth={Authorization:'Bearer '+grant.access_token},attrMap=x=>new Map((x.attributes??[]).map(a=>[a.id,a])),idsOf=x=>x.pictures?.map(p=>p.id)||[];
 async function req(path,method='GET',body){if(method!=='GET'&&!(method==='PUT'&&(path==='/items/'+ID||path==='/items/'+ID+'/description?api_version=2')||method==='POST'&&path==='/pictures/items/upload'))throw Error('write scope');const json=body&&!(body instanceof FormData);const r=await fetch('https://api.mercadolibre.com'+path,{method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{...auth,...(json?{'Content-Type':'application/json'}:{})},...(body?{body:json?JSON.stringify(body):body}:{})});const data=await r.json().catch(()=>null);if(!r.ok)console.log('HTTP',stage,r.status,JSON.stringify({error:data?.error,causes:data?.cause?.map(x=>({code:x.code,message:x.message}))}));return {http:r.status,ok:r.ok,data};}
 const get=async path=>{const r=await req(path);if(!r.ok)throw Error('get rejected');return r.data;};
 const item=()=>get('/items/'+ID+'?include_internal_attributes=true');
 const protectedOf=(x,excluded=[])=>({price:x.price,available_quantity:x.available_quantity,status:x.status,shipping:x.shipping,listing_type_id:x.listing_type_id,condition:x.condition,site_id:x.site_id,category_id:x.category_id,seller_id:x.seller_id,catalog_listing:x.catalog_listing,catalog_product_id:x.catalog_product_id,user_product_id:x.user_product_id,variations:x.variations,attrs:(x.attributes??[]).filter(a=>!excluded.includes(a.id)).map(a=>[a.id,a.value_id,a.value_name]).sort((a,b)=>a[0].localeCompare(b[0]))});
 const stable=async()=>{const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('connection changed');};
 const exact=x=>x.id===ID&&String(x.seller_id)===first.seller&&x.site_id==='MLC'&&x.category_id===CATEGORY&&x.status==='active'&&x.condition==='new'&&x.catalog_listing===false&&x.catalog_product_id===null&&x.user_product_id===UP&&!x.variations?.length&&attrMap(x).get('SELLER_SKU')?.value_name===SKU&&attrMap(x).get('GTIN')?.value_name==='5063439000220'&&String(attrMap(x).get('BRAND')?.value_name).toLowerCase()==='galt';
 stage='exact';let before=await item();
 if(!exact(before)||!same(idsOf(before),originalIds))throw Error('identity mismatch');
 const sib=await get('/users/'+first.seller+'/items/search?user_product_id='+UP+'&limit=50');if(sib.paging?.total!==1||!same(sib.results,[ID]))throw Error('shared scope');
 const schema=await get('/categories/'+CATEGORY+'/attributes'),byId=new Map(schema.map(a=>[a.id,a]));
 for(const v of desired){const s=byId.get(v.id);if((v.id!=='INCLUDES_CELL_BATTERIES'&&(!s||s.tags?.hidden||s.tags?.read_only))||(attrMap(before).get(v.id)?.value_name??null)!==old[v.id])throw Error('attribute changed');if(['MIN_RECOMMENDED_AGE','LENGTH','WIDTH'].includes(v.id)&&!s?.allowed_units?.some(u=>u.id===v.value_name.split(' ').at(-1)))throw Error('unit invalid');}
 const priorDesc=await get('/items/'+ID+'/description');if(!priorDesc.plain_text?.startsWith('Investiga el Fuego Galt'))throw Error('description changed');
 stage='normalize-photos';temp=mkdtempSync(join(tmpdir(),'galt-unlock-fire-'));
 let im;
 try{execFileSync('convert',['-version'],{stdio:'ignore'});im='convert'}catch{try{execFileSync('magick',['-version'],{stdio:'ignore'});im='magick'}catch{stage='install-imagemagick';execFileSync('sudo',['apt-get','update','-qq'],{stdio:'ignore',timeout:90000});execFileSync('sudo',['apt-get','install','-y','-qq','imagemagick'],{stdio:'ignore',timeout:90000});execFileSync('convert',['-version'],{stdio:'ignore'});im='convert'}}
 const output=[];
 for(const [name,url,digest] of sources){
  stage='download-'+name;const input=join(temp,name+'-source.jpg');
  execFileSync('curl',['--fail','--silent','--show-error','--location','--max-redirs','3','--proto','=https','--proto-redir','=https','--max-time','25','--max-filesize','4000000','--user-agent','Mozilla/5.0','--output',input,url],{timeout:30000,stdio:'ignore'});
  const data=readFileSync(input);if(sha(data)!==digest)throw Error('source changed');
  const variants=[[name,[]]];
  for(const [v,crop] of variants){
   stage='normalize-'+v;const out=join(temp,v+'.jpg');
   execFileSync(im,[input,'-auto-orient','-colorspace','sRGB',...crop,'-background','white','-alpha','remove','-alpha','off',...(crop.length?[]:['-fuzz','2%','-trim','+repage']),'-resize','1490x1490','-gravity','center','-extent','1600x1600','-unsharp','0x0.55+0.40+0.02','-strip','-sampling-factor','4:4:4','-quality','94',out],{timeout:15000,stdio:'ignore'});
   const d=execFileSync(im==='magick'?'magick':'identify',[...(im==='magick'?['identify']:[]),'-ping','-format','%wx%h %m',out],{encoding:'utf8',timeout:5000});
   const img=readFileSync(out);if(d!=='1600x1600 JPEG'||img.length>2000000||img.length<10000)throw Error('invalid photo');output.push([v,img]);
  }
 }
 stage='upload-photos';await stable();const newIds=[];
 for(const [name,img] of output){
  const body=new FormData();body.append('file',new Blob([img],{type:'image/jpeg'}),name+'.jpg');const rr=await req('/pictures/items/upload','POST',body);
  if(!rr.ok||typeof rr.data?.id!=='string'||newIds.includes(rr.data.id)||!/^\d+x\d+$/.test(rr.data.max_size)||rr.data.max_size.split('x').some(x=>Number(x)<500))throw Error('photo invalid');
  newIds.push(rr.data.id);console.log('UPLOADED',name,rr.data.id,rr.data.max_size);
 }

 stage='fresh-baseline';
 const fresh=await item();if(!exact(fresh)||!same(idsOf(fresh),originalIds)||!same(protectedOf(before),protectedOf(fresh)))throw Error('concurrent changes');before=fresh;await stable();
 const excluded=desired.map(v=>v.id),baseEdits=desired.filter(v=>!['CELL_BATTERY_TYPE','INCLUDES_CELL_BATTERIES'].includes(v.id));
 const verified=x=>desired.map(v=>({id:v.id,value:attrMap(x).get(v.id)?.value_name,ok:v.value_id?attrMap(x).get(v.id)?.value_id===v.value_id:attrMap(x).get(v.id)?.value_name===v.value_name}));
 stage='verified-core';
 const r=await req('/items/'+ID,'PUT',{attributes:baseEdits});if(!r.ok||r.data?.id!==ID)throw Error('core rejected');let current=await item();console.log('CORE_RESULT',JSON.stringify({attrs:verified(current).filter(a=>baseEdits.some(b=>b.id===a.id)),protected_unchanged:same(protectedOf(before,excluded),protectedOf(current,excluded))}));
 if(!exact(current)||!same(protectedOf(before,excluded),protectedOf(current,excluded)))throw Error('protected fields changed');
 // Input fields with distinct validations are attempted separately so a rejection cannot discard the verified corrections.
 for(const v of desired.filter(v=>['CELL_BATTERY_TYPE','INCLUDES_CELL_BATTERIES'].includes(v.id))){
  stage='attribute-'+v.id;const c=await item();if(!exact(c)||!same(protectedOf(before,excluded),protectedOf(c,excluded)))throw Error('concurrent change');await stable();const res=await req('/items/'+ID,'PUT',{attributes:[v]});const x=await item();console.log('OPTIONAL_RESULT',JSON.stringify({id:v.id,http:res.http,value:attrMap(x).get(v.id)?.value_name,protected_unchanged:same(protectedOf(before,excluded),protectedOf(x,excluded))}));if(!exact(x)||!same(protectedOf(before,excluded),protectedOf(x,excluded)))throw Error('protected fields changed');
 }
 stage='gallery';
 // Preserve the verified angled, unassembled, box and lifestyle photos, replace only the inferior front view.
 const gallery=[...newIds];
 if(newIds.length!==8)throw Error('upload count');
 current=await item();if(!exact(current)||!same(protectedOf(before,excluded),protectedOf(current,excluded))||!same(idsOf(current),originalIds))throw Error('gallery state changed');await stable();
 const g=await req('/items/'+ID,'PUT',{pictures:gallery.map(id=>({id}))});if(!g.ok||g.data?.id!==ID)throw Error('gallery rejected');
 const v=await item();console.log('GALLERY_RESULT',JSON.stringify({verified:same(idsOf(v),gallery),pictures:idsOf(v),protected_unchanged:same(protectedOf(before,excluded),protectedOf(v,excluded))}));if(!exact(v)||!same(protectedOf(before,excluded),protectedOf(v,excluded)))throw Error('protected fields changed');
 stage='description';const d=await get('/items/'+ID+'/description');if(d.plain_text===priorDesc.plain_text){await stable();const r=await req('/items/'+ID+'/description?api_version=2','PUT',{plain_text:newDesc});console.log('DESC_RESULT',r.ok&&(await get('/items/'+ID+'/description')).plain_text===newDesc);}
 stage='final';await new Promise(r=>setTimeout(r,12000));const fin=await item(),perf=await get('/item/'+ID+'/performance'),fd=await get('/items/'+ID+'/description');
 const result={id:ID,title:fin.title,attributes:verified(fin),pictures:fin.pictures.map(p=>({id:p.id,max_size:p.max_size})),gallery_order:same(idsOf(fin),gallery),protected_unchanged:same(protectedOf(before,excluded),protectedOf(fin,excluded)),description_verified:fd.plain_text===newDesc,score:perf.score,calculated_at:perf.calculated_at,objectives:perf.buckets?.flatMap(b=>b.variables?.map(v=>({key:v.key,status:v.status,score:v.score})))};console.log('FINAL_READBACK',JSON.stringify(result));if(!result.protected_unchanged||!result.gallery_order||!result.description_verified||result.attributes.some(v=>!v.ok))process.exitCode=1;
}catch(e){console.log('STOPPED_STAGE',stage,'No further changes attempted.');process.exitCode=1;}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
