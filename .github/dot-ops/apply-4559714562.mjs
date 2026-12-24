import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const ID='MLC4559714562',CAT='MLC34384443',CATEGORY='MLC175991',SKU='18-250197',EAN='6934510501976';
const desired=[{"id":"MODEL","value_name":"50197"},{"id":"MAX_RECOMMENDED_AGE","value_name":"6 años"},{"id":"RECOMMENDED_AGE_GROUP","value_id":"28417226"}];
const oldValues={MODEL:'viga',MAX_RECOMMENDED_AGE:'3 años',RECOMMENDED_AGE_GROUP:'28348731'};
const sources=[["primary","https://b2b.cchobby.com/media/catalog/product/cache/755d3974c80bb8b82a1bd4bc187860dd/9/0/907789_1.jpg?t=1794771744","9229d50cbdd688814b931c8c727bf2518d9aa4075faa199ba632aa50fcb171f0"],["view2","https://www.borgione.es/media/catalog/product/7/7/774257_2.jpg","5045f31152e674a9df4f7a2ae4dd37ed8b8a78aab1bda868a8270c19a32d64fa"],["view3","https://www.borgione.es/media/catalog/product/7/7/774257_3.jpg","84525bdf1cfdfc1b73ac435825c41ef57468c12304c738fa6c1c36807f4eaba6"],["view4","https://www.borgione.es/media/catalog/product/7/7/774257_4.jpg","813197a706905592b58256ab25dabfab59968f3119ac41033ab1563f6a5e7a26"],["view5","https://www.borgione.es/media/catalog/product/7/7/774257_5.jpg","56197e13897e90ef06fb8e3bc0949d0cad539344fdca6529590a0fab2ef33f6a"]];
const newDesc="Puzzle de madera Granja Viga, modelo 50197, de 24 piezas.\n\nRompecabezas educativo de animales de granja con tablero de madera y una ilustración de referencia debajo de las piezas para facilitar el armado. La escena incluye animales, un granjero, un tractor y un granero. Favorece la motricidad fina, la coordinación ojo-mano, la observación, el reconocimiento de animales y la concentración.\n\nIncluye 24 piezas de madera y un tablero.\nDimensiones: 30 x 22,5 x 1 cm.\nEdad recomendada: desde 2 años.\nNo requiere pilas.";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=relayClient();
let stage='connection',temp;
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+120000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 const auth={Authorization:'Bearer '+grant.access_token};
 const idsOf=x=>x.pictures?.map(p=>p.id)||[];
 const attrMap=x=>new Map((x.attributes??[]).map(a=>[a.id,a]));
 async function req(path,method='GET',body){
  if(method!=='GET'&&!(method==='PUT'&&(path==='/items/'+ID||path==='/items/'+ID+'/description?api_version=2')||method==='POST'&&(path==='/pictures/items/upload'||path==='/items/'+ID+'/description')))throw Error('write scope');
  const json=body&&!(body instanceof FormData);
  const r=await fetch('https://api.mercadolibre.com'+path,{method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{...auth,...(json?{'Content-Type':'application/json'}:{})},...(body?{body:json?JSON.stringify(body):body}:{})});
  const data=await r.json().catch(()=>null);
  if(!r.ok)console.log('HTTP',stage,r.status,JSON.stringify({error:typeof data?.error==='string'?data.error.slice(0,80):null,causes:(Array.isArray(data?.cause)?data.cause:[]).map(x=>({code:x.code,cause_id:x.cause_id,message:typeof x.message==='string'?x.message.slice(0,180):undefined}))}));
  return {http:r.status,ok:r.ok,data};
 }
 const get=async path=>{const r=await req(path);if(!r.ok)throw Error('get rejected');return r.data;};
 const item=()=>get('/items/'+ID+'?include_internal_attributes=true');
 const protectedOf=(x,excluded=[])=>({title:x.title,price:x.price,available_quantity:x.available_quantity,status:x.status,shipping:x.shipping,listing_type_id:x.listing_type_id,condition:x.condition,site_id:x.site_id,category_id:x.category_id,seller_id:x.seller_id,catalog_listing:x.catalog_listing,catalog_product_id:x.catalog_product_id,user_product_id:x.user_product_id,variations:x.variations,attrs:(x.attributes??[]).filter(a=>!excluded.includes(a.id)).map(a=>[a.id,a.value_id,a.value_name]).sort((a,b)=>a[0].localeCompare(b[0]))});
 const stable=async()=>{const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('connection changed');};
 stage='exact-listing';
 const before=await item(),attrs=attrMap(before);
 if(before.id!==ID||before.catalog_listing!==true||before.catalog_product_id!==CAT||String(before.seller_id)!==first.seller||before.site_id!=='MLC'||before.category_id!==CATEGORY||before.status!=='active'||before.condition!=='new'||before.variations?.length||(attrs.get('SELLER_SKU')?.value_name||before.seller_custom_field)!==SKU||attrs.get('GTIN')?.value_name!==EAN||String(attrs.get('BRAND')?.value_name).toLowerCase()!=='viga')throw Error('listing identity mismatch');
 const oldIds=idsOf(before);if(!same(oldIds,['994000-MLA92138778702_092025','950855-MLA92544608357_092025']))throw Error('gallery differs from inspected snapshot');
 stage='catalog-confirmation';
 const cat=await get('/products/'+CAT);
 if(cat.id!==CAT||cat.status!=='active')throw Error('catalog mismatch');
 const catAttrs=new Map((cat.attributes??[]).map(a=>[a.id,a]));const catBrand=catAttrs.get('BRAND')?.value_name??catAttrs.get('BRAND')?.values?.[0]?.name;const catGtin=catAttrs.get('GTIN')?.value_name??catAttrs.get('GTIN')?.values?.[0]?.name;if((catBrand&&String(catBrand).toLowerCase()!=='viga')||(catGtin&&String(catGtin)!==EAN))throw Error('catalog product identity contradicts listing');
 console.log('CATALOG_READ',JSON.stringify({id:cat.id,name:cat.name,pictures:cat.pictures?.length,attrs:cat.attributes?.filter(a=>['BRAND','MODEL','GTIN','MIN_RECOMMENDED_AGE','MAX_RECOMMENDED_AGE','RECOMMENDED_AGE_GROUP','LENGTH','WIDTH','HEIGHT','PIECES_NUMBER'].includes(a.id)).map(a=>({id:a.id,name:a.value_name??a.values?.[0]?.name}))}));
 if(before.user_product_id){
  stage='siblings';
  const sib=await get('/users/'+first.seller+'/items/search?user_product_id='+encodeURIComponent(before.user_product_id)+'&limit=50');
  console.log('SIBLING_COUNT',sib.paging?.total);
  if(sib.paging?.total!==1||sib.results?.length!==1||sib.results[0]!==ID)throw Error('other seller listings share data');
 }
 stage='attribute-schema';
 const schema=await get('/categories/'+CATEGORY+'/attributes'),byId=new Map(schema.map(a=>[a.id,a]));
 const edits=[];
 for(const v of desired){
  const row=byId.get(v.id),o=attrs.get(v.id);
  if(!row||row.tags?.read_only||row.tags?.hidden)throw Error('attribute not editable');
  if(v.value_id){if(!row.values?.some(a=>a.id===v.value_id))throw Error('unknown option');if(o?.value_id===v.value_id)continue;if(o?.value_id!==oldValues[v.id])throw Error('attribute changed');}
  else {if(o?.value_name===v.value_name)continue;if((o?.value_name??null)!==oldValues[v.id])throw Error('attribute changed');
    if(v.id==='MODEL'&&row.value_type!=='string')throw Error('model schema mismatch');
    if(v.id!=='MODEL'&&(row.value_type!=='number_unit'||!row.allowed_units?.some(a=>a.id===(v.id==='MAX_RECOMMENDED_AGE'?'años':'cm'))))throw Error('unit mismatch');}
  edits.push(v);
 }
 const excluded=desired.map(v=>v.id);
 const priorDescription=await req('/items/'+ID+'/description');if(priorDescription.http!==404)throw Error('description no longer absent');
 stage='preflight';
 const current=await item();if(!same(protectedOf(before),protectedOf(current))||!same(oldIds,idsOf(current)))throw Error('concurrent change');await stable();
 // Official exact seller item endpoint only. Catalog enforcement is authoritative; never create another product or attempt a bypass.
 stage='catalog-attribute-update';
 if(edits.length){
  const rr=await req('/items/'+ID,'PUT',{attributes:edits});
  if(!rr.ok){const v=await item();console.log('CATALOG_BLOCK',JSON.stringify({http:rr.http,protected_unchanged:same(protectedOf(v),protectedOf(before)),gallery_unchanged:same(idsOf(v),oldIds)}));process.exitCode=1;throw Error('catalog update rejected');}
  if(rr.data?.id!==ID)throw Error('unexpected write response');
 }
 stage='attribute-readback';
 const after=await item(),afterAttrs=attrMap(after);
 const verified=desired.map(v=>({id:v.id,actual:afterAttrs.get(v.id)?.value_id??afterAttrs.get(v.id)?.value_name,ok:v.value_id?afterAttrs.get(v.id)?.value_id===v.value_id:afterAttrs.get(v.id)?.value_name===v.value_name}));
 const protectedOK=same(protectedOf(before,excluded),protectedOf(after,excluded))&&same(oldIds,idsOf(after));
 console.log('ATTRIBUTE_RESULT',JSON.stringify({verified,protected_unchanged:protectedOK}));
 if(verified.some(x=>!x.ok)||!protectedOK)throw Error('catalog did not confirm changes');
 // Only prepare/upload photos once exact seller attribute edits were accepted and confirmed.
 stage='normalize-photos';temp=mkdtempSync(join(tmpdir(),'viga50197-'));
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
 stage='upload-photos';await stable();const newIds=[];
 for(const [name,img] of output){
  const body=new FormData();body.append('file',new Blob([img],{type:'image/jpeg'}),name+'.jpg');const rr=await req('/pictures/items/upload','POST',body);
  if(!rr.ok||typeof rr.data?.id!=='string'||newIds.includes(rr.data.id)||!/^\d+x\d+$/.test(rr.data.max_size)||rr.data.max_size.split('x').some(x=>Number(x)<500))throw Error('photo invalid');
  newIds.push(rr.data.id);console.log('UPLOADED',name,rr.data.id,rr.data.max_size);
 }
 stage='photo-preflight';
 const p=await item();if(!same(protectedOf(p),protectedOf(after))||!same(idsOf(p),oldIds)||newIds.length!==5)throw Error('unexpected item change');await stable();
 stage='catalog-photo-update';
 const update=await req('/items/'+ID,'PUT',{pictures:newIds.map(id=>({id}))});
 if(!update.ok||update.data?.id!==ID)throw Error('photo update rejected');
 const v=await item();
 const galleryOK=same(newIds,idsOf(v))&&same(protectedOf(after),protectedOf(v));console.log('GALLERY_RESULT',JSON.stringify({verified:galleryOK,ids:idsOf(v)}));
 if(!galleryOK)throw Error('gallery not verified');
 stage='description';
 const d=await req('/items/'+ID+'/description');await stable();
 if(priorDescription.http===404&&d.http===404){const rr=await req('/items/'+ID+'/description','POST',{plain_text:newDesc});if(rr.ok){const check=await get('/items/'+ID+'/description');console.log('DESC_RESULT',check.plain_text===newDesc);}else console.log('DESC_REJECTED');}else console.log('DESC_SKIPPED');
 stage='final';
 await new Promise(r=>setTimeout(r,12000));const final=await item();const perf=await get('/item/'+ID+'/performance');console.log('FINAL_READBACK',JSON.stringify({pictures:idsOf(final),gallery_order:same(idsOf(final),newIds),protected_unchanged:same(protectedOf(final,excluded),protectedOf(before,excluded)),score:perf.score,level:perf.level,attributes:desired.map(x=>({id:x.id,value:attrMap(final).get(x.id)?.value_name}))}));
}catch(e){console.log('STOPPED_STAGE',stage,'No further changes attempted.');process.exitCode=1;}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
