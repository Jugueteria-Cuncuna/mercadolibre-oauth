import {cipher} from '../oauth/seller.mjs';
import {createCipheriv,randomBytes,publicEncrypt} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
const edge='https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-standalone';
const api='https://api.mercadolibre.com';
const id='MLC3117628614';
let stage='identity';
const opts=()=>({redirect:'error',signal:AbortSignal.timeout(25000)});
async function load(url,params,optional=false){
  const response=await fetch(url,{...opts(),...params});
  console.log(stage+' HTTP '+response.status);
  if(!response.ok){if(optional)return null;throw Error();}
  return response.json();
}
try{
  const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  url.searchParams.set('audience',edge);
  const oidc=await load(url,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}});
  stage='read existing connection';
  const {seller,envelope}=await load(edge,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+oidc.value},body:JSON.stringify({op:'read'})});
  const grant=cipher(process.env.MELI_CLIENT_SECRET,seller).open(envelope);
  if(grant.pending||!(grant.expires>Date.now()+60000)||!grant.access_token)throw Error();
  const get=(path,optional=false)=>load(api+path,{method:'GET',headers:{Authorization:'Bearer '+grant.access_token}},optional);
  stage='seller check';
  const me=await get('/users/me');
  if(String(me.id)!==seller||me.site_id!=='MLC')throw Error();
  stage='listing';
  let item=await get('/items/'+id+'?include_attributes=all',true);
  if(!item)item=await get('/items/'+id);
  if(item.id!==id||item.site_id!=='MLC'||String(item.seller_id)!==seller)throw Error();
  const listing={};
  for(const field of ['id','site_id','title','family_name','category_id','catalog_product_id','user_product_id',
     'seller_custom_field','price','base_price','original_price','currency_id','initial_quantity','available_quantity',
     'sold_quantity','buying_mode','listing_type_id','condition','permalink','pictures','video_id','shipping',
     'attributes','variations','sale_terms','status','sub_status','warranty','catalog_listing','date_created','last_updated'])
    if(field in item)listing[field]=item[field];
  stage='description';
  const description=await get('/items/'+id+'/description',true);
  stage='category';
  const cat=/^MLC\d+$/.test(item.category_id)?await get('/categories/'+item.category_id,true):null;
  stage='encrypt result';
  const result={listing,description:description?.plain_text??null,category:cat?.path_from_root??null,fetched:new Date().toISOString()};
  const key=randomBytes(32),iv=randomBytes(12);
  const c=createCipheriv('aes-256-gcm',key,iv);
  const data=Buffer.concat([c.update(gzipSync(JSON.stringify(result))),c.final()]);
  const wrapped=publicEncrypt({key:readFileSync('.github/export/recipient.pem'),oaepHash:'sha256'},key);
  writeFileSync('listing.bin',Buffer.concat([wrapped,iv,c.getAuthTag(),data]),{mode:0o600});
  console.log('Listing verified. Encrypted export ready.');
}catch{
  console.log('::error::Read-only export failed during '+stage);
  process.exitCode=1;
}
