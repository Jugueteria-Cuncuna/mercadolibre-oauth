import {cipher,relayClient} from '../oauth/seller.mjs';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const read=relayClient(), ID='MLC2396203035';
const publicKey="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA3542T4yhfZMh4lYusvWg\nYv1bRC34Gnda0V2eK9LtrrGgp26Cus6At9YCib+fGvj/UPxqL+e/1CR/8SV4qwyX\nTnkfeQssUAPPhoo3m4VM/PMEwospv+KmesgwjSoi4gbLOT2oEvXJTLkdaeqCI3Xq\nsd6ZXuD7IziqCuJdIW0fp5QeCdVBEeJravlYUQVtnuBkhG/mdMm1RLA47SS7wQ8J\nY07rydjf46GSJY42zVYMdkrvaolKffgQNIDHBuwwaV3c2wMBDJa79pXfSTcXp1Tu\nzKtPdFXY5gQnAsXO2UFYi5n3tuQG7EgK7MUydBOaEAEJ/ntTapT60jmnkAFJ+cmO\ndQIDAQAB\n-----END PUBLIC KEY-----\n";
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+15000||typeof grant.access_token!=='string')throw Error('connection not ready');
 async function get(path){const r=await fetch('https://api.mercadolibre.com'+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+grant.access_token}});return r.ok?{http:r.status,data:await r.json()}:{http:r.status};}
 const one=await get('/items/'+ID+'?include_internal_attributes=true');
 const i=one.data;
 if(one.http!==200||i.id!==ID||i.site_id!=='MLC'||String(i.seller_id)!==first.seller){console.log('ITEM_HTTP',one.http);throw Error('identity');}
 const [category,attrs,perf,desc]=await Promise.all([get('/categories/'+i.category_id),get('/categories/'+i.category_id+'/attributes'),get('/item/'+ID+'/performance'),get('/items/'+ID+'/description')]);
 const linked=i.user_product_id?await get('/users/'+first.seller+'/items/search?user_product_id='+encodeURIComponent(i.user_product_id)+'&limit=50'):null; const previous=await get('/item/MLC2250548347/performance'); const data={linked,previous,item:{id:i.id,title:i.title,category_id:i.category_id,sku:i.attributes?.find(a=>a.id==='SELLER_SKU')?.value_name||i.seller_custom_field,attributes:i.attributes?.map(x=>({id:x.id,name:x.name,value_id:x.value_id,value_name:x.value_name,values:x.values})),status:i.status,condition:i.condition,catalog_listing:i.catalog_listing,catalog_product_id:i.catalog_product_id,variations:i.variations?.map(v=>({id:v.id,attribute_combinations:v.attribute_combinations})),user_product_id:i.user_product_id,pictures:i.pictures?.map(x=>({id:x.id,secure_url:x.secure_url,max_size:x.max_size,size:x.size})),permalink:i.permalink},category:{http:category.http,path:category.data?.path_from_root,settings:category.data?.settings},schema:{http:attrs.http,attributes:attrs.data?.map(x=>({id:x.id,name:x.name,value_type:x.value_type,tags:x.tags,allowed_units:x.allowed_units,values:x.values?.slice(0,150)}))},quality:perf,description:{http:desc.http,text:desc.data?.plain_text}};
 const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope)throw Error('connection changed');
 const key=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);
 const ciphertext=Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(data)))),c.final()]);
 const payload=Buffer.from(JSON.stringify({key:publicEncrypt({key:publicKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key).toString('base64'),iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:ciphertext.toString('base64')})).toString('base64');
 const chunks=payload.match(/.{1,3000}/g);
 for(let n=0;n<chunks.length;n++)console.log('AUDIT_CHUNK '+n+'/'+chunks.length+' '+chunks[n]);
 console.log('READ_ONLY_COMPLETE');
}catch{console.log('Exact listing read stopped; no live data changed.');process.exitCode=1;}
