import {cipher,relayClient} from '../oauth/seller.mjs';
const read=relayClient(),ids=['MLC4559714562','MLC996958364'],up='MLCU84029939',catId='MLC34384443';
const expected=['654358-MLC124487566579_122026','983321-MLC124487830187_122026','868176-MLC122608824070_122026','948462-MLC124488180627_122026','886449-MLC124487743625_122026'];
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+30000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 async function get(path){const r=await fetch('https://api.mercadolibre.com'+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+grant.access_token}});return {http:r.status,data:r.ok?await r.json():null};}
 const fields=['MODEL','MIN_RECOMMENDED_AGE','MAX_RECOMMENDED_AGE','RECOMMENDED_AGE_GROUP','PIECES_NUMBER','LENGTH','WIDTH','HEIGHT'];
 const attrs=x=>Object.fromEntries((x.attributes??[]).filter(a=>fields.includes(a.id)).map(a=>[a.id,a.value_name??a.values?.[0]?.name]));
 const [scope,cat,...rows]=await Promise.all([get('/users/'+first.seller+'/items/search?user_product_id='+up+'&limit=50'),get('/products/'+catId),...ids.map(async id=>{const [i,p,d]=await Promise.all([get('/items/'+id+'?include_internal_attributes=true'),get('/item/'+id+'/performance'),get('/items/'+id+'/description')]);const x=i.data,a=new Map(x?.attributes?.map(a=>[a.id,a]));if(i.http!==200||x.id!==id||String(x.seller_id)!==first.seller||x.user_product_id!==up||(a.get('SELLER_SKU')?.value_name||x.seller_custom_field)!=='18-250197'||a.get('GTIN')?.value_name!=='6934510501976')throw Error('identity mismatch');return {id,status:x.status,catalog:x.catalog_listing,catalog_product:x.catalog_product_id,attributes:attrs(x),pictures:x.pictures?.map(v=>({id:v.id,dimensions:v.max_size})),gallery_matches:JSON.stringify(x.pictures?.map(v=>v.id))===JSON.stringify(expected),description_http:d.http,description_present:!!d.data?.plain_text,score:p.data?.score,calculated_at:p.data?.calculated_at,pending:p.data?.buckets?.flatMap(b=>b.variables??[]).filter(v=>v.status==='PENDING').map(v=>({key:v.key,score:v.score,title:v.title}))}})]);
 if(scope.http!==200||scope.data?.paging?.total!==2||JSON.stringify([...scope.data.results].sort())!==JSON.stringify([...ids].sort())||cat.http!==200||cat.data.id!==catId)throw Error('scope mismatch');
 const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope)throw Error('connection changed');
 for(const r of rows)console.log('VERIFIED_ITEM',JSON.stringify(r));
 console.log('VERIFIED_CATALOG',JSON.stringify({id:catId,status:cat.data.status,attributes:attrs(cat.data),pictures:cat.data.pictures?.map(p=>p.id)}));
 console.log('READ_ONLY_COMPLETE');
}catch{console.log('Verification stopped; no live changes.');process.exitCode=1;}
