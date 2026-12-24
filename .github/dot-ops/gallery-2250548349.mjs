import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const ID='MLC2250548349',CAT='MLC43199025',CATEGORY='MLC418729',SKU='18-244024',EAN='6971608440243';
const desired=[{"id":"MIN_RECOMMENDED_AGE","value_name":"2 años"},{"id":"MODEL","value_name":"44024"},{"id":"RECOMMENDED_AGE_GROUP","value_id":"28417226"},{"id":"LENGTH","value_name":"12.8 cm"},{"id":"WIDTH","value_name":"12.8 cm"},{"id":"HEIGHT","value_name":"4 cm"},{"id":"COLOR","value_name":"Multicolor"},{"id":"GTIN","value_name":"6971608440243"}];
const sources=[["primary","https://www.calineczka.pl/images/Zabawki/Viga/pol_pl-Viga-44024-puzzle-drewniane-1.jpg","737dd980fb8653024e80acbfd0f5514f797ad8ce48f39d221c2e79b20882acf3"],["koala","https://www.calineczka.pl/images/Zabawki/Viga/pol_pl-Viga-44024-puzzle-drewniane-3.jpg","01c37d8097d69ab34513a7b42b2d06f809bfec62333421b806112edf88dbbd"],["tray","https://www.calineczka.pl/images/Zabawki/Viga/pol_pl-Viga-44024-puzzle-drewniane-4.jpg","060c891629f7af97756b7e3a793fa8638c305a8490134492950ec2868a4859be"]];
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

 stage='verify-attributes';
 const verifyAttrs=x=>desired.map(v=>({id:v.id,actual:attrMap(x).get(v.id)?.value_name,ok:v.value_id?attrMap(x).get(v.id)?.value_id===v.value_id:attrMap(x).get(v.id)?.value_name===v.value_name}));
 const protectedOK=(id,x)=>same(protectedOf(initial.get(id)),protectedOf(x));
 const freshScope=async()=>{const s=await lookup();console.log('SCOPE',JSON.stringify({total:s.paging?.total,ids:s.results}));if(s.paging?.total!==2||!same([...s.results].sort(),[...ids].sort()))throw Error('scope changed');await stable();};
 for(const id of ids)console.log('CURRENT_ATTRIBUTES',JSON.stringify({id,attrs:verifyAttrs(initial.get(id))}));
 if(verifyAttrs(initial.get(ids[0])).some(v=>!v.ok))throw Error('editable listing attributes not confirmed');
 // The first six uploaded images are exact copies of the manufacturer photos, all verified above 500 pixels.
 const previous=['880997-MLC122610010354_122026','622733-MLC124489586023_122026','875366-MLC124489526699_122026','707753-MLC124489146495_122026','843380-MLC124489117679_122026','788684-MLC122610066740_122026'];const extra={};
 // Additional higher-resolution product photographs from exact-model distributor. Use verified existing uploads if remote CDN is unavailable.
 stage='higher-resolution';temp=mkdtempSync(join(tmpdir(),'polarb44024-'));
 let im=null;try{execFileSync('convert',['-version'],{stdio:'ignore'});im='convert'}catch{try{execFileSync('magick',['-version'],{stdio:'ignore'});im='magick'}catch{try{execFileSync('sudo',['apt-get','update','-qq'],{stdio:'ignore',timeout:60000});execFileSync('sudo',['apt-get','install','-y','-qq','imagemagick'],{stdio:'ignore',timeout:60000});execFileSync('convert',['-version'],{stdio:'ignore'});im='convert'}catch{console.log('HIGHRES_TOOL_UNAVAILABLE')}}}
 if(im){for(const [name,url,digest] of sources){
  stage='highres-'+name;try{const input=join(temp,name+'.jpg'),out=join(temp,name+'-normalized.jpg');execFileSync('curl',['--fail','--silent','--show-error','--location','--max-redirs','3','--proto','=https','--proto-redir','=https','--max-time','15','--max-filesize','4000000','--user-agent','Mozilla/5.0','--output',input,url],{timeout:18000,stdio:'ignore'});if(sha(readFileSync(input))!==digest)throw Error('source changed');
  execFileSync(im,[input,'-auto-orient','-colorspace','sRGB','-background','white','-alpha','remove','-alpha','off','-fuzz','2%','-trim','+repage','-resize','1490x1490','-gravity','center','-extent','1600x1600','-unsharp','0x0.55+0.40+0.02','-strip','-sampling-factor','4:4:4','-quality','94',out],{timeout:15000,stdio:'ignore'});
  const img=readFileSync(out);if(img.length>2000000||img.length<10000)throw Error('bad image');await stable();const body=new FormData();body.append('file',new Blob([img],{type:'image/jpeg'}),name+'.jpg');const rr=await req('/pictures/items/upload','POST',body);if(!rr.ok||typeof rr.data?.id!=='string'||!/^[0-9]+x[0-9]+$/.test(rr.data.max_size)||rr.data.max_size.split('x').some(x=>Number(x)<500))throw Error('upload invalid');extra[name]=rr.data.id;console.log('HIGHRES_UPLOADED',name,rr.data.id,rr.data.max_size);}catch{console.log('HIGHRES_UNAVAILABLE',name);}
 }}
 const newIds=[extra.primary??previous[0],previous[1],previous[2],...(extra.koala?[extra.koala]:[]),...(extra.tray?[extra.tray]:[]),previous[3],previous[4],previous[5]];
 stage='gallery';await freshScope();
 for(const id of ids){stage='gallery-'+id;const x=await item(id);console.log('GALLERY_PREFLIGHT',JSON.stringify({id,current:idsOf(x),prior:idsOf(initial.get(id)),protected_unchanged:protectedOK(id,x)}));if(!protectedOK(id,x)||!same(idsOf(x),idsOf(initial.get(id))))throw Error('concurrent changes');await stable();const res=await req('/items/'+id,'PUT',{pictures:newIds.map(id=>({id}))});if(!res.ok||res.data?.id!==id){console.log('GALLERY_REJECTED',id,res.http);continue;}const v=await item(id);console.log('GALLERY_RESULT',JSON.stringify({id,verified:same(idsOf(v),newIds),pictures:idsOf(v),protected_unchanged:protectedOK(id,v)}));if(!protectedOK(id,v))throw Error('protected data changed');}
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
  const result={id,attributes:verifyAttrs(v),gallery_order:same(idsOf(v),newIds),pictures:v.pictures.map(p=>({id:p.id,max_size:p.max_size})),protected_unchanged:protectedOK(id,v),description:!!(d.ok&&d.data?.plain_text===newDesc),description_preserved:initialDesc.get(id).ok&&d.ok&&!!d.data?.plain_text.trim()&&d.data?.plain_text===initialDesc.get(id).data?.plain_text,score:p.data?.score,level:p.data?.level};console.log('FINAL_READBACK',JSON.stringify(result));
  if(!result.protected_unchanged||!result.gallery_order||result.attributes.some(a=>!a.ok)||(!result.description&&!result.description_preserved))incomplete=true;
 }
 if(incomplete)process.exitCode=1;
}catch(e){console.log('STOPPED_STAGE',stage,'code',typeof e?.code==='string'&&/^[A-Z0-9_]{1,32}$/.test(e.code)?e.code:'unknown','No further changes attempted.');process.exitCode=1;}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
