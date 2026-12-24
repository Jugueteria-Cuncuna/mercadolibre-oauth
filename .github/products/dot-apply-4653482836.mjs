import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const read=relayClient();
const ID='MLC4653482836', SKU='08-21004705', EAN='5011979576255', CATEGORY='MLC436999';
// Official Jumbo/Galt 1004705 product photos and manufacturer verified facts; exact EAN.
const photos=[
 [
  "package",
  "https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1004705_L_0.jpg?v=1788595451&width=1800",
  "22c5e014af17a951ca7cfbbff0ae3acc65951fa2ff9ffbffa8b65de526fcffc2"
 ],
 [
  "kit",
  "https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1004705_boxcontent_0.jpg?v=1788595452&width=1800",
  "76c261ec5a6d78bf1e509a01e060aae33c80efd0556de6ea8e72516f50c3b463"
 ],
 [
  "components",
  "https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1004705_content_0.jpg?v=1788595451&width=1800",
  "9854591a6b2f12491a90176f91f79f371ed0f33225084db34a681818751441d7"
 ],
 [
  "assembled",
  "https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1004705_LS_01_amazonpic.jpg?v=1788595451&width=1800",
  "4bd9533c39682fc1e37ebcc14be7adabbab4b333730d6658ec3d6bc69c7d31fd"
 ],
 [
  "activity",
  "https://cdn.shopify.com/s/files/1/0755/1801/7870/files/Glider_Planes_Lifestyle_16-9_Valid-0531-5.jpg?v=1795075429&width=1800",
  "91f6a9ac64d5ebf9fcd9ae962b1d8a6eda13eaadee54c6b15d4c0c4029976670"
 ]
];
const desired=[
 {
  "id": "SCALE",
  "value_id": "-1",
  "value_name": null
 },
 {
  "id": "MOTOR_TYPE",
  "value_id": "-1",
  "value_name": null
 },
 {
  "id": "POWER_SUPPLY_TYPE",
  "value_id": "49605648"
 },
 {
  "id": "WITH_REMOTE_CONTROL",
  "value_id": "242084"
 },
 {
  "id": "WITH_LIGHTS",
  "value_id": "242084"
 },
 {
  "id": "REQUIRES_ASSEMBLY",
  "value_id": "242085"
 },
 {
  "id": "INCLUDES_ASSEMBLY_MANUAL",
  "value_id": "242085"
 },
 {
  "id": "INCLUDES_ACCESSORIES",
  "value_id": "242085"
 },
 {
  "id": "ACCESSORIES_INCLUDED",
  "value_id": "16319852"
 },
 {
  "id": "MIN_RECOMMENDED_AGE",
  "value_name": "5 años"
 }
];
const priorDesc="Crear Aviones Galt\n\nCrear Aviones de Galt es una actividad creativa pensada para crear manualidades y desarrollar un proyecto paso a paso. La propuesta favorece la creatividad, la coordinación mano-ojo y la expresión personal mientras se manipulan materiales y se completa el proyecto de forma progresiva.\n\nCaracterísticas:\n• Tipo de juguete: Arte y manualidades\n• Habilidad desarrollada: Creatividad\n• Medidas: 26,5 x 3,5 x 15,5 cm";
const newDesc="Crear Aviones Galt - Glider Planes\n\nKit creativo para colorear, armar y hacer volar cuatro aviones planeadores de espuma. Decora cada avión con los plumones y adhesivos incluidos, arma sus piezas y coloca el contrapeso delantero para equilibrarlo durante el vuelo. Funciona manualmente, sin motor ni pilas.\n\nContenido:\n- Piezas de espuma impresas para armar 4 aviones.\n- 4 contrapesos delanteros.\n- 8 plumones lavables.\n- Adhesivos y guía de armado.\n\nMedidas del envase: 26,5 x 15,5 x 3,5 cm.\nEdad recomendada: desde 5 años.\nAdvertencia: no apto para menores de 36 meses por piezas pequeñas. Utilizar bajo supervisión de un adulto.";
const idPattern=/^[a-zA-Z0-9_-]{1,100}$/;
const equal=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const sha=x=>createHash('sha256').update(x).digest('hex');
const temp=mkdtempSync(join(tmpdir(),'galt-gallery-'));
let stage='prepare';
try {
 let im;
 try{execFileSync('convert',['-version'],{stdio:'ignore'});im='convert'}catch{try{execFileSync('magick',['-version'],{stdio:'ignore'});im='magick'}catch{stage='install-imagemagick';execFileSync('sudo',['apt-get','update','-qq'],{stdio:'ignore',timeout:90000});execFileSync('sudo',['apt-get','install','-y','-qq','imagemagick'],{stdio:'ignore',timeout:90000});execFileSync('convert',['-version'],{stdio:'ignore'});im='convert'}}
 console.log('IMAGEMAGICK',im);
 // Normalize only the exact vetted JPEG material; no generated/modified product geometry.
 const output=[];
 for(const [name,url,digest] of photos){
  stage='download-'+name;
  const input=join(temp,name+'-input.jpg'), out=join(temp,name+'.jpg');
  execFileSync('curl',['--fail','--silent','--show-error','--location','--max-redirs','3','--proto','=https','--proto-redir','=https','--max-time','30','--max-filesize','4000000','--user-agent','Mozilla/5.0','--output',input,url],{timeout:35000,stdio:'ignore'});
  const data=readFileSync(input);
  if(data.length>4000000||sha(data)!==digest){console.log('SOURCE_CHANGED',name);throw Error('source digest');}
  stage='normalize-'+name;
  execFileSync(im,[input,'-auto-orient','-colorspace','sRGB','-background','white','-alpha','remove','-alpha','off','-fuzz','2%','-trim','+repage','-resize','1500x1500','-gravity','center','-extent','1600x1600','-unsharp','0x0.55+0.40+0.02','-strip','-sampling-factor','4:4:4','-quality','94',out],{timeout:15000,stdio:'ignore'});
  const dims=execFileSync(im==='magick'?'magick':'identify',[...(im==='magick'?['identify']:[]),'-ping','-format','%wx%h %m',out],{encoding:'utf8',timeout:5000});
  const img=readFileSync(out);
  if(dims!=='1600x1600 JPEG'||img.length<10000||img.length>2000000)throw Error('invalid normalized image');
  output.push([name,img]);
  console.log('NORMALIZED',name,dims,img.length,sha(img));
 }
 stage='connection';
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+120000||typeof grant.access_token!=='string')throw Error('connection not ready');
 const ids=[], auth={Authorization:'Bearer '+grant.access_token};
 async function get(path){
  const r=await fetch('https://api.mercadolibre.com'+path,{redirect:'error',headers:auth,signal:AbortSignal.timeout(20000)});
  if(!r.ok){console.log('GET_HTTP',r.status);throw Error('GET rejected');}return r.json();
 }
 const item=()=>get('/items/'+ID+'?include_internal_attributes=true');
 stage='exact-item';
 const before=await item(),attrs=new Map(before.attributes.map(x=>[x.id,x]));
 if(before.id!==ID||String(before.seller_id)!==first.seller||before.site_id!=='MLC'||before.category_id!==CATEGORY||before.status!=='active'||before.condition!=='new'||before.catalog_listing!==false||before.variations?.length||
 (attrs.get('SELLER_SKU')?.value_name||before.seller_custom_field)!==SKU||attrs.get('GTIN')?.value_name!==EAN||attrs.get('BRAND')?.value_name!=='Galt'||attrs.get('MODEL')?.value_name!=='Glider Planes')throw Error('identity mismatch');
 if(before.user_product_id){
  const siblings=await get('/users/'+first.seller+'/items/search?user_product_id='+encodeURIComponent(before.user_product_id)+'&limit=50');
  if(siblings.paging?.total!==1||siblings.results?.length!==1||siblings.results[0]!==ID)throw Error('shared product');
 }
 const prior=before.pictures?.map(x=>x.id)||[];
 if(!equal(prior,['666422-MLC119100817520_112026'])||prior.some(x=>!idPattern.test(x)))throw Error('invalid existing gallery');
 stage='category';
 const category=await get('/categories/'+CATEGORY);
 if(Number(category.settings?.max_pictures_per_item??0)<photos.length)throw Error('category photo limit');
 const protectedFields=x=>({title:x.title,price:x.price,currency_id:x.currency_id,available_quantity:x.available_quantity,status:x.status,category_id:x.category_id,seller_id:x.seller_id,shipping:x.shipping,listing_type_id:x.listing_type_id,condition:x.condition,variations:x.variations,user_product_id:x.user_product_id,attributes:(x.attributes??[]).map(a=>[a.id,a.value_id,a.value_name]).sort((a,b)=>a[0].localeCompare(b[0]))});
 console.log('PRIOR_GALLERY',JSON.stringify(prior));
 // Read category schema and prepare only confirmed, absent attributes and the known incorrect minimum age.
 stage='validate-attributes';
 const schema=await get('/categories/'+CATEGORY+'/attributes'), byId=new Map(schema.map(x=>[x.id,x]));
 const edits=[];
 for(const v of desired){
  const row=byId.get(v.id),old=attrs.get(v.id);
  if(!row||row.tags?.hidden||row.tags?.read_only)throw Error('attribute schema mismatch');
  if(v.value_id==='-1'){
   if(old?.value_id==='-1')continue;
  }else if(v.value_id){
   if(!row.values?.some(a=>a.id===v.value_id))throw Error('schema value mismatch');
   if(old?.value_id===v.value_id)continue;
  }else{
   if(row.value_type!=='number_unit'||!row.allowed_units?.some(a=>a.id==='años'))throw Error('age unit mismatch');
   if(old?.value_name===v.value_name)continue;
  }
  if(v.id==='MIN_RECOMMENDED_AGE'){if(old?.value_name!=='14 años')throw Error('unexpected min age');}
  else if(old?.value_id!=null||old?.value_name!=null)throw Error('concurrent attribute edit');
  edits.push(v);
 }
 const excludeDesired=x=>({...protectedFields(x),attributes:protectedFields(x).attributes.filter(a=>!desired.some(v=>v.id===a[0]))});
 const originalDescription=await get('/items/'+ID+'/description');

 // Upload all four before replacing anything. The only item PUT is the exact new IDs in matching order.
 for(const [name,img] of output){
  stage='upload-'+name;
  const body=new FormData();body.append('file',new Blob([img],{type:'image/jpeg'}),name+'.jpg');
  const r=await fetch('https://api.mercadolibre.com/pictures/items/upload',{method:'POST',headers:auth,body,redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!r.ok){console.log('UPLOAD_HTTP',name,r.status);throw Error('upload rejected');}
  const result=await r.json();
  if(typeof result.id!=='string'||!idPattern.test(result.id)||ids.includes(result.id)||!/^\d+x\d+$/.test(result.max_size)||result.max_size.split('x').some(x=>Number(x)<500))throw Error('invalid upload ID');
  console.log('UPLOADED',name,result.id,JSON.stringify(result.max_size??null));
  ids.push(result.id);
 }
 stage='preflight';
 const current=await item();if(!equal(protectedFields(before),protectedFields(current))||!equal(prior,current.pictures?.map(x=>x.id)))throw Error('concurrent listing change');
 const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('connection changed');
 if(ids.length!==photos.length)throw Error('incomplete gallery');
 if(equal(ids,prior)){console.log('RESULT already matches gallery, no write');process.exitCode=0;}
 else {
  stage='apply';
  const r=await fetch('https://api.mercadolibre.com/items/'+ID,{method:'PUT',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({pictures:ids.map(id=>({id}))}),redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!r.ok){console.log('PUT_HTTP',r.status);throw Error('item update rejected');}
  const result=await r.json();if(result.id!==ID)throw Error('unexpected result');
  stage='verify';
  let after;
  for(let n=0;n<4;n++){after=await item();if(equal(ids,after.pictures?.map(x=>x.id)))break;await new Promise(r=>setTimeout(r,1500));}
  const verified=equal(ids,after.pictures?.map(x=>x.id)),protectedUnchanged=equal(protectedFields(before),protectedFields(after));
  console.log('GALLERY_RESULT',JSON.stringify({verified,protected_unchanged:protectedUnchanged,pictures:after.pictures?.map(x=>({id:x.id,secure_url:x.secure_url,size:x.max_size??x.size}))}));
  if(!verified||!protectedUnchanged)throw Error('gallery readback differs');
  stage='attribute-preflight';
  const pre=await item(), lock=await read('read');
  if(!equal(ids,pre.pictures?.map(x=>x.id))||!equal(protectedFields(before),protectedFields(pre))||lock.version!==first.version||lock.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('attribute preflight changed');
  if(edits.length){
   stage='apply-attributes';
   const r=await fetch('https://api.mercadolibre.com/items/'+ID,{method:'PUT',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({attributes:edits}),redirect:'error',signal:AbortSignal.timeout(30000)});
   if(!r.ok){
    const e=await r.json().catch(()=>null);
    console.log('ATTRIBUTE_HTTP',r.status,JSON.stringify((e?.cause??[]).map(x=>({code:x.code,cause_id:x.cause_id}))));
    throw Error('attributes rejected');
   }
   const result=await r.json();if(result.id!==ID)throw Error('unexpected attribute result');
  }
  stage='verify-attributes';
  const final=await item(), map=new Map(final.attributes.map(x=>[x.id,x]));
  const ver=desired.map(v=>({id:v.id,expected:v.value_id??v.value_name,actual:map.get(v.id)?.value_id??map.get(v.id)?.value_name,ok:v.value_id?map.get(v.id)?.value_id===v.value_id:map.get(v.id)?.value_name===v.value_name}));
  const protectedOk=equal(excludeDesired(before),excludeDesired(final))&&equal(ids,final.pictures?.map(x=>x.id));
  console.log('ATTR_RESULT',JSON.stringify({verified:ver,protected_unchanged:protectedOk}));
  if(ver.some(x=>!x.ok)||!protectedOk)throw Error('attributes readback differs');
  stage='description';
  const d=await get('/items/'+ID+'/description'), lock2=await read('read');
  if(originalDescription.plain_text===priorDesc&&d.plain_text===priorDesc&&lock2.version===first.version&&lock2.envelope===first.envelope&&grant.expires>Date.now()+15000){
   const r=await fetch('https://api.mercadolibre.com/items/'+ID+'/description?api_version=2',{method:'PUT',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({plain_text:newDesc}),redirect:'error',signal:AbortSignal.timeout(20000)});
   if(!r.ok){console.log('DESC_HTTP',r.status);throw Error('description rejected');}
   const verify=await get('/items/'+ID+'/description');
   console.log('DESC_RESULT',verify.plain_text===newDesc);
   if(verify.plain_text!==newDesc)throw Error('description differs');
  }else console.log('DESC_SKIPPED_CONCURRENT_OR_ALREADY_CHANGED');

 }
 try{const p=await get('/item/'+ID+'/performance');console.log('QUALITY',JSON.stringify({score:p.score,level:p.level}));}catch{}
} catch(e) {console.log('STOPPED_STAGE',stage,'code',typeof e?.code==='string'&&/^[A-Z0-9_]{1,32}$/.test(e.code)?e.code:Number.isInteger(e?.status)?e.status:'unknown');console.log('Gallery operation stopped; verify authoritative listing state before retrying.');process.exitCode=1;}
finally{rmSync(temp,{recursive:true,force:true});}
