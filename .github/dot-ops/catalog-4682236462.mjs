import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const ID='MLC4682236462',CAT='MLC2061175844',CATEGORY='MLC175991',SKU='18-250405',EAN='6934510504052';
const desired=[
 {id:'MODEL',value_name:'50405'},
 {id:'MAX_RECOMMENDED_AGE',value_name:'8 años'},
 {id:'RECOMMENDED_AGE_GROUP',value_id:'28417227'},
 {id:'LENGTH',value_name:'29.5 cm'},
 {id:'WIDTH',value_name:'14.5 cm'},
 {id:'HEIGHT',value_name:'1.3 cm'}
];
const oldValues={MODEL:null,MAX_RECOMMENDED_AGE:'2 años',RECOMMENDED_AGE_GROUP:'28348733',LENGTH:'15 cm',WIDTH:'3 cm',HEIGHT:'30 cm'};
const sources=[
 ['primary','https://cdn.panpiksel.pl/208472-large_default/viga-50405-puzzle-jak-rosnie-dzidzius.jpg','28b7c3ae6007b5290ef8f8185d462f5a53c6572e8226a26ada73107d86137ccf'],
 ['layers','https://cdn.panpiksel.pl/208473-large_default/viga-50405-puzzle-jak-rosnie-dzidzius.jpg','5121db84b691f75b8dbd51cc0effb8619868e5ead5cda0e6f8be5a48c23bf437']
];
const oldDesc='Todo niño es curioso de cómo nace, este puzle de capas les enseña como cambia el cuerpo de la madre con el bebe en su cuerpo. De excelente calidad y diseño.';
const newDesc='Puzle de madera por capas Madre y Bebé Viga 50405.\n\nPuzle educativo de madera de cuatro capas que representa distintas etapas del desarrollo del bebé durante el embarazo y después de su nacimiento. Al encajar las figuras en el tablero, los niños descubren las etapas en orden y ejercitan la motricidad fina, la coordinación ojo-mano y la concentración. Ideal para acompañar conversaciones sobre la llegada de un bebé.\n\nMaterial: madera.\nDimensiones aproximadas: 29,5 x 14,5 x 1,3 cm.\nEdad recomendada: 3 a 8 años.\nNo requiere pilas.';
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
  if(method!=='GET'&&!(method==='PUT'&&(path==='/items/'+ID||path==='/items/'+ID+'/description?api_version=2')||method==='POST'&&path==='/pictures/items/upload'))throw Error('write scope');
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
 const oldIds=idsOf(before);if(!same(oldIds,['814802-MLC121372882351_112026']))throw Error('gallery differs from inspected snapshot');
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
 const priorDescription=await get('/items/'+ID+'/description');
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
 stage='normalize-photos';temp=mkdtempSync(join(tmpdir(),'viga50405-'));
 let im;
 try{execFileSync('convert',['-version'],{stdio:'ignore'});im='convert'}catch{execFileSync('magick',['-version'],{stdio:'ignore'});im='magick'}
 const output=[];
 for(const [name,url,digest] of sources){
  stage='download-'+name;const input=join(temp,name+'-source.jpg');
  execFileSync('curl',['--fail','--silent','--show-error','--location','--max-redirs','3','--proto','=https','--proto-redir','=https','--max-time','25','--max-filesize','4000000','--user-agent','Mozilla/5.0','--output',input,url],{timeout:30000,stdio:'ignore'});
  const data=readFileSync(input);if(sha(data)!==digest)throw Error('source changed');
  const variants=name==='layers'?[[name,[]],['detail',['-crop','640x780+485+175','+repage']]]:[[name,[]]];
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
 const p=await item();if(!same(protectedOf(p),protectedOf(after))||!same(idsOf(p),oldIds)||newIds.length!==3)throw Error('unexpected item change');await stable();
 stage='catalog-photo-update';
 const update=await req('/items/'+ID,'PUT',{pictures:newIds.map(id=>({id}))});
 if(!update.ok||update.data?.id!==ID)throw Error('photo update rejected');
 const v=await item();
 const galleryOK=same(newIds,idsOf(v))&&same(protectedOf(after),protectedOf(v));console.log('GALLERY_RESULT',JSON.stringify({verified:galleryOK,ids:idsOf(v)}));
 if(!galleryOK)throw Error('gallery not verified');
 stage='description';
 const d=await get('/items/'+ID+'/description');await stable();
 if(priorDescription.plain_text===oldDesc&&d.plain_text===oldDesc){
  const rr=await req('/items/'+ID+'/description?api_version=2','PUT',{plain_text:newDesc});
  if(rr.ok){const check=await get('/items/'+ID+'/description');console.log('DESC_RESULT',check.plain_text===newDesc);}else console.log('DESC_REJECTED');
 }else console.log('DESC_SKIPPED');
 stage='final';
 const perf=await get('/item/'+ID+'/performance');console.log('QUALITY',JSON.stringify({score:perf.score,level:perf.level}));
}catch(e){console.log('STOPPED_STAGE',stage,'No further changes attempted.');process.exitCode=1;}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
