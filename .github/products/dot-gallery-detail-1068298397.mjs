import {cipher,relayClient} from '../oauth/seller.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const read=relayClient();
const ID='MLC1068298397', SKU='08-841408', EAN='4006149414087', CATEGORY='MLC11236';
// Exact original John 41408G images, manually inspected; fixed hashes prevent source substitution.
const photos=[['seat-detail','https://www.toys-shop.gr/161383/paidiki-kounia-diskos-3-chromata.jpg','584074079b121b1f5030a85ee036bfa3dd0c4ae39fb183550e013f08e9480a22']];
const expected=['640451-MLC124485383469_122026','858730-MLC122607089572_122026','922289-MLC124486226953_122026','613623-MLC124485820991_122026'];
const idPattern=/^[a-zA-Z0-9_-]{1,100}$/;
const equal=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const sha=x=>createHash('sha256').update(x).digest('hex');
const temp=mkdtempSync(join(tmpdir(),'john-gallery-'));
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
  execFileSync(im,[input,'-auto-orient','-colorspace','sRGB','-crop','840x840+560+117','+repage','-resize','1120x1120','-background','white','-gravity','center','-extent','1200x1200','-unsharp','0x0.55+0.40+0.02','-strip','-sampling-factor','4:4:4','-quality','94',out],{timeout:15000,stdio:'ignore'});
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
 console.log('IDENTITY',JSON.stringify({item:before.id===ID,owner:String(before.seller_id)===first.seller,site:before.site_id,category:before.category_id,status:before.status,condition:before.condition,catalog_listing:before.catalog_listing,variations:before.variations?.length??0,sku:(attrs.get('SELLER_SKU')?.value_name||before.seller_custom_field)===SKU,ean:attrs.get('GTIN')?.value_name===EAN,color:attrs.get('COLOR')?.value_name,capacity:attrs.get('MAX_WEIGHT_SUPPORTED')?.value_name,pictures:before.pictures?.map(p=>({id:p.id,max_size:p.max_size}))}));
 if(before.id!==ID||String(before.seller_id)!==first.seller||before.site_id!=='MLC'||before.category_id!==CATEGORY||before.status!=='active'||before.condition!=='new'||before.catalog_listing!==false||before.variations?.length||
 (attrs.get('SELLER_SKU')?.value_name||before.seller_custom_field)!==SKU||attrs.get('GTIN')?.value_name!==EAN||attrs.get('COLOR')?.value_name!=='Verde')throw Error('identity mismatch');
 stage='sibling-check';
 if(before.user_product_id){
  const siblings=await get('/users/'+first.seller+'/items/search?user_product_id='+encodeURIComponent(before.user_product_id)+'&limit=50');
  if(siblings.paging?.total!==1||siblings.results?.length!==1||siblings.results[0]!==ID)throw Error('shared product');
 }
 stage='existing-gallery';
 const prior=before.pictures?.map(x=>x.id)||[];
 if((!equal([...prior].sort(),[...expected].sort())&&!equal([...prior].sort(),[expected[0],expected[2],expected[3]].sort()))||prior.some(x=>!idPattern.test(x)))throw Error('invalid existing gallery');
 stage='category';
 const category=await get('/categories/'+CATEGORY);
 if(Number(category.settings?.max_pictures_per_item??0)<expected.length)throw Error('category photo limit');
 const protectedFields=x=>({title:x.title,price:x.price,currency_id:x.currency_id,available_quantity:x.available_quantity,status:x.status,category_id:x.category_id,seller_id:x.seller_id,shipping:x.shipping,listing_type_id:x.listing_type_id,condition:x.condition,variations:x.variations,user_product_id:x.user_product_id,attributes:(x.attributes??[]).map(a=>[a.id,a.value_id,a.value_name]).sort((a,b)=>a[0].localeCompare(b[0]))});
 console.log('PRIOR_GALLERY',JSON.stringify(prior));
 // Replace only the single low-width photo from the previously verified gallery.
 for(const [name,img] of output){
  stage='upload-'+name;
  const body=new FormData();body.append('file',new Blob([img],{type:'image/jpeg'}),name+'.jpg');
  const r=await fetch('https://api.mercadolibre.com/pictures/items/upload',{method:'POST',headers:auth,body,redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!r.ok){console.log('UPLOAD_HTTP',name,r.status);throw Error('upload rejected');}
  const result=await r.json();
  if(typeof result.id!=='string'||!idPattern.test(result.id)||expected.includes(result.id)||!/^\d+x\d+$/.test(result.max_size)||result.max_size.split('x').some(x=>Number(x)<500))throw Error('invalid upload ID');
  console.log('UPLOADED',name,result.id,JSON.stringify(result.max_size??null));
  ids.push(result.id);
 }
 stage='preflight';
 const current=await item();if(!equal(protectedFields(before),protectedFields(current))||!equal(prior,current.pictures?.map(x=>x.id)))throw Error('concurrent listing change');
 const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+30000)throw Error('connection changed');
 if(ids.length!==1)throw Error('incomplete gallery');
 ids.splice(0,1,expected[0],ids[0],expected[2],expected[3]);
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
  console.log('RESULT',JSON.stringify({verified,protected_unchanged:protectedUnchanged,pictures:after.pictures?.map(x=>({id:x.id,secure_url:x.secure_url,size:x.max_size??x.size}))}));
  if(!verified||!protectedUnchanged)process.exitCode=1;
  else {await new Promise(r=>setTimeout(r,20000));const delayed=await item();console.log('DELAYED_GALLERY',JSON.stringify({ids:delayed.pictures?.map(x=>x.id),order:equal(ids,delayed.pictures?.map(x=>x.id)),protected_unchanged:equal(protectedFields(before),protectedFields(delayed))}));}
 }
 try{const p=await get('/item/'+ID+'/performance');console.log('QUALITY',JSON.stringify({score:p.score,level:p.level}));}catch{}
} catch(e) {console.log('STOPPED_STAGE',stage,'code',typeof e?.code==='string'&&/^[A-Z0-9_]{1,32}$/.test(e.code)?e.code:Number.isInteger(e?.status)?e.status:'unknown');console.log('Gallery operation stopped; verify authoritative listing state before retrying.');process.exitCode=1;}
finally{rmSync(temp,{recursive:true,force:true});}
