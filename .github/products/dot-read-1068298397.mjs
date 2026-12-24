import {cipher,relayClient} from '../oauth/seller.mjs';
const read=relayClient();
try {
 const first=await read('read'); const g=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(g.pending||g.expires<=Date.now()+15000||typeof g.access_token!=='string')throw Error('Connection not ready');
 const get=async path=>{const r=await fetch('https://api.mercadolibre.com'+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+g.access_token}}); if(!r.ok)return {http:r.status}; return {http:r.status,data:await r.json()}};
 const one=await get('/items/MLC1068298397');const i=one.data;
 if(one.http!==200||i.id!=='MLC1068298397'||String(i.seller_id)!==first.seller||i.site_id!=='MLC')throw Error('Unexpected listing');
 const sku=i.attributes?.find(a=>a.id==='SELLER_SKU')?.value_name||i.seller_custom_field;
 if(sku!=='08-841408')throw Error('SKU mismatch');
 const a=i.attributes?.filter(x=>x.id!=='SELLER_SKU').map(x=>({id:x.id,name:x.name,value_id:x.value_id,value_name:x.value_name}));
 console.log('ITEM',JSON.stringify({id:i.id,title:i.title,category:i.category_id,attributes:a,status:i.status,catalog_listing:i.catalog_listing,variations_count:i.variations?.length||0}));
 const attrs=await get('/categories/'+i.category_id+'/attributes');
 if(attrs.http!==200)console.log('ATTRIBUTES_HTTP',attrs.http);
 else console.log('SCHEMA',JSON.stringify(attrs.data.filter(x=>/SEAT|FRAME|SWING|AGE|WEIGHT|MODEL|GTIN|LENGTH|HEIGHT|WIDTH|SUPPORT|MATERIAL|PORTICO/i.test(x.id+' '+x.name)).map(x=>({id:x.id,name:x.name,value_type:x.value_type,tags:x.tags,allowed_units:x.allowed_units,values:x.values?.slice(0,40)}))));
 const perf=await get('/item/'+i.id+'/performance');
 console.log('QUALITY',JSON.stringify({http:perf.http,score:perf.data?.score,level:perf.data?.level,status:perf.data?.status}));
 const after=await read('read');if(after.version!==first.version||after.envelope!==first.envelope)throw Error('Connection changed');
} catch {console.log('Read-only exact listing audit stopped. No changes made.');process.exitCode=1;}
