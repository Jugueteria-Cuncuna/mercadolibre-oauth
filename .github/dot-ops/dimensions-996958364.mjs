import {cipher,relayClient} from '../oauth/seller.mjs';
const read=relayClient(),ID='MLC996958364',other='MLC4559714562',up='MLCU84029939',cat='MLC34384443';
const changes=[{id:'LENGTH',value_name:'30 cm'},{id:'WIDTH',value_name:'22.5 cm'},{id:'HEIGHT',value_name:'1 cm'}],old={LENGTH:'300 cm',WIDTH:'1 cm',HEIGHT:'22.5 cm'};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+30000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 async function req(path,method='GET',body){if(method!=='GET'&&!(method==='PUT'&&path==='/items/'+ID))throw Error('scope');const r=await fetch('https://api.mercadolibre.com'+path,{method,redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+grant.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {http:r.status,data:await r.json().catch(()=>null)};}
 const get=async path=>{const r=await req(path);if(r.http!==200)throw Error('read failed');return r.data};
 const item=id=>get('/items/'+id+'?include_internal_attributes=true');const a=x=>new Map(x.attributes?.map(a=>[a.id,a]));
 const protectedOf=(x,ex=[])=>({id:x.id,title:x.title,price:x.price,stock:x.available_quantity,status:x.status,condition:x.condition,shipping:x.shipping,listing_type_id:x.listing_type_id,cat:x.catalog_product_id,catalog:x.catalog_listing,user_product_id:x.user_product_id,sku:a(x).get('SELLER_SKU')?.value_name,gtin:a(x).get('GTIN')?.value_name,attrs:x.attributes.filter(v=>!ex.includes(v.id)).map(v=>[v.id,v.value_name,v.value_id]).sort((x,y)=>x[0].localeCompare(y[0])),pictures:x.pictures.map(p=>p.id)});
 const check=x=>x.site_id==='MLC'&&String(x.seller_id)===first.seller&&x.user_product_id===up&&x.catalog_product_id===cat&&x.category_id==='MLC175991'&&x.status==='active'&&x.condition==='new'&&!x.variations?.length&&a(x).get('SELLER_SKU')?.value_name==='18-250197'&&a(x).get('GTIN')?.value_name==='6934510501976';
 const [before,linked,schema,scope]=await Promise.all([item(ID),item(other),get('/categories/MLC175991/attributes'),get('/users/'+first.seller+'/items/search?user_product_id='+up+'&limit=50')]);
 if(!check(before)||!check(linked)||before.catalog_listing!==false||linked.catalog_listing!==true||scope.paging?.total!==2||!same([...scope.results].sort(),[ID,other].sort()))throw Error('identity');
 for(const v of changes){const x=a(before).get(v.id),l=a(linked).get(v.id),s=schema.find(x=>x.id===v.id);if(x?.value_name!==old[v.id]||l?.value_name!==v.value_name||s?.value_type!=='number_unit'||s.tags?.read_only||s.tags?.hidden||!s.allowed_units?.some(u=>u.id==='cm'))throw Error('unexpected dimension');}
 const d=await read('read');if(d.version!==first.version||d.envelope!==first.envelope)throw Error('connection changed');
 const ww=await req('/items/'+ID,'PUT',{attributes:changes});if(ww.http!==200||ww.data?.id!==ID){console.log('DIMENSION_REJECTED',ww.http,JSON.stringify(ww.data?.cause?.map(c=>({code:c.code,message:c.message}))));throw Error('rejected');}
 const verify=async()=>{const [x,y,p]=await Promise.all([item(ID),item(other),get('/item/'+ID+'/performance')]);const result={id:ID,dimensions:changes.map(v=>({id:v.id,actual:a(x).get(v.id)?.value_name,ok:a(x).get(v.id)?.value_name===v.value_name})),protected_unchanged:same(protectedOf(before,changes.map(v=>v.id)),protectedOf(x,changes.map(v=>v.id))),linked_unchanged:same(protectedOf(linked),protectedOf(y)),score:p.score};console.log('DIMENSION_VERIFIED',JSON.stringify(result));return result.dimensions.every(v=>v.ok)&&result.protected_unchanged&&result.linked_unchanged;};
 if(!await verify())throw Error('verification incomplete');
 await new Promise(r=>setTimeout(r,10000));if(!await verify())throw Error('delayed verification incomplete');
}catch{console.log('DIMENSION_STOPPED');process.exitCode=1;}
