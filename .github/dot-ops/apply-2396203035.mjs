import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const ID='MLC2396203035',CATEGORY='MLC434461',SKU='08-21003163',UP='MLCU5755870153';
const sources=[["view2","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1003163_content_0.jpg?v=1782806546","89f95f8fd6293346d87308b65a401858fc6fb7600939b58e5fe1164446ad4400"],["view3","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1003163_G_12_f1f42643-22a8-4c36-b91f-ca6125c1f8be.jpg?v=1782806546","6f60cb31482e6041662531de0b8cb5f6741eaf8e5a009676c9e75e86733071cc"],["view4","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1003163_LS_01_amazonpic.jpg?v=1782806546","e48af763331fd47526eada1e9a5d39ba3cfa267603b0a5f3e76d9759a9cecc8f"],["view5","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1003163WMGranja_02_amazonpic.jpg?v=1782806546","b1c181d21711480b2e4f7d33f4faad87bf7e5a16c3560219cb62626f036e525a"],["view6","https://cdn.shopify.com/s/files/1/0755/1801/7870/files/1003163WMGranja_03_amazonpic.jpg?v=1782806546","fd479d4cb604dc01fc69a4cc18c077d1af5d3e7ab8f186b88857a63f95b9cedb"]],desired=[{"id":"MIN_RECOMMENDED_AGE","value_name":"3 años"},{"id":"LENGTH","value_name":"27 cm"},{"id":"WIDTH","value_name":"14 cm"},{"id":"MODEL","value_name":"Water Magic Farm 1003163"},{"id":"MAX_RECOMMENDED_AGE","value_name":"8 años"}],originalIds=['981150-MLC119100752746_112026'],newDesc="Cuaderno Mágico Granja Galt Water Magic Farm, modelo 1003163.\n\nCuaderno de actividades con seis láminas reutilizables de temática de granja. Llena el lápiz incluido con agua y deslízalo por los dibujos para descubrir sus colores y detalles escondidos. Cuando las páginas se secan, las imágenes desaparecen y se pueden volver a colorear. Ideal para entretenerse en casa o de viaje sin necesidad de pinturas.\n\nIncluye un cuaderno con 6 láminas reutilizables y un lápiz para agua. Materiales: cartón, papel y plástico. Medidas aproximadas del producto: 27 x 14 x 2 cm. Edad recomendada: desde 3 años. Advertencia: no apto para menores de 36 meses por contener piezas pequeñas.";
const old={MIN_RECOMMENDED_AGE:'14 años',MAX_RECOMMENDED_AGE:'14 años',LENGTH:'2 cm',WIDTH:'12 cm',MODEL:'Water Magic Farm'};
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
 const exact=x=>x.id===ID&&String(x.seller_id)===first.seller&&x.site_id==='MLC'&&x.category_id===CATEGORY&&x.status==='active'&&x.condition==='new'&&x.catalog_listing===false&&x.catalog_product_id===null&&x.user_product_id===UP&&!x.variations?.length&&attrMap(x).get('SELLER_SKU')?.value_name===SKU&&attrMap(x).get('GTIN')?.value_name==='5011979527479'&&String(attrMap(x).get('BRAND')?.value_name).toLowerCase()==='galt';
 stage='exact';let before=await item();
 if(!exact(before)||!same(idsOf(before),originalIds))throw Error('identity mismatch');
 const sib=await get('/users/'+first.seller+'/items/search?user_product_id='+UP+'&limit=50');if(sib.paging?.total!==1||!same(sib.results,[ID]))throw Error('shared scope');
 const schema=await get('/categories/'+CATEGORY+'/attributes'),byId=new Map(schema.map(a=>[a.id,a]));
 for(const v of desired){const s=byId.get(v.id);if((v.id!=='MAX_RECOMMENDED_AGE'&&(!s||s.tags?.hidden||s.tags?.read_only))||(attrMap(before).get(v.id)?.value_name??null)!==old[v.id])throw Error('attribute changed');if(['MIN_RECOMMENDED_AGE','LENGTH','WIDTH'].includes(v.id)&&!s?.allowed_units?.some(u=>u.id===v.value_name.split(' ').at(-1)))throw Error('unit invalid');}
 const priorDesc=await get('/items/'+ID+'/description');if(!priorDesc.plain_text?.startsWith('Cuaderno Magico Granja Galt'))throw Error('description changed');
 stage='normalize-photos';temp=mkdtempSync(join(tmpdir(),'galt-watermagic-farm-'));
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
 const excluded=desired.map(v=>v.id),baseEdits=desired.filter(v=>v.id!=='MAX_RECOMMENDED_AGE');
 const verified=x=>desired.map(v=>({id:v.id,value:attrMap(x).get(v.id)?.value_name,ok:attrMap(x).get(v.id)?.value_name===v.value_name}));
 stage='verified-core';
 const r=await req('/items/'+ID,'PUT',{attributes:baseEdits});if(!r.ok||r.data?.id!==ID)throw Error('core rejected');let current=await item();console.log('CORE_RESULT',JSON.stringify({attrs:verified(current).filter(a=>baseEdits.some(b=>b.id===a.id)),protected_unchanged:same(protectedOf(before,excluded),protectedOf(current,excluded))}));
 if(!exact(current)||!same(protectedOf(before,excluded),protectedOf(current,excluded)))throw Error('protected fields changed');
 // Input fields with distinct validations are attempted separately so a rejection cannot discard the verified corrections.
 for(const v of desired.filter(v=>v.id==='MAX_RECOMMENDED_AGE')){
  stage='attribute-'+v.id;const c=await item();if(!exact(c)||!same(protectedOf(before,excluded),protectedOf(c,excluded)))throw Error('concurrent change');await stable();const res=await req('/items/'+ID,'PUT',{attributes:[v]});const x=await item();console.log('OPTIONAL_RESULT',JSON.stringify({id:v.id,http:res.http,value:attrMap(x).get(v.id)?.value_name,protected_unchanged:same(protectedOf(before,excluded),protectedOf(x,excluded))}));if(!exact(x)||!same(protectedOf(before,excluded),protectedOf(x,excluded)))throw Error('protected fields changed');
 }
 stage='gallery';
 // Preserve the verified angled, unassembled, box and lifestyle photos, replace only the inferior front view.
 const gallery=[originalIds[0],...newIds];
 if(newIds.length!==5)throw Error('upload count');
 current=await item();if(!exact(current)||!same(protectedOf(before,excluded),protectedOf(current,excluded))||!same(idsOf(current),originalIds))throw Error('gallery state changed');await stable();
 const g=await req('/items/'+ID,'PUT',{pictures:gallery.map(id=>({id}))});if(!g.ok||g.data?.id!==ID)throw Error('gallery rejected');
 const v=await item();console.log('GALLERY_RESULT',JSON.stringify({verified:same(idsOf(v),gallery),pictures:idsOf(v),protected_unchanged:same(protectedOf(before,excluded),protectedOf(v,excluded))}));if(!exact(v)||!same(protectedOf(before,excluded),protectedOf(v,excluded)))throw Error('protected fields changed');
 stage='description';const d=await get('/items/'+ID+'/description');if(d.plain_text===priorDesc.plain_text){await stable();const r=await req('/items/'+ID+'/description?api_version=2','PUT',{plain_text:newDesc});console.log('DESC_RESULT',r.ok&&(await get('/items/'+ID+'/description')).plain_text===newDesc);}
 stage='final';await new Promise(r=>setTimeout(r,12000));const fin=await item(),perf=await get('/item/'+ID+'/performance'),fd=await get('/items/'+ID+'/description');
 const result={id:ID,title:fin.title,attributes:verified(fin),pictures:fin.pictures.map(p=>({id:p.id,max_size:p.max_size})),gallery_order:same(idsOf(fin),gallery),protected_unchanged:same(protectedOf(before,excluded),protectedOf(fin,excluded)),description_verified:fd.plain_text===newDesc,score:perf.score,calculated_at:perf.calculated_at};console.log('FINAL_READBACK',JSON.stringify(result));if(!result.protected_unchanged||!result.gallery_order||!result.description_verified||result.attributes.some(v=>!v.ok))process.exitCode=1;
}catch(e){console.log('STOPPED_STAGE',stage,'No further changes attempted.');process.exitCode=1;}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
