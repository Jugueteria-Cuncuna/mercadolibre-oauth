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
 const protectedOf=(x,excluded=[])=>({title:x.title,price:x.price,available_quantity:x.available_quantity,status:x.status,shipping:x.shipping,listing_type_id:x.listing_type_id,condition:x.condition,site_id:x.site_id,category_id:x.category_id,seller_id:x.seller_id,catalog_listing:x.catalog_listing,catalog_product_id:x.catalog_product_id,user_product_id:x.user_product_id,variations:x.variations,attrs:(x.attributes??[]).filter(a=>!excluded.includes(a.id)).map(a=>[a.id,a.value_id,a.value_name]).sort((a,b)=>a[0].localeCompare(b[0]))});
 const stable=async()=>{const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('connection changed');};

 stage='exact-two-listings';
 const root=await item(ID);
 if(root.id!==ID||root.catalog_listing!==true||root.catalog_product_id!==CAT||root.user_product_id!=='MLCU84029939')throw Error('target changed');
 const lookup=()=>get('/users/'+first.seller+'/items/search?user_product_id=MLCU84029939&limit=50');
 const sibling=await lookup();const list=sibling.results;
 if(sibling.paging?.total!==2||!Array.isArray(list)||list.length!==2||!list.includes(ID)||new Set(list).size!==2||list.some(id=>!/^MLC\d+$/.test(id)))throw Error('unexpected shared scope');
 const ids=[ID,list.find(x=>x!==ID)];
 const initial=new Map(),initialDesc=new Map();
 for(const id of ids){
  const x=await item(id),a=attrMap(x);
  if(x.id!==id||String(x.seller_id)!==first.seller||x.site_id!=='MLC'||x.category_id!==CATEGORY||x.user_product_id!=='MLCU84029939'||x.condition!=='new'||!['active','paused'].includes(x.status)||x.variations?.length||(x.catalog_product_id&&x.catalog_product_id!==CAT)||(a.get('SELLER_SKU')?.value_name||x.seller_custom_field)!==SKU||a.get('GTIN')?.value_name!==EAN||String(a.get('BRAND')?.value_name).toLowerCase()!=='viga')throw Error('linked listing identity mismatch');
  initial.set(id,x);
  const d=await req('/items/'+id+'/description');if(d.http!==404&&!d.ok)throw Error('description read failed');initialDesc.set(id,d);
  console.log('VERIFIED_LINKED',JSON.stringify({id,status:x.status,catalog:x.catalog_listing,pictures:idsOf(x),description_present:d.ok}));
 }
 const cat=await get('/products/'+CAT);
 if(cat.id!==CAT||cat.status!=='active')throw Error('catalog unavailable');
 const catAttrs=new Map((cat.attributes??[]).map(a=>[a.id,a]));const catBrand=catAttrs.get('BRAND')?.value_name??catAttrs.get('BRAND')?.values?.[0]?.name;const catGtin=catAttrs.get('GTIN')?.value_name??catAttrs.get('GTIN')?.values?.[0]?.name;if((catBrand&&String(catBrand).toLowerCase()!=='viga')||(catGtin&&String(catGtin)!==EAN))throw Error('catalog identity contradiction');
 for(const id of ids)allowed.add(id);
 stage='attribute-schema';
 const schema=await get('/categories/'+CATEGORY+'/attributes'),byId=new Map(schema.map(a=>[a.id,a]));
 for(const v of desired){const row=byId.get(v.id);if(!row||row.tags?.read_only||row.tags?.hidden)throw Error('attribute not editable');if(v.value_id&&!row.values?.some(a=>a.id===v.value_id))throw Error('unknown option');if(v.id==='MODEL'&&row.value_type!=='string')throw Error('schema mismatch');if(v.id==='MAX_RECOMMENDED_AGE'&&(row.value_type!=='number_unit'||!row.allowed_units?.some(a=>a.id==='años')))throw Error('unit mismatch');}
 const excluded=desired.map(a=>a.id);const verifyAttrs=x=>desired.map(v=>({id:v.id,actual:attrMap(x).get(v.id)?.value_name,ok:v.value_id?attrMap(x).get(v.id)?.value_id===v.value_id:attrMap(x).get(v.id)?.value_name===v.value_name}));
 const protectedOK=(id,x)=>same(protectedOf(initial.get(id),excluded),protectedOf(x,excluded));
 const freshScope=async()=>{const s=await lookup();if(s.paging?.total!==2||!same([...s.results].sort(),[...ids].sort()))throw Error('scope changed');await stable();};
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
  const checks=verifyAttrs(x),edits=desired.filter((v,i)=>!checks[i].ok);
  if(edits.length){await stable();const rr=await req('/items/'+id,'PUT',{attributes:edits});if(!rr.ok||rr.data?.id!==id){console.log('ATTR_REJECTED',id,rr.http);continue;}}
  const v=await item(id),check=verifyAttrs(v);console.log('ATTRIBUTE_RESULT',JSON.stringify({id,verified:check,protected_unchanged:protectedOK(id,v)}));
  if(!protectedOK(id,v))throw Error('protected fields changed');
  allOK.push(id);
 }
 // Update the shared gallery only when each listing's identity and commercial fields remain unchanged.
 stage='gallery';await freshScope();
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
  }else if(d.ok&&old.ok&&d.data?.plain_text===old.data?.plain_text){console.log('DESC_PRESERVED',id);}else console.log('DESC_SKIPPED',id);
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
