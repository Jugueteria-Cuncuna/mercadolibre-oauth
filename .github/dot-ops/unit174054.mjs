import {cipher,relayClient} from '../oauth/seller.mjs';
const env=process.env, api='https://api.mercadolibre.com';
const assert=(x)=>{if(!x)throw Error('guard')};
const target='17-4054',norm=x=>typeof x==='string'&&x.replace(/[-\s]/g,'')==='174054';
function sku(o){const vals=[...(o.attributes||[]).filter(a=>a.id==='SELLER_SKU').map(a=>a.value_name),o.seller_custom_field].filter(Boolean);return vals.length>0&&vals.every(norm)}
async function main(){
 assert(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const relay=relayClient(), initial=await relay('read'), {seller,envelope}=initial,grant=cipher(env.MELI_CLIENT_SECRET,seller).open(envelope);
 assert(!grant.pending&&grant.access_token&&grant.expires>Date.now()+60000);
 async function req(path){assert(grant.expires>Date.now()+15000);const r=await fetch(api+path,{headers:{Authorization:'Bearer '+grant.access_token},redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok){const e=Error('http');e.status=r.status;throw e}return r.json()}
 const me=await req('/users/me');assert(String(me.id)===seller&&me.site_id==='MLC');
 const ids=new Set();
 for(const f of ['seller_sku','sku'])for(const val of ['17-4054','174054']){
  const d=await req('/users/'+seller+'/items/search?'+f+'='+encodeURIComponent(val)+'&limit=50');assert(Array.isArray(d.results)&&d.paging?.total===d.results.length);d.results.forEach(id=>{assert(/^MLC\d+$/.test(id));ids.add(id)})
 }
 let count=0;
 for(const id of ids){const a=await req('/items/'+id+'?include_internal_attributes=true');assert(a.id===id&&String(a.seller_id)===seller&&a.site_id==='MLC');
  if(!sku(a)&&!a.variations?.some(sku))continue;count++;
  const d=await req('/items/'+id+'/description').catch(e=>{if(e.status===404)return {};throw e})
  const attrs=(a.attributes||[]).filter(x=>!/SELLER_SKU|GTIN|EAN|UPC|INTERNAL/i.test(x.id));
  const fields=await req('/categories/'+a.category_id+'/attributes');
  const relevant=fields.filter(x=>/pack|unit|quantity|piece|cantidad|unidad|pieza|formato/i.test(x.id+' '+x.name));
  console.log('PUBLIC_CONTENT '+JSON.stringify({id:a.id,title:a.title,family_name:a.family_name,category:a.category_id,status:a.status,catalog_listing:a.catalog_listing,catalog_product_id:a.catalog_product_id,user_product_id:a.user_product_id,attrs,pictures:a.pictures,description:d.plain_text,variations:(a.variations||[]).map(v=>({id:v.id,attribute_combinations:v.attribute_combinations,matched:sku(v)})),relevant}))
 }
 console.log('MATCH_COUNT '+count);
}
try{await main()}catch(e){console.log('AUDIT_FAILED '+(e.status||e.name));process.exitCode=1}
