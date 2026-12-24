import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const ID='MLC2250548349',CAT='MLC43199025',CATEGORY='MLC418729',SKU='18-244024',EAN='6971608440243';
const desired=[{"id":"MIN_RECOMMENDED_AGE","value_name":"2 años"},{"id":"MODEL","value_name":"44024"},{"id":"RECOMMENDED_AGE_GROUP","value_id":"28417226"},{"id":"LENGTH","value_name":"12.8 cm"},{"id":"WIDTH","value_name":"12.8 cm"},{"id":"HEIGHT","value_name":"4 cm"},{"id":"COLOR","value_name":"Multicolor"},{"id":"GTIN","value_name":"6971608440243"}];
const sources=[["view4","https://cdn.shopify.com/s/files/1/0402/1413/4952/files/14_bb44095d-b085-46e1-a67d-8a472690e01f.webp?v=1761579170","b263202061b43809c9bdf020d8aa0dea06d986d1c07d5225da31c238dc2e3f87"],["view3","https://cdn.shopify.com/s/files/1/0402/1413/4952/files/13_b5cab6d5-f30f-4ece-a3f2-55fcc14090e8.webp?v=1761579170","aed4ae88bdd941d08b2b55e2bf1df82e066562d1076d5b7e8b334229c77eabf7"],["view5","https://cdn.shopify.com/s/files/1/0402/1413/4952/files/15_58fb3560-edf4-4019-acd4-1ab53219b1c9.webp?v=1761579170","772dbc86a68cdaeaa389498ced4b00ad24595ab4448c3223ec14eeb77eb96918"],["view6","https://cdn.shopify.com/s/files/1/0402/1413/4952/files/16_27790e15-eb92-46ed-bb1d-a408f98fcbd7.webp?v=1761579170","8bb7a89e738c96292e60aae1d61566ef193f27f56498cc3b64917bdfe4d941d2"],["view1","https://cdn.shopify.com/s/files/1/0402/1413/4952/files/17_78d67647-c433-4ea8-b971-d234ec236579.webp?v=1761579170","34805b42d447ebc98a9ba164c0df2444ad7b286a414856ca298baa94af151f48"],["view2","https://cdn.shopify.com/s/files/1/0402/1413/4952/files/18_225f48be-89c0-408f-8e32-4e2172ef51fb.webp?v=1761579170","bc6ec9b4b3f02433f2b88dc603e984d78138f0bc67ffabc63b78d0d5cbc8f1ec"]];
const newDesc="Puzzle de cubos de madera 6 caras Animales PolarB 44024.\n\nCon los 9 cubos de madera se pueden formar seis imágenes de animales diferentes al girarlos y combinarlos sobre la bandeja. Favorece la observación, el reconocimiento de animales, la memoria, la concentración, la resolución de problemas y la coordinación mano-ojo. La base de madera permite mantener las piezas ordenadas.\n\nIncluye 9 cubos y una bandeja de madera. Medidas del conjunto: 12,8 x 12,8 x 4 cm. Edad recomendada: desde 24 meses. No requiere pilas.";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=relayClient();
let stage='connection',temp;
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+120000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 const auth={Authorization:'Bearer '+grant.access_token};
 const allowed=new Set();
 const idsOf=x=>x.pictures?.map(p=>p.id)||[];
 const attrMap=x=>new Map((x.attributes??[]).map(a=>[a.id,a]));
 async function req(path,method='GET',body){
  if(method!=='GET'&&!(method==='PUT'&&[...allowed].some(id=>path==='/items/'+id||path==='/items/'+id+'/description?api_version=2')||method==='POST'&&(path==='/pictures/items/upload'||[...allowed].some(id=>path==='/items/'+id+'/description'))))throw Error('write scope');
  const json=body&&!(body instanceof FormData);
  const r=await fetch('https://api.mercadolibre.com'+path,{method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{...auth,...(json?{'Content-Type':'application/json'}:{})},...(body?{body:json?JSON.stringify(body):body}:{})});
  const data=await r.json().catch(()=>null);
  if(!r.ok)console.log('HTTP',stage,r.status,JSON.stringify({error:typeof data?.error==='string'?data.error.slice(0,80):null,causes:(Array.isArray(data?.cause)?data.cause:[]).map(x=>({code:x.code,cause_id:x.cause_id,message:typeof x.message==='string'?x.message.slice(0,180):undefined}))}));
  return {http:r.status,ok:r.ok,data};
 }
 const get=async path=>{const r=await req(path);if(!r.ok)throw Error('get rejected');return r.data;};
 const item=id=>get('/items/'+id+'?include_internal_attributes=true');
 const protectedOf=(x,excluded=[])=>({price:x.price,available_quantity:x.available_quantity,status:x.status,shipping:x.shipping,listing_type_id:x.listing_type_id,condition:x.condition,site_id:x.site_id,category_id:x.category_id,seller_id:x.seller_id,catalog_listing:x.catalog_listing,catalog_product_id:x.catalog_product_id,user_product_id:x.user_product_id,variations:x.variations,attrs:(x.attributes??[]).filter(a=>!excluded.includes(a.id)).map(a=>[a.id,a.value_id,a.value_name]).sort((a,b)=>a[0].localeCompare(b[0]))});
 const stable=async()=>{const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('connection changed');};

 stage='exact-two-listings';
 const root=await item(ID);
 if(root.id!==ID||root.catalog_listing!==true||root.catalog_product_id!==CAT||root.user_product_id!=='MLCU5221058178')throw Error('target changed');
 const lookup=()=>get('/users/'+first.seller+'/items/search?user_product_id=MLCU5221058178&limit=50');
 const sibling=await lookup();const list=sibling.results;
 if(sibling.paging?.total!==2||!Array.isArray(list)||list.length!==2||!list.includes(ID)||new Set(list).size!==2||list.some(id=>!/^MLC\d+$/.test(id)))throw Error('unexpected shared scope');
 if(!list.includes('MLC2250548347'))throw Error('expected linked ID missing');const ids=['MLC2250548347',ID];
 const initial=new Map(),initialDesc=new Map();
 for(const id of ids){
  const x=await item(id),a=attrMap(x);
  if(x.id!==id||String(x.seller_id)!==first.seller||x.site_id!=='MLC'||x.category_id!==CATEGORY||x.user_product_id!=='MLCU5221058178'||x.condition!=='new'||!['active','paused'].includes(x.status)||x.variations?.length||(x.catalog_product_id&&x.catalog_product_id!==CAT)||(a.get('SELLER_SKU')?.value_name||x.seller_custom_field)!==SKU||(a.get('GTIN')?.value_name&&a.get('GTIN')?.value_name!==EAN)||!['vigapolarb','polarb','viga'].includes(String(a.get('BRAND')?.value_name).toLowerCase().replace(/\s/g,'')))throw Error('linked listing identity mismatch');
  initial.set(id,x);
  const d=await req('/items/'+id+'/description');if(d.http!==404&&!d.ok)throw Error('description read failed');initialDesc.set(id,d);
  console.log('VERIFIED_LINKED',JSON.stringify({id,status:x.status,catalog:x.catalog_listing,pictures:idsOf(x),description_present:d.ok}));
 }
 const cat=await get('/products/'+CAT);
 if(cat.id!==CAT||cat.status!=='active')throw Error('catalog unavailable');
 const catAttrs=new Map((cat.attributes??[]).map(a=>[a.id,a]));const catBrand=catAttrs.get('BRAND')?.value_name??catAttrs.get('BRAND')?.values?.[0]?.name;const catGtin=catAttrs.get('GTIN')?.value_name??catAttrs.get('GTIN')?.values?.[0]?.name;if((catBrand&&!['vigapolarb','polarb','viga'].includes(String(catBrand).toLowerCase().replace(/\s/g,'')))||(catGtin&&String(catGtin)!==EAN))throw Error('catalog identity contradiction');
 for(const id of ids)allowed.add(id);
 stage='attribute-schema';
 const schema=await get('/categories/'+CATEGORY+'/attributes'),byId=new Map(schema.map(a=>[a.id,a]));
 for(const v of desired){const row=byId.get(v.id);if(!row||row.tags?.read_only||row.tags?.hidden)throw Error('attribute not editable');if(v.value_id&&!row.values?.some(a=>a.id===v.value_id))throw Error('unknown option');if(v.id==='MODEL'&&row.value_type!=='string')throw Error('schema mismatch');if(v.id==='MIN_RECOMMENDED_AGE'&&!row.allowed_units?.some(a=>a.id==='años'))throw Error('unit mismatch');if(['LENGTH','WIDTH','HEIGHT'].includes(v.id)&&(row.value_type!=='number_unit'||!row.allowed_units?.some(a=>a.id==='cm')))throw Error('unit mismatch');}
 const excluded=desired.map(a=>a.id);const verifyAttrs=x=>desired.map(v=>({id:v.id,actual:attrMap(x).get(v.id)?.value_name,ok:v.value_id?attrMap(x).get(v.id)?.value_id===v.value_id:attrMap(x).get(v.id)?.value_name===v.value_name}));
 const protectedOK=(id,x)=>same(protectedOf(initial.get(id),excluded),protectedOf(x,excluded));
 const freshScope=async()=>{const s=await lookup();if(s.paging?.total!==2||!same([...s.results].sort(),[...ids].sort()))throw Error('scope changed');await stable();};
 stage='normalize-photos';temp=mkdtempSync(join(tmpdir(),'polarb44024-'));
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
   execFileSync(im,[input,'-auto-orient','-colorspace','sRGB',...crop,'-background','white','-alpha','remove','-alpha','off',...(crop.length?[]:['-fuzz','2%','-trim','+repage']),'-resize','1120x1120','-gravity','center','-extent','1200x1200','-unsharp','0x0.55+0.40+0.02','-strip','-sampling-factor','4:4:4','-quality','94',out],{timeout:15000,stdio:'ignore'});
   const d=execFileSync(im==='magick'?'magick':'identify',[...(im==='magick'?['identify']:[]),'-ping','-format','%wx%h %m',out],{encoding:'utf8',timeout:5000});
   const img=readFileSync(out);if(d!=='1200x1200 JPEG'||img.length>2000000||img.length<10000)throw Error('invalid photo');output.push([v,img]);
  }
 }
 stage='preflight-both';await freshScope();
 for(const id of ids){const x=await item(id);if(!same(protectedOf(x),protectedOf(initial.get(id)))||!same(idsOf(x),idsOf(initial.get(id))))throw Error('concurrent listing change');}
 stage='upload-photos';await stable();const newIds=[];
 for(const [name,img] of output){
  const body=new FormData();body.append('file',new Blob([img],{type:'image/jpeg'}),name+'.jpg');const rr=await req('/pictures/items/upload','POST',body);
  if(!rr.ok||typeof rr.data?.id!=='string'||newIds.includes(rr.data.id)||!/^\d+x\d+$/.test(rr.data.max_size)||rr.data.max_size.split('x').some(x=>Number(x)<500))throw Error('photo invalid');
  newIds.push(rr.data.id);console.log('UPLOADED',name,rr.data.id,rr.data.max_size);
 }

 const allOK=[];
 for(const id of ids){
  stage='attributes-'+id;
  const x=await item(id);if(!protectedOK(id,x))throw Error('protected fields changed');
  const checks=verifyAttrs(x),edits=desired.filter((v,i)=>!checks[i].ok),core=edits.filter(v=>!['GTIN','COLOR'].includes(v.id));
  if(core.length){await stable();const rr=await req('/items/'+id,'PUT',{attributes:core});if(!rr.ok||rr.data?.id!==id)console.log('ATTR_REJECTED',id,rr.http);}
  for(const e of edits.filter(v=>['GTIN','COLOR'].includes(v.id))){const q=await item(id);if(!protectedOK(id,q))throw Error('protected fields changed');if(attrMap(q).get(e.id)?.value_name===e.value_name)continue;await stable();const rr=await req('/items/'+id,'PUT',{attributes:[e]});const v=await item(id);console.log('OPTIONAL_RESULT',JSON.stringify({id,attr:e.id,http:rr.http,value:attrMap(v).get(e.id)?.value_name}));if(!protectedOK(id,v))throw Error('protected fields changed');}
  const v=await item(id),check=verifyAttrs(v);console.log('ATTRIBUTE_RESULT',JSON.stringify({id,verified:check,protected_unchanged:protectedOK(id,v)}));
  if(!protectedOK(id,v))throw Error('protected fields changed');
  allOK.push(id);
 }
 // Update the shared gallery only when each listing's identity and commercial fields remain unchanged.
 stage='gallery';if(newIds.length!==6)throw Error('image count');await freshScope();
 for(const id of ids){
  const x=await item(id);if(!protectedOK(id,x))throw Error('protected data changed');
  if(!same(idsOf(x),newIds)){
   if(!same(idsOf(x),idsOf(initial.get(id))))throw Error('unrecognized gallery change');
   await stable();const rr=await req('/items/'+id,'PUT',{pictures:newIds.map(id=>({id}))});if(!rr.ok||rr.data?.id!==id){console.log('GALLERY_REJECTED',id,rr.http);continue;}
  }
  const check=await item(id);console.log('GALLERY_RESULT',JSON.stringify({id,verified:same(idsOf(check),newIds),pictures:idsOf(check),protected_unchanged:protectedOK(id,check)}));if(!protectedOK(id,check))throw Error('protected fields changed');
 }
 stage='descriptions';await freshScope();
 for(const id of ids){
  const d=await req('/items/'+id+'/description'),old=initialDesc.get(id);
  if(d.ok&&d.data?.plain_text===newDesc){console.log('DESC_RESULT',id,true,'shared');continue;}
  if(d.http===404&&old.http===404){
   await stable();const rr=await req('/items/'+id+'/description','POST',{plain_text:newDesc});if(!rr.ok){console.log('DESC_REJECTED',id,rr.http);continue;}
   const check=await req('/items/'+id+'/description');console.log('DESC_RESULT',id,check.ok&&check.data?.plain_text===newDesc);
  }else if(d.ok&&old.ok&&d.data?.plain_text===old.data?.plain_text&&d.data?.plain_text.trim()===''){await stable();const rr=await req('/items/'+id+'/description?api_version=2','PUT',{plain_text:newDesc});if(!rr.ok)console.log('DESC_REJECTED',id,rr.http);else {const check=await req('/items/'+id+'/description');console.log('DESC_RESULT',id,check.ok&&check.data?.plain_text===newDesc);}}else if(d.ok&&old.ok&&d.data?.plain_text===old.data?.plain_text){console.log('DESC_PRESERVED',id);}else console.log('DESC_SKIPPED',id);
 }
 stage='final';await new Promise(r=>setTimeout(r,12000));await freshScope();
 let incomplete=false;
 for(const id of ids){
  const v=await item(id),p=await req('/item/'+id+'/performance'),d=await req('/items/'+id+'/description');
  const result={id,attributes:verifyAttrs(v),gallery_order:same(idsOf(v),newIds),pictures:idsOf(v),protected_unchanged:protectedOK(id,v),description:!!(d.ok&&d.data?.plain_text===newDesc),description_preserved:initialDesc.get(id).ok&&d.ok&&d.data?.plain_text===initialDesc.get(id).data?.plain_text,score:p.data?.score,level:p.data?.level};console.log('FINAL_READBACK',JSON.stringify(result));
  if(!result.protected_unchanged||!result.gallery_order||result.attributes.some(a=>!a.ok)||(!result.description&&!result.description_preserved))incomplete=true;
 }
 if(incomplete)process.exitCode=1;
}catch(e){console.log('STOPPED_STAGE',stage,'code',typeof e?.code==='string'&&/^[A-Z0-9_]{1,32}$/.test(e.code)?e.code:'unknown','No further changes attempted.');process.exitCode=1;}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
