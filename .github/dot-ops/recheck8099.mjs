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
 const [p,m,d]=await Promise.all([get('/item/'+ID+'/performance'),get('/moderations/last_moderation/'+ID+'-ITM'),get('/items/'+ID+'/description')]);
 const out={status:i.status,sub_status:i.sub_status,tags:i.tags,attributes:i.attributes.filter(a=>['ALPHANUMERIC_MODEL','ESTIMATED_PLAYING_TIME','GAME_COMPONENTS','WITH_LIGHT','POWER_SUPPLY_TYPE','CELL_BATTERY_TYPE','INCLUDES_CELL_BATTERIES','GTIN'].includes(a.id)).map(a=>({id:a.id,value:a.value_name})),pictures:i.pictures.map(x=>({id:x.id,max_size:x.max_size})),performance:{http:p.http,score:p.data?.score,calculated_at:p.data?.calculated_at,objectives:p.data?.buckets?.flatMap(b=>b.variables?.map(v=>({key:v.key,score:v.score,status:v.status})))},moderation:m,description:d.data?.plain_text};
 const key=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(JSON.stringify(out)),c.final()]);
 const payload=Buffer.from(JSON.stringify({key:publicEncrypt({key:keyPem,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key).toString('base64'),iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')})).toString('base64');
 const chunks=payload.match(/.{1,3000}/g);for(let n=0;n<chunks.length;n++)console.log('AUDIT_CHUNK '+n+'/'+chunks.length+' '+chunks[n]);
 console.log('READ_ONLY_COMPLETE');
}catch{console.log('Exact listing read stopped.');process.exitCode=1;}