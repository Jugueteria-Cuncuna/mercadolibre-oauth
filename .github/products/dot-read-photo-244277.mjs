import {cipher,relayClient} from '../oauth/seller.mjs';
const read=relayClient();
try {
 const first=await read('read');
 const g=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(g.pending||g.expires<=Date.now()+15000||typeof g.access_token!=='string')throw Error('Connection not ready');
 const get=async path=>{const r=await fetch('https://api.mercadolibre.com'+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+g.access_token}});if(!r.ok)throw Error('GET HTTP '+r.status);return r.json()};
 const i=await get('/items/MLC2400640675');
 if(i.id!=='MLC2400640675'||String(i.seller_id)!==first.seller||i.site_id!=='MLC')throw Error('Unexpected listing');
 const after=await read('read');
 if(after.version!==first.version||after.envelope!==first.envelope)throw Error('Connection changed');
 const ids=i.pictures?.map(x=>x.id);
 if(!Array.isArray(ids)||!ids.every(x=>typeof x==='string'&&/^[0-9]+-ML[A-Z][0-9]+_[0-9]+$/.test(x)))throw Error('Invalid gallery');
 console.log('RESULT',['MLC2400640675','first_picture_id='+ids[0],'gallery_count='+ids.length,'matches='+String(ids[0]==='722863-MLC122557532658_122026')].join(' '));
} catch {console.log('Read-only gallery verification unavailable. No changes made.');process.exitCode=1}
