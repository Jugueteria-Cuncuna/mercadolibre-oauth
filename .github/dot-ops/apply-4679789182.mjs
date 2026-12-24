import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const ID='MLC4679789182',CAT=null,CATEGORY='MLC176272',SKU='12-635925',EAN='7290017267449';
const desired=[{"id":"MODEL","value_name":"MP358"},{"id":"MIN_RECOMMENDED_AGE","value_name":"6 meses"},{"id":"RECOMMENDED_AGE_GROUP","value_id":"49697306"},{"id":"LENGTH","value_name":"4.5 cm"},{"id":"WIDTH","value_name":"4.5 cm"},{"id":"HEIGHT","value_name":"6 cm"}];
const oldValues={MODEL:'12-635925',MIN_RECOMMENDED_AGE:'3 años',RECOMMENDED_AGE_GROUP:'28348729',LENGTH:null,WIDTH:null,HEIGHT:null};
const sources=[["view4","https://cdn.shopify.com/s/files/1/0693/0839/products/35925_RED_NO_SHADOW.jpg?v=1724849116","7e3960510364a31ea5490f47a5925c2384675979f25b89fc8271a6de823537d3"],["view2","https://cdn.shopify.com/s/files/1/0693/0839/products/35925_BLUE_WITH_NO_SHADOW.jpg?v=1724849116","3ff5614e935ae011494d76583136b9674d9bc7f3901a3893d82755100c32a8df"],["view3","https://cdn.shopify.com/s/files/1/0693/0839/products/35925_GREEN_NO_SHADOW.jpg?v=1724849116","bd481a64e0bb9ec0fd293a30b1c73aaa8764db4fd3b964f2a047a496245c8fa8"],["view5","https://cdn.shopify.com/s/files/1/0693/0839/products/35925_YELLOW_NO_SHADOW.jpg?v=1724849116","a046f712723cc2424c4ad9ee3695e1149e41919f60d7ac7cbdb6e2fccf6329c7"],["view1","https://cdn.shopify.com/s/files/1/0693/0839/products/35925_BLACK_NO_SHADOW.jpg?v=1724849116","e04594d66ed4818a32c28a508fadca5b5861613f2c310b8eb75d30cf444bca0c"],["view0","https://cdn.shopify.com/s/files/1/0693/0839/files/35925_ALL_SHADDOW.jpg?v=1724849104","485653b619e6485ec0b4e503f75568d13cd5a794a70f09e9dee465b4db1cbc71"]];
const oldDesc="Sonajero Huevo Sonoro Color c/u";
const newDesc="Sonajero Huevo Sonoro Halilit MP358, por unidad.\n\nInstrumento de percusión infantil con forma de huevo, superficie texturada y sonido suave al agitarlo. Su tamaño permite un agarre cómodo con manos pequeñas y favorece la coordinación, el sentido del ritmo y la exploración sensorial durante el juego musical.\n\nIncluye 1 sonajero. Colores surtidos sujetos a disponibilidad; las imágenes muestran las opciones de color, no un set.\nMaterial: plástico. Medidas aproximadas: 6 x 4,5 x 4,5 cm.\nEdad recomendada: desde 6 meses.\nNo requiere pilas ni baquetas.";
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
 const protectedOf=(x,excluded=[])=>({price:x.price,available_quantity:x.available_quantity,status:x.status,shipping:x.shipping,listing_type_id:x.listing_type_id,condition:x.condition,site_id:x.site_id,category_id:x.category_id,seller_id:x.seller_id,catalog_listing:x.catalog_listing,catalog_product_id:x.catalog_product_id,user_product_id:x.user_product_id,variations:x.variations,attrs:(x.attributes??[]).filter(a=>!excluded.includes(a.id)).map(a=>[a.id,a.value_id,a.value_name]).sort((a,b)=>a[0].localeCompare(b[0]))});
 const stable=async()=>{const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('connection changed');};
 stage='exact-listing';
 const before=await item(),attrs=attrMap(before);
 if(before.id!==ID||before.catalog_listing!==false||before.catalog_product_id!==CAT||String(before.seller_id)!==first.seller||before.site_id!=='MLC'||before.category_id!==CATEGORY||before.status!=='active'||before.condition!=='new'||before.variations?.length||(attrs.get('SELLER_SKU')?.value_name||before.seller_custom_field)!==SKU||attrs.get('GTIN')?.value_name!==EAN||String(attrs.get('BRAND')?.value_name).toLowerCase()!=='halilit')throw Error('listing identity mismatch');
 const oldIds=idsOf(before);if(!same(oldIds,['995250-MLC119591141696_112026']))throw Error('gallery differs from inspected snapshot');
 if(before.user_product_id!=='MLCU5887813374')throw Error('unexpected user product');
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
    if(v.id!=='MODEL'&&(row.value_type!=='number_unit'||!row.allowed_units?.some(a=>a.id===(v.id==='MIN_RECOMMENDED_AGE'?'meses':'cm'))))throw Error('unit mismatch');}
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
 stage='normalize-photos';temp=mkdtempSync(join(tmpdir(),'halilit-mp358-'));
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
 const p=await item();if(!same(protectedOf(p),protectedOf(after))||!same(idsOf(p),oldIds)||newIds.length!==6)throw Error('unexpected item change');await stable();
 stage='catalog-photo-update';
 const update=await req('/items/'+ID,'PUT',{pictures:newIds.map(id=>({id}))});
 if(!update.ok||update.data?.id!==ID)throw Error('photo update rejected');
 const v=await item();
 const galleryOK=same(newIds,idsOf(v))&&same(protectedOf(after),protectedOf(v));console.log('GALLERY_RESULT',JSON.stringify({verified:galleryOK,ids:idsOf(v)}));
 if(!galleryOK)throw Error('gallery not verified');
 stage='color';
 const preColor=await item();
 if(!same(protectedOf(preColor),protectedOf(after))||!same(idsOf(preColor),newIds))throw Error('gallery or attributes changed');
 const colorRow=byId.get('COLOR');const colorBefore=attrMap(preColor).get('COLOR');
 if(colorRow?.value_type==='string'&&!colorRow.tags?.read_only&&!colorRow.tags?.hidden&&colorBefore?.value_name==='Blanco'){
  await stable();const rr=await req('/items/'+ID,'PUT',{attributes:[{id:'COLOR',value_name:'Colores surtidos'}]});
  const rc=await item();console.log('COLOR_RESULT',JSON.stringify({http:rr.http,value:attrMap(rc).get('COLOR')?.value_name,protected_unchanged:same(protectedOf(preColor,['COLOR']),protectedOf(rc,['COLOR']))}));if(!same(protectedOf(preColor,['COLOR']),protectedOf(rc,['COLOR']))||!same(idsOf(rc),newIds))throw Error('unrelated fields changed');
 }
 stage='description';
 const d=await get('/items/'+ID+'/description');await stable();
 if(priorDescription.plain_text===oldDesc&&d.plain_text===oldDesc){
  const rr=await req('/items/'+ID+'/description?api_version=2','PUT',{plain_text:newDesc});
  if(rr.ok){const check=await get('/items/'+ID+'/description');console.log('DESC_RESULT',check.plain_text===newDesc);}else console.log('DESC_REJECTED');
 }else console.log('DESC_SKIPPED');
 stage='title';const tx=await item();const c=attrMap(tx).get('COLOR')?.value_name;
 if(c==='Colores surtidos'&&/blanco/i.test(tx.title)&&tx.sold_quantity===0){await stable();const rr=await req('/items/'+ID,'PUT',{title:'Sonajero Huevo Sonoro Halilit Por Unidad Colores Surtidos'});const tc=await item();console.log('TITLE_RESULT',JSON.stringify({http:rr.http,title:tc.title,protected_unchanged:same(protectedOf(tx),protectedOf(tc))}));if(!same(protectedOf(tx),protectedOf(tc)))throw Error('protected data changed');}
 stage='final';
 await new Promise(r=>setTimeout(r,12000));const final=await item();const perf=await get('/item/'+ID+'/performance');const fd=await get('/items/'+ID+'/description');console.log('FINAL_READBACK',JSON.stringify({title:final.title,pictures:final.pictures.map(p=>({id:p.id,max_size:p.max_size})),gallery_order:same(idsOf(final),newIds),protected_unchanged:same(protectedOf(final,[...excluded,'COLOR']),protectedOf(before,[...excluded,'COLOR'])),score:perf.score,calculated_at:perf.calculated_at,attributes:[...desired,{id:'COLOR'}].map(x=>({id:x.id,value:attrMap(final).get(x.id)?.value_name})),description_verified:fd.plain_text===newDesc}));
}catch(e){console.log('STOPPED_STAGE',stage,'No further changes attempted.');process.exitCode=1;}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
