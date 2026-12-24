import {cipher,relayClient} from '../oauth/seller.mjs';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const keyPem="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwzO+x+gKPcEtgD6epD7N\nZctzIJLLHY562BAidaEFRjvVCZusmdqc22lJ0/CUH3e6IXuIbDMD0Cblrrb9lKSC\nlu7NrE5RLUo70jOh9DC1ZehB+587VejX3ow17zrldE/CXw5Sa4g9g3jkXeOlPT1r\nL8cVz82wR6iVmyxZyR7IfMrwsrpLCC/ZeYAv8iv0/nOaXCCP/LaQLJrchYFlEHpy\n8IDG+V/7DBBW4HoIiz6lr8nSFDgdskTtSjJ1Uj9DOPob1enISC7IGQPUlvBpl+1j\nN9JZJaVjQCrxqrBqkr936AKWTZRsEcvdwBG8PdpjHWcC9lVMvq+PA5/0ILBZTwTl\nkwIDAQAB\n-----END PUBLIC KEY-----\n";
const read=relayClient(),ID='MLC2417359141';
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+15000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 const get=async path=>{const r=await fetch('https://api.mercadolibre.com'+path,{headers:{Authorization:'Bearer '+grant.access_token},redirect:'error',signal:AbortSignal.timeout(20000)});return {http:r.status,data:await r.json().catch(()=>null)}};
 const one=await get('/items/'+ID+'?include_internal_attributes=true'),i=one.data;
 if(one.http!==200||i.id!==ID||String(i.seller_id)!==first.seller)throw Error('identity');
 const [p,d,s,u,m]=await Promise.all([get('/item/'+ID+'/performance'),get('/items/'+ID+'/description'),get('/categories/'+i.category_id+'/attributes'),i.user_product_id?get('/user-products/'+i.user_product_id):null,i.status==='under_review'?get('/moderations/last_moderation/'+ID+'-ITM'):null]);
 const linked=i.user_product_id?await get('/users/'+first.seller+'/items/search?user_product_id='+i.user_product_id+'&limit=50'):null;
 const family=u?.data?.family_id?await get('/sites/MLC/user-products-families/'+u.data.family_id):null;
 const out={item:{id:i.id,title:i.title,family_name:i.family_name,category:i.category_id,user_product_id:i.user_product_id,catalog_listing:i.catalog_listing,catalog_product_id:i.catalog_product_id,status:i.status,condition:i.condition,sub_status:i.sub_status,sold_quantity:i.sold_quantity,variations:i.variations?.length,attributes:i.attributes.map(a=>({id:a.id,v:a.value_name,value_id:a.value_id})),pictures:i.pictures.map(x=>({id:x.id,max_size:x.max_size,url:x.secure_url}))},performance:{http:p.http,score:p.data?.score,calculated_at:p.data?.calculated_at,objectives:p.data?.buckets?.flatMap(b=>b.variables?.map(v=>({key:v.key,score:v.score,status:v.status})))},moderation:m,description:d.data?.plain_text,schema:s.data?.map(a=>({id:a.id,kind:a.value_type,tags:a.tags,values:a.values?.slice(0,100),allowed_units:a.allowed_units})),family:{http:family?.http,ids:family?.data?.user_products_ids,id:u?.data?.family_id},linked:{http:linked?.http,count:linked?.data?.paging?.total,ids:linked?.data?.results}};
 const key=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(out)))),c.final()]);
 const payload=Buffer.from(JSON.stringify({key:publicEncrypt({key:keyPem,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key).toString('base64'),iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')})).toString('base64');
 const chunks=payload.match(/.{1,3000}/g);for(let n=0;n<chunks.length;n++)console.log('AUDIT_CHUNK '+n+'/'+chunks.length+' '+chunks[n]);
 console.log('READ_ONLY_COMPLETE');
}catch{console.log('Exact listing read stopped.');process.exitCode=1;}