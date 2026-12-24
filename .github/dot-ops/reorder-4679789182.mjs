import {cipher,relayClient} from '../oauth/seller.mjs';
const read=relayClient(),ID='MLC4679789182',rain='MLC2237933747',old=['760477-MLC122609778806_122026','934987-MLC122609485902_122026','612263-MLC122609661202_122026','821603-MLC124488428945_122026','832442-MLC124488626757_122026','734694-MLC122609749192_122026'],desired=[old[5],...old.slice(0,5)],rainPhotos=['797561-MLC122609319884_122026','803472-MLU77593693056_072024','894579-MLU77811973347_072024','891770-MLU77594779428_072024','679346-MLC122609348896_122026','995429-MLC122609906050_122026','935239-MLU77594470400_072024'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let stage='connection';
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+30000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 async function req(path,method='GET',body){if(method!=='GET'&&!(method==='PUT'&&path==='/items/'+ID))throw Error('write scope');const r=await fetch('https://api.mercadolibre.com'+path,{method,redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+grant.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=r.ok?await r.json():await r.json().catch(()=>null);if(!r.ok)console.log('HTTP',stage,r.status,JSON.stringify({error:data?.error,causes:data?.cause?.map(c=>({code:c.code,message:c.message}))}));return{http:r.status,data,ok:r.ok};}
 const get=async path=>{const r=await req(path);if(!r.ok)throw Error('read failed');return r.data};
 const item=id=>get('/items/'+id+'?include_internal_attributes=true'),a=x=>new Map(x.attributes.map(v=>[v.id,v])),pics=x=>x.pictures.map(p=>p.id);
 const protectedOf=x=>({title:x.title,price:x.price,stock:x.available_quantity,status:x.status,condition:x.condition,shipping:x.shipping,listing_type_id:x.listing_type_id,catalog:x.catalog_listing,catid:x.catalog_product_id,user_product_id:x.user_product_id,attrs:x.attributes.map(v=>[v.id,v.value_id,v.value_name]).sort((x,y)=>x[0].localeCompare(y[0]))});
 const stable=async()=>{const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+15000)throw Error('connection changed')};
 stage='rainbow-readback';
 const [r,p,d]=await Promise.all([item(rain),get('/item/'+rain+'/performance'),get('/items/'+rain+'/description')]);
 if(r.id!==rain||String(r.seller_id)!==first.seller||a(r).get('SELLER_SKU')?.value_name!=='18-244220')throw Error('other identity mismatch');
 const ar=a(r);
 const rattrs=['MIN_RECOMMENDED_AGE','MAX_RECOMMENDED_AGE','LENGTH','WIDTH','HEIGHT','COLOR','GTIN'].map(id=>({id,value:ar.get(id)?.value_name}));
 const age=ar.get('MIN_RECOMMENDED_AGE')?.value_name;
 console.log('RAINBOW_VERIFIED',JSON.stringify({id:rain,title:r.title,status:r.status,catalog:r.catalog_listing,attributes:rattrs,age_correct:age==='1.5 años'||age==='18 meses',gallery_order:same(pics(r),rainPhotos),pictures:pics(r),description_present:d.plain_text?.includes('22,4 x 5 x 11,2 cm'),score:p.score,calculated_at:p.calculated_at}));
 stage='halilit-preflight';
 const x=await item(ID),at=a(x);if(x.id!==ID||String(x.seller_id)!==first.seller||x.site_id!=='MLC'||x.category_id!=='MLC176272'||x.status!=='active'||x.condition!=='new'||x.catalog_listing!==false||x.catalog_product_id!==null||x.user_product_id!=='MLCU5887813374'||x.variations?.length||at.get('SELLER_SKU')?.value_name!=='12-635925'||at.get('MODEL')?.value_name!=='MP358'||at.get('GTIN')?.value_name!=='7290017267449')throw Error('identity changed');
 const ss=await get('/users/'+first.seller+'/items/search?user_product_id=MLCU5887813374&limit=50');if(ss.paging?.total!==1||!same(ss.results,[ID]))throw Error('scope changed');
 const desc=await get('/items/'+ID+'/description');if(!desc.plain_text?.includes('Incluye 1 sonajero'))throw Error('unit description changed');
 if(!same(pics(x),old)&&!same(pics(x),desired))throw Error('gallery changed');
 stage='reorder';
 if(!same(pics(x),desired)){await stable();const z=await req('/items/'+ID,'PUT',{pictures:desired.map(id=>({id}))});if(!z.ok||z.data?.id!==ID)throw Error('reorder rejected')}
 stage='verify';
 await new Promise(r=>setTimeout(r,12000));const f=await item(ID),fd=await get('/items/'+ID+'/description'),fp=await get('/item/'+ID+'/performance');const result={id:ID,primary:pics(f)[0],gallery_order:same(pics(f),desired),pictures:pics(f),protected_unchanged:same(protectedOf(x),protectedOf(f)),description_unchanged:desc.plain_text===fd.plain_text,score:fp.score,calculated_at:fp.calculated_at};console.log('HALILIT_VERIFIED',JSON.stringify(result));if(!result.gallery_order||!result.protected_unchanged||!result.description_unchanged)process.exitCode=1;
}catch{console.log('STOPPED_STAGE',stage);process.exitCode=1;}
