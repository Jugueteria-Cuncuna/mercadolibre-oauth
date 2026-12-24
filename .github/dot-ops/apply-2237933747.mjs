import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const ID='MLC2237933747',CATEGORY='MLC418729',SKU='18-244220',UP='MLCU5176801140';
const sources=[["view5","https://cdn.shopify.com/s/files/1/1107/5751/1493/files/viga-polarb-wooden-rainbow-puzzle-creative-montessori-blocks-5.jpg?v=1793519386","68edddd74297e615721f0f5998e6d2a1a52a4d804f32ea47f9eb76147ba5558a"],["view2","https://cdn.shopify.com/s/files/1/1107/5751/1493/files/viga-polarb-wooden-rainbow-puzzle-creative-montessori-blocks-2.jpg?v=1793519386","9e7570366eebd3af5d1404aba79a82fb779ae06757b393905f92ed9c67bf83a7"],["view3","https://cdn.shopify.com/s/files/1/1107/5751/1493/files/viga-polarb-wooden-rainbow-puzzle-creative-montessori-blocks-3.jpg?v=1793519386","a5011554300de7bca200f9f7669cd49b9ae1d6911b69617cc27d0464d91c68c5"]],desired=[{"id":"MIN_RECOMMENDED_AGE","value_name":"18 meses"},{"id":"MAX_RECOMMENDED_AGE","value_name":"6 años"},{"id":"LENGTH","value_name":"22.4 cm"},{"id":"HEIGHT","value_name":"11.2 cm"},{"id":"COLOR","value_name":"Multicolor"},{"id":"GTIN","value_name":"6971608442209"}],originalIds=["803472-MLU77593693056_072024","894579-MLU77811973347_072024","697901-MLU77812581257_072024","891770-MLU77594779428_072024","935239-MLU77594470400_072024"],newDesc="Arcoíris apilable de madera PolarB 44220, de 8 piezas.\n\nJuego de construcción libre con arcos de madera en tonos pastel que pueden apilarse, encajarse y combinarse de distintas maneras. Permite formar un arcoíris, túneles, caminos y figuras, estimulando la creatividad, la coordinación mano-ojo, la motricidad fina y el reconocimiento de colores y tamaños.\n\nIncluye 8 piezas de madera.\nDimensiones del arcoíris armado: 22,4 x 5 x 11,2 cm.\nEdad recomendada: desde 18 meses.\nNo requiere pilas.";
const old={MIN_RECOMMENDED_AGE:'18 años',MAX_RECOMMENDED_AGE:null,LENGTH:'22 cm',HEIGHT:'11 cm',COLOR:'Foto',GTIN:null};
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
 const exact=x=>x.id===ID&&String(x.seller_id)===first.seller&&x.site_id==='MLC'&&x.category_id===CATEGORY&&x.status==='active'&&x.condition==='new'&&x.catalog_listing===false&&x.catalog_product_id===null&&x.user_product_id===UP&&!x.variations?.length&&attrMap(x).get('SELLER_SKU')?.value_name===SKU&&attrMap(x).get('MODEL')?.value_name==='44220'&&String(attrMap(x).get('BRAND')?.value_name).toLowerCase()==='polarb';
 stage='exact';let before=await item();
 if(!exact(before)||!same(idsOf(before),originalIds))throw Error('identity mismatch');
 const sib=await get('/users/'+first.seller+'/items/search?user_product_id='+UP+'&limit=50');if(sib.paging?.total!==1||!same(sib.results,[ID]))throw Error('shared scope');
 const schema=await get('/categories/'+CATEGORY+'/attributes'),byId=new Map(schema.map(a=>[a.id,a]));
 for(const v of desired){const s=byId.get(v.id);if(!s||s.tags?.hidden||s.tags?.read_only||(attrMap(before).get(v.id)?.value_name??null)!==old[v.id])throw Error('attribute changed');if(['MIN_RECOMMENDED_AGE','MAX_RECOMMENDED_AGE','LENGTH','HEIGHT'].includes(v.id)&&!s.allowed_units?.some(u=>u.id===v.value_name.split(' ').at(-1)))throw Error('unit invalid');}
 const priorDesc=await get('/items/'+ID+'/description');if(priorDesc.plain_text!=='')throw Error('description changed');
 stage='normalize-photos';temp=mkdtempSync(join(tmpdir(),'polarb-44220-'));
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
 const excluded=desired.map(v=>v.id),baseEdits=desired.filter(v=>!['COLOR','GTIN'].includes(v.id));
 const verified=x=>desired.map(v=>({id:v.id,value:attrMap(x).get(v.id)?.value_name,ok:attrMap(x).get(v.id)?.value_name===v.value_name}));
 stage='verified-core';
 const r=await req('/items/'+ID,'PUT',{attributes:baseEdits});if(!r.ok||r.data?.id!==ID)throw Error('core rejected');let current=await item();console.log('CORE_RESULT',JSON.stringify({attrs:verified(current).filter(a=>baseEdits.some(b=>b.id===a.id)),protected_unchanged:same(protectedOf(before,excluded),protectedOf(current,excluded))}));
 if(!exact(current)||!same(protectedOf(before,excluded),protectedOf(current,excluded)))throw Error('protected fields changed');
 // Input fields with distinct validations are attempted separately so a rejection cannot discard the verified corrections.
 for(const v of desired.filter(v=>['COLOR','GTIN'].includes(v.id))){
  stage='attribute-'+v.id;const c=await item();if(!exact(c)||!same(protectedOf(before,excluded),protectedOf(c,excluded)))throw Error('concurrent change');await stable();const res=await req('/items/'+ID,'PUT',{attributes:[v]});const x=await item();console.log('OPTIONAL_RESULT',JSON.stringify({id:v.id,http:res.http,value:attrMap(x).get(v.id)?.value_name,protected_unchanged:same(protectedOf(before,excluded),protectedOf(x,excluded))}));if(!exact(x)||!same(protectedOf(before,excluded),protectedOf(x,excluded)))throw Error('protected fields changed');
 }
 stage='gallery';
 // Preserve the verified angled, unassembled, box and lifestyle photos, replace only the inferior front view.
 const gallery=[newIds[0],originalIds[0],originalIds[1],originalIds[3],newIds[1],newIds[2],originalIds[4]];
 if(newIds.length!==3)throw Error('upload count');
 current=await item();if(!exact(current)||!same(protectedOf(before,excluded),protectedOf(current,excluded))||!same(idsOf(current),originalIds))throw Error('gallery state changed');await stable();
 const g=await req('/items/'+ID,'PUT',{pictures:gallery.map(id=>({id}))});if(!g.ok||g.data?.id!==ID)throw Error('gallery rejected');
 const v=await item();console.log('GALLERY_RESULT',JSON.stringify({verified:same(idsOf(v),gallery),pictures:idsOf(v),protected_unchanged:same(protectedOf(before,excluded),protectedOf(v,excluded))}));if(!exact(v)||!same(protectedOf(before,excluded),protectedOf(v,excluded)))throw Error('protected fields changed');
 stage='description';const d=await get('/items/'+ID+'/description');if(d.plain_text===''){await stable();const r=await req('/items/'+ID+'/description?api_version=2','PUT',{plain_text:newDesc});console.log('DESC_RESULT',r.ok&&(await get('/items/'+ID+'/description')).plain_text===newDesc);}
 stage='title';const x=await item();if(x.sold_quantity===0&&/Juguete De Apilable/i.test(x.title)){await stable();const r=await req('/items/'+ID,'PUT',{title:'Arcoíris Apilable De Madera PolarB 44220 8 Piezas'});const q=await item();console.log('TITLE_RESULT',JSON.stringify({http:r.http,title:q.title}));}
 stage='final';await new Promise(r=>setTimeout(r,12000));const fin=await item(),perf=await get('/item/'+ID+'/performance'),fd=await get('/items/'+ID+'/description');
 const result={id:ID,title:fin.title,attributes:verified(fin),pictures:fin.pictures.map(p=>({id:p.id,max_size:p.max_size})),gallery_order:same(idsOf(fin),gallery),protected_unchanged:same(protectedOf(before,excluded),protectedOf(fin,excluded)),description_verified:fd.plain_text===newDesc,score:perf.score,calculated_at:perf.calculated_at};console.log('FINAL_READBACK',JSON.stringify(result));if(!result.protected_unchanged||!result.gallery_order||!result.description_verified||result.attributes.some(v=>!v.ok))process.exitCode=1;
}catch(e){console.log('STOPPED_STAGE',stage,'No further changes attempted.');process.exitCode=1;}finally{if(temp)rmSync(temp,{recursive:true,force:true});}
