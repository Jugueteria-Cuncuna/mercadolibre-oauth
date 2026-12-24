import {cipher,relayClient} from '../oauth/seller.mjs';
const read=relayClient(),ID='MLC2237933747';try{
 const first=await read('read'),grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+30000||typeof grant.access_token!=='string')throw Error('connection unavailable');
 const get=async path=>{const r=await fetch('https://api.mercadolibre.com'+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+grant.access_token}});if(!r.ok)throw Error('read failed');return r.json()};
 const [i,p]=await Promise.all([get('/items/'+ID+'?include_internal_attributes=true'),get('/item/'+ID+'/performance')]);const a=new Map(i.attributes.map(a=>[a.id,a]));
 if(i.id!==ID||String(i.seller_id)!==first.seller||a.get('SELLER_SKU')?.value_name!=='18-244220')throw Error('identity mismatch');
 const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope)throw Error('connection changed');
 console.log('QUALITY_NOW',JSON.stringify({score:p.score,calculated_at:p.calculated_at,buckets:p.buckets.map(b=>({key:b.key,score:b.score,variables:b.variables.map(v=>({key:v.key,score:v.score,status:v.status,rules:v.rules.map(rr=>({key:rr.key,status:rr.status,progress:rr.progress,title:rr.wordings?.title}))}))})),item:{status:i.status,title:i.title,pictures:i.pictures.length,ean:a.get('GTIN')?.value_name,age:a.get('MIN_RECOMMENDED_AGE')?.value_name}}));
 console.log('READ_ONLY_COMPLETE');
}catch{console.log('READ_STOPPED');process.exitCode=1;}
