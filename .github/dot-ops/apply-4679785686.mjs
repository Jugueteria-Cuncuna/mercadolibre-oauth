import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const read=relayClient();
const ID='MLC4679785686', SKU='07-50526', EAN='8007905005262', CATEGORY='MLC174505';
// Quercetti 0526 catalog and exact product distributor photos verified. Manufacturer catalog: ages 4-8 and box dimensions 36x28x5 cm.
const photos=[
 [
  "primary",
  "https://paixnidokouto.gr/image/catalog/migrationpics/quercetti%200526%201.jpg",
  "70f47c309c3f66cea98b7546c672d615230956e479201615d4191bb49f6ac205"
 ],
 [
  "reverse",
  "https://paixnidokouto.gr/image/catalog/migrationpics/quercetti%200526%203.jpg",
  "36be8f82a821a479cc391b47492117d1c6b606ce7e491f59da8d847546b6307c"
 ],
 [
  "usage",
  "https://paixnidokouto.gr/image/catalog/migrationpics/quercetti%200526%204.jpg",
  "d4e05731f39cbba7cb9cbcc68cd1fca43210ae1406a19143b98d94a49c35d844"
 ],
 [
  "package",
  "https://paixnidokouto.gr/image/catalog/migrationpics/quercetti%200526%202.jpg",
  "5c6a5fe85c899faf62593d822dfa95f1a8888f0d60ba5232a1a9eb3f074ee8a8"
 ]
];
const desired=[
 {
  "id": "MODEL",
  "value_name": "Filò Tablet Basic 0526"
 },
 {
  "id": "MIN_RECOMMENDED_AGE",
  "value_name": "4 años"
 },
 {
  "id": "RECOMMENDED_AGE_GROUP",
  "value_id": "28417227"
 },
 {
  "id": "WIDTH",
  "value_name": null,
  "value_id": null
 },
 {
  "id": "HEIGHT",
  "value_name": null,
  "value_id": null
 }
];
const priorDesc="Tablet para dibujar con cordeles de doble lado, por un lado para dibujar con cordeles y por otro lado para dibujar con plumón. Contiene 1 pizarra de doble cara con marco, 12 cordones de colores, 4 bolígrafos especiales para cordones, 12 ejemplos y 1 plumón.";
const newDesc="Enlazar Cordeles Filò Tablet Basic Quercetti 0526\n\nPizarra creativa de doble cara para dibujar, enlazar y crear diseños una y otra vez. En la cara negra adherente se forman figuras con cordones de colores utilizando los bolígrafos especiales. En la cara blanca cuadriculada se dibuja con el plumón borrable. Favorece la creatividad, la coordinación ojo-mano y la motricidad fina.\n\nContenido:\n- 1 pizarra de doble cara con marco.\n- 12 cordones de colores.\n- 4 bolígrafos especiales para cordones.\n- 12 ejemplos de diseño.\n- 1 plumón borrable.\n\nEdad recomendada por el fabricante: 4 a 8 años.\nMedidas de la caja: 36 x 28 x 5 cm.\nNo requiere pilas.\nAdvertencia: no apto para menores de 3 años por piezas pequeñas.";
const idPattern=/^[a-zA-Z0-9_-]{1,100}$/;
const equal=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const sha=x=>createHash('sha256').update(x).digest('hex');
const temp=mkdtempSync(join(tmpdir(),'quercetti-gallery-'));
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
  const fetchImage=u=>execFileSync('curl',['--fail','--silent','--show-error','--location','--max-redirs','3','--proto','=https','--proto-redir','=https','--max-time','20','--max-filesize','4000000','--user-agent','Mozilla/5.0','--output',input,u],{timeout:25000,stdio:'ignore'});
  try{fetchImage(url);if(sha(readFileSync(input))!==digest)throw Error('digest mismatch');}catch{const alternate=url.replace('/image/catalog/','/image/cache//catalog/').replace(/\.jpg$/,'-900x900.jpg');fetchImage(alternate);}
  const data=readFileSync(input);
  if(data.length>4000000||sha(data)!==digest){console.log('SOURCE_CHANGED',name);throw Error('source digest');}
  stage='normalize-'+name;
  execFileSync(im,[input,'-auto-orient','-colorspace','sRGB','-background','white','-alpha','remove','-alpha','off','-fuzz','2%','-trim','+repage','-resize','1120x1120','-gravity','center','-extent','1200x1200','-unsharp','0x0.55+0.40+0.02','-strip','-sampling-factor','4:4:4','-quality','94',out],{timeout:15000,stdio:'ignore'});
  const dims=execFileSync(im==='magick'?'magick':'identify',[...(im==='magick'?['identify']:[]),'-ping','-format','%wx%h %m',out],{encoding:'utf8',timeout:5000});
  const img=readFileSync(out);
  if(dims!=='1200x1200 JPEG'||img.length<10000||img.length>2000000)throw Error('invalid normalized image');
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
 (attrs.get('SELLER_SKU')?.value_name||before.seller_custom_field)!==SKU||attrs.get('GTIN')?.value_name!==EAN||attrs.get('BRAND')?.value_name!=='Quercetti')throw Error('identity mismatch');
 if(before.user_product_id){
  const siblings=await get('/users/'+first.seller+'/items/search?user_product_id='+encodeURIComponent(before.user_product_id)+'&limit=50');
  if(siblings.paging?.total!==1||siblings.results?.length!==1||siblings.results[0]!==ID)throw Error('shared product');
 }
 const prior=before.pictures?.map(x=>x.id)||[];
 if(!equal(prior,['856963-MLC121309808497_112026'])||prior.some(x=>!idPattern.test(x)))throw Error('invalid existing gallery');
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
  if(v.id==='WIDTH'||v.id==='HEIGHT'){
   if(row.tags?.required||row.tags?.catalog_required||row.value_type!=='number_unit')throw Error('dimension clearing not allowed');
   if(old?.value_id==null&&old?.value_name==null)continue;
   const expected=v.id==='WIDTH'?'5 cm':'29 cm';
   const sourcePackage=attrs.get(v.id==='WIDTH'?'SELLER_PACKAGE_WIDTH':'SELLER_PACKAGE_HEIGHT')?.value_name;
   if(old?.value_name!==expected||sourcePackage!==expected)throw Error('unexpected package-derived value');
  }else if(v.id==='MODEL'){
   if(row.value_type!=='string')throw Error('model schema mismatch');
   if(old?.value_name===v.value_name)continue;
   if(old?.value_name!=null||old?.value_id!=null)throw Error('model already present');
  }else if(v.id==='MIN_RECOMMENDED_AGE'){
   if(row.value_type!=='number_unit'||!row.allowed_units?.some(a=>a.id==='años'))throw Error('age unit mismatch');
   if(old?.value_name===v.value_name)continue;
   if(old?.value_name!=='12 años')throw Error('unexpected min age');
  }else if(v.id==='RECOMMENDED_AGE_GROUP'){
   if(!row.values?.some(a=>a.id===v.value_id&&a.name==='5-7 años'))throw Error('age group schema mismatch');
   if(old?.value_id===v.value_id)continue;
   if(old?.value_id!=='28417226')throw Error('unexpected age group');
  }else throw Error('unexpected attribute');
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
  const ver=desired.map(v=>({id:v.id,expected:v.value_id??v.value_name,actual:map.get(v.id)?.value_id??map.get(v.id)?.value_name,ok:v.id==='WIDTH'||v.id==='HEIGHT'?map.get(v.id)?.value_id==null&&map.get(v.id)?.value_name==null:v.value_id?map.get(v.id)?.value_id===v.value_id:map.get(v.id)?.value_name===v.value_name}));
  const protectedOk=equal(excludeDesired(before),excludeDesired(final))&&equal(ids,final.pictures?.map(x=>x.id));
  console.log('ATTR_RESULT',JSON.stringify({verified:ver,protected_unchanged:protectedOk}));
  if(ver.some(x=>!x.ok)||!protectedOk)throw Error('attributes readback differs');
  // Existing max age is present in seller's item but absent from current category schema.
  // Ask API to correct only the pre-existing, confirmed 12-year value; no fabricated schema attributes.
  stage='correct-existing-max-age';
  if(map.get('MAX_RECOMMENDED_AGE')?.value_name==='12 años'){
   const lockMax=await read('read');
   if(lockMax.version!==first.version||lockMax.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('connection changed');
   const r=await fetch('https://api.mercadolibre.com/items/'+ID,{method:'PUT',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({attributes:[{id:'MAX_RECOMMENDED_AGE',value_name:'8 años'}]}),redirect:'error',signal:AbortSignal.timeout(20000)});
   const m=await item();
   const actual=m.attributes?.find(x=>x.id==='MAX_RECOMMENDED_AGE')?.value_name;
   const noMax=x=>({...protectedFields(x),attributes:protectedFields(x).attributes.filter(a=>a[0]!=='MAX_RECOMMENDED_AGE')});
   if(!equal(noMax(final),noMax(m))||!equal(ids,m.pictures?.map(x=>x.id)))throw Error('max correction changed other fields');
   console.log('MAX_AGE_RESULT',JSON.stringify({http:r.status,actual,verified:actual==='8 años'}));
  }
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
 try{await new Promise(r=>setTimeout(r,12000));const v=await item();const p=await get('/item/'+ID+'/performance');console.log('DELAYED_READBACK',JSON.stringify({pictures:v.pictures?.map(x=>x.id),score:p.score,level:p.level,age:v.attributes?.filter(x=>['MIN_RECOMMENDED_AGE','MAX_RECOMMENDED_AGE','RECOMMENDED_AGE_GROUP','MODEL','WIDTH','HEIGHT'].includes(x.id)).map(x=>({id:x.id,val:x.value_name??x.value_id}))}));}catch{}
} catch(e) {console.log('STOPPED_STAGE',stage,'code',typeof e?.code==='string'&&/^[A-Z0-9_]{1,32}$/.test(e.code)?e.code:Number.isInteger(e?.status)?e.status:'unknown');console.log('Gallery operation stopped; verify authoritative listing state before retrying.');process.exitCode=1;}
finally{rmSync(temp,{recursive:true,force:true});}
