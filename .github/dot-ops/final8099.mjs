import {cipher,relayClient} from '../oauth/seller.mjs';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
const keyPem="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAsbsp3SLph+jA+BBtt3KH\nYJXi9mx72B+0Q1VQQ9a+Qm7ZH2BG+gJ38E1kd6KiwZjA0oES4hsccCc+rxxeat1I\nLmsI/sFJoH/OHhqIGH4+MpFK3KTfmE19Ty6XGk0R5wYIcUB20vY6vHJvf+BBGsG9\nUFJec6oe3EcR6DYXZDD/g2+EPN2qWQzS2V34Xz+Jir61YxXgKcjUuV5IT+VAelEy\n9RwJtfSszq+17CXTfzqgneRbA695jy3yUQeFJBx0pbr8d083ojCnjf0DlkI/VOLR\nmbWfp2s4upEVNNJpc6N7ILs/tNCX76nEuCnbTBOIPQ12a/V/4KWdepXkHg0Uutvu\nawIDAQAB\n-----END PUBLIC KEY-----\n";
const read=relayClient(),ID='MLC2400588099';
let stage='connect';try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+15000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 const get=async path=>{const r=await fetch('https://api.mercadolibre.com'+path,{headers:{Authorization:'Bearer '+grant.access_token},redirect:'error',signal:AbortSignal.timeout(20000)});return {http:r.status,data:await r.json().catch(()=>null)}};
 stage='item'; const one=await get('/items/'+ID+'?include_internal_attributes=true'),i=one.data;
 if(one.http!==200||i.id!==ID||String(i.seller_id)!==first.seller||i.attributes.find(a=>a.id==='SELLER_SKU')?.value_name!=='08-20400310')throw Error('identity');

 stage='moderation'; const a=i.attributes.find(a=>a.id==='GTIN')?.value_name;
 const moderation=await get('/moderations/last_moderation/'+ID+'-ITM');
 const gallery=i.pictures.map(p=>p.id);
 const expected=['738650-MLC124491106917_122026','868889-MLC124491750493_122026','940040-MLC122612425218_122026','878106-MLC122612425232_122026','618077-MLC124491253419_122026','765229-MLC124491340873_122026','796946-MLC124491691591_122026','712662-MLC124491721513_122026'];
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b), base=x=>({price:x.price,available_quantity:x.available_quantity,shipping:x.shipping,listing_type_id:x.listing_type_id,condition:x.condition,site_id:x.site_id,category_id:x.category_id,user_product_id:x.user_product_id,catalog_listing:x.catalog_listing,attributes:x.attributes.map(a=>[a.id,a.value_name]).sort()});
 if(i.status!=='under_review'||!i.sub_status.includes('waiting_for_patch')||i.user_product_id!=='MLCU5771167869'||i.catalog_listing!==false||a!=='5063439000220'||!eq(gallery,expected)||moderation.http!==200||!moderation.data.some(x=>x.name==='INCONSISTENCY_CHECK'&&x.evidences.some(e=>e.section_name==='title'&&(e.text_matched===i.title||e.text_matched==='Investiga El Fuego'&&String(i.family_name).toLowerCase()==='galt unlock science fire fire investiga el fuego'))&&x.evidences.some(e=>e.section_name==='pictures'&&e.text_matched===gallery[0])))throw Error('moderation preflight');
 stage='siblings'; const siblings=await get('/users/'+first.seller+'/items/search?user_product_id='+i.user_product_id+'&limit=50'); if(siblings.http!==200||siblings.data.paging.total!==1||!eq(siblings.data.results,[ID]))throw Error('linked items');
 const put=async(body)=>{const last=await read('read');if(last.version!==first.version||JSON.stringify(last.envelope)!==JSON.stringify(first.envelope)||grant.expires<=Date.now()+15000)throw Error('connection changed'); const r=await fetch('https://api.mercadolibre.com/items/'+ID,{method:'PUT',headers:{Authorization:'Bearer '+grant.access_token,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});const data=await r.json().catch(()=>null);return {http:r.status,error:data?.error,message:data?.message,causes:Array.isArray(data?.cause)?data.cause.map(c=>({code:c.code,message:c.message})):null};};
 stage='title'; let updates={};
 const desired='Galt Unlock Science Fire Fire Investiga El Fuego';
 if(String(i.family_name).toLowerCase()===desired.toLowerCase()){updates.title={already_saved:true};} else if(i.sold_quantity===0){updates.title=await put({family_name:desired});}
 else updates.title={skipped:'Existing sales or unknown sales count: title restriction'};
 await new Promise(r=>setTimeout(r,6000));
 stage='gallery-precheck'; const one2=await get('/items/'+ID+'?include_internal_attributes=true');if(one2.http!==200||one2.data.id!==ID||!eq(base(i),base(one2.data))||!eq(one2.data.pictures.map(p=>p.id),gallery))throw Error('pre-gallery changed fields');
 const desiredGallery=[expected[4],expected[2],expected[1],expected[3],expected[5],expected[6],expected[7]];
 // The flagged angled photo is removed; the official exact front-facing box image is used first.
 stage='gallery'; if(one2.data.status==='under_review'&&one2.data.sub_status.includes('waiting_for_patch')||one2.data.status==='active') updates.gallery=await put({pictures:desiredGallery.map(id=>({id}))});
 else updates.gallery={skipped:'Review status changed'};
 await new Promise(r=>setTimeout(r,10000));
 stage='readback'; const [final,m,p]=await Promise.all([get('/items/'+ID+'?include_internal_attributes=true'),get('/moderations/last_moderation/'+ID+'-ITM'),get('/item/'+ID+'/performance')]);const f=final.data;if(final.http!==200||f.id!==ID)throw Error('final read');
 const out={updates,title:f.title,family_name:f.family_name,status:f.status,sub_status:f.sub_status,pictures:f.pictures.map(x=>({id:x.id,max_size:x.max_size})),gallery_verified:eq(f.pictures.map(p=>p.id),desiredGallery),protected_unchanged:eq(base(i),base(f)),moderation:m,performance:{http:p.http,score:p.data?.score,calculated_at:p.data?.calculated_at}};
 const key=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(JSON.stringify(out)),c.final()]);
 const payload=Buffer.from(JSON.stringify({key:publicEncrypt({key:keyPem,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key).toString('base64'),iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')})).toString('base64');
 const chunks=payload.match(/.{1,3000}/g);for(let n=0;n<chunks.length;n++)console.log('AUDIT_CHUNK '+n+'/'+chunks.length+' '+chunks[n]);
 console.log('CORRECTION_READBACK_COMPLETE');
}catch(e){console.log('Stopped correction:', stage, e.name, ['moderation preflight','linked items','pre-gallery changed fields','final read','identity','connection changed','connection unavailable'].includes(e.message)?e.message:'verification failed');process.exitCode=1;}