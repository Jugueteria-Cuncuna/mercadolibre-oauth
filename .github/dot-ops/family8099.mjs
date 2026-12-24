import {cipher,relayClient} from '../oauth/seller.mjs';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
const keyPem="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAsbsp3SLph+jA+BBtt3KH\nYJXi9mx72B+0Q1VQQ9a+Qm7ZH2BG+gJ38E1kd6KiwZjA0oES4hsccCc+rxxeat1I\nLmsI/sFJoH/OHhqIGH4+MpFK3KTfmE19Ty6XGk0R5wYIcUB20vY6vHJvf+BBGsG9\nUFJec6oe3EcR6DYXZDD/g2+EPN2qWQzS2V34Xz+Jir61YxXgKcjUuV5IT+VAelEy\n9RwJtfSszq+17CXTfzqgneRbA695jy3yUQeFJBx0pbr8d083ojCnjf0DlkI/VOLR\nmbWfp2s4upEVNNJpc6N7ILs/tNCX76nEuCnbTBOIPQ12a/V/4KWdepXkHg0Uutvu\nawIDAQAB\n-----END PUBLIC KEY-----\n";
const read=relayClient(),ID='MLC2400588099';
try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+15000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 const get=async path=>{const r=await fetch('https://api.mercadolibre.com'+path,{headers:{Authorization:'Bearer '+grant.access_token},redirect:'error',signal:AbortSignal.timeout(20000)});return {http:r.status,data:await r.json().catch(()=>null)}};
 const one=await get('/items/'+ID+'?include_internal_attributes=true'),i=one.data;
 if(one.http!==200||i.id!==ID||String(i.seller_id)!==first.seller||i.attributes.find(a=>a.id==='SELLER_SKU')?.value_name!=='08-20400310')throw Error('identity');

 const UP='MLCU5771167869', target='Galt Unlock Science Fire Fire Investiga El Fuego', expected='618077-MLC124491253419_122026';
 const pre=await get('/moderations/last_moderation/'+ID+'-ITM');
 const u=await get('/user-products/'+UP);
 const family=u.data?.family_id;let outcome={skipped:'Family identity or moderation could not be verified',up_http:u.http};
 if(one.http===200&&i.status==='under_review'&&i.sub_status?.includes('waiting_for_patch')&&i.user_product_id===UP&&i.sold_quantity===0&&i.catalog_listing===false&&i.attributes.find(a=>a.id==='GTIN')?.value_name==='5063439000220'&&i.pictures?.[0]?.id===expected&&pre.http===200&&pre.data?.some(x=>x.name==='INCONSISTENCY_CHECK')&&u.http===200&&u.data?.id===UP&&/^[0-9]+$/.test(String(family))){
   const [members,sibling,fam]=await Promise.all([get('/sites/MLC/user-products-families/'+family),get('/users/'+first.seller+'/items/search?user_product_id='+UP+'&limit=50'),get('/user-products-families/'+family)]);
   outcome={skipped:'Family not exclusively the requested listing',members_http:members.http,siblings_http:sibling.http,family_http:fam.http,members:members.data?.user_products_ids?.length,items:sibling.data?.paging?.total};
   const exact=members.http===200&&String(members.data.user_id)===first.seller&&members.data.user_products_ids?.length===1&&members.data.user_products_ids[0]===UP&&sibling.http===200&&sibling.data.paging?.total===1&&sibling.data.results?.[0]===ID&&fam.http===200&&String(fam.data?.family_id??fam.data?.id)===String(family)&&String(fam.data.family_name).toLowerCase()==='investiga el fuego';
   if(exact){const latest=await get('/items/'+ID+'?include_internal_attributes=true'); const conn=await read('read');
    if(latest.http===200&&latest.data.id===ID&&latest.data.user_product_id===UP&&latest.data.sold_quantity===0&&latest.data.title===i.title&&latest.data.status===i.status&&conn.version===first.version&&JSON.stringify(conn.envelope)===JSON.stringify(first.envelope)){
     const rr=await fetch('https://api.mercadolibre.com/user-products-families/'+family,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+grant.access_token,'Content-Type':'application/json'},body:JSON.stringify({family_name:target})});const dd=await rr.json().catch(()=>null);outcome={http:rr.status,error:dd?.error,message:dd?.message,accepted:rr.ok};await new Promise(r=>setTimeout(r,15000));
    }else outcome={skipped:'Listing or authorization changed'};
   }
 }
 const [f,m,p]=await Promise.all([get('/items/'+ID+'?include_internal_attributes=true'),get('/moderations/last_moderation/'+ID+'-ITM'),get('/item/'+ID+'/performance')]);
 const x=f.data;const stableFields=y=>({sku:y.attributes?.find(a=>a.id==='SELLER_SKU')?.value_name,price:y.price,quantity:y.available_quantity,shipping:y.shipping,listing_type:y.listing_type_id,category:y.category_id,pictures:y.pictures?.map(z=>z.id),attrs:y.attributes?.map(a=>[a.id,a.value_name]).sort()});
 const out={outcome,title:x?.title,family_name:x?.family_name,status:x?.status,sub_status:x?.sub_status,protected_unchanged:f.http===200&&JSON.stringify(stableFields(i))===JSON.stringify(stableFields(x)),moderation:m,performance:{http:p.http,score:p.data?.score,calculated_at:p.data?.calculated_at}};
 const key=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(JSON.stringify(out)),c.final()]);
 const payload=Buffer.from(JSON.stringify({key:publicEncrypt({key:keyPem,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key).toString('base64'),iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')})).toString('base64');
 const chunks=payload.match(/.{1,3000}/g);for(let n=0;n<chunks.length;n++)console.log('AUDIT_CHUNK '+n+'/'+chunks.length+' '+chunks[n]);
 console.log('FAMILY_CORRECTION_READBACK');
}catch{console.log('Exact listing read stopped.');process.exitCode=1;}