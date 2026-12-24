import {cipher,relayClient} from '../oauth/seller.mjs';
const read=relayClient();
const ID='MLC1068298397', SKU='08-841408', CATEGORY='MLC11236', EAN='4006149414087';
const desired=[
 {id:'SEAT_LENGTH',value_name:'28 cm'}, {id:'SEAT_WIDTH',value_name:'28 cm'}, {id:'SEAT_HEIGHT',value_name:'5 cm'},
 {id:'PLAYGROUND_SWING_FRAME_LENGTH',value_id:'-1',value_name:null},
 {id:'PLAYGROUND_SWING_FRAME_WIDTH',value_id:'-1',value_name:null},
 {id:'PLAYGROUND_SWING_FRAME_HEIGHT',value_id:'-1',value_name:null},
 {id:'RECOMMENDED_AGE_GROUP',value_id:'28417227'}
];
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
try {
 const first=await read('read');const grant=cipher(process.env.MELI_CLIENT_SECRET,first.seller).open(first.envelope);
 if(grant.pending||grant.expires<=Date.now()+60000||typeof grant.access_token!=='string')throw Error('Connection not ready');
 async function request(path,method='GET',body){
  if(method!=='GET' && !(method==='PUT'&&path==='/items/'+ID&&Object.keys(body).length===1&&Array.isArray(body.attributes)&&body.attributes.every(x=>desired.some(y=>equal(y,x)))))throw Error('Write scope denied');
  const r=await fetch('https://api.mercadolibre.com'+path,{method,redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+grant.access_token,...(method==='PUT'?{'Content-Type':'application/json'}:{})},...(method==='PUT'?{body:JSON.stringify(body)}:{})});
  if(!r.ok){console.log('HTTP',method,r.status);throw Error('API request rejected')}
  return r.json();
 }
 const get=()=>request('/items/'+ID+'?include_internal_attributes=true');
 const i=await get(), map=x=>new Map((x.attributes??[]).map(a=>[a.id,a]));
 const a=map(i);const sku=a.get('SELLER_SKU')?.value_name||i.seller_custom_field;
 if(i.id!==ID||String(i.seller_id)!==first.seller||i.category_id!==CATEGORY||i.site_id!=='MLC'||sku!==SKU||a.get('GTIN')?.value_name!==EAN||i.status!=='active'||i.catalog_listing!==false||i.variations?.length||a.get('WITH_FRAME')?.value_id!=='242084')throw Error('Identity or state mismatch');
 if(i.user_product_id){
  const siblings=await request('/users/'+first.seller+'/items/search?user_product_id='+encodeURIComponent(i.user_product_id)+'&limit=50');
  if(!Array.isArray(siblings.results)||siblings.results.length!==1||siblings.results[0]!==ID||siblings.paging?.total!==1){console.log('BLOCKED shared product cannot be safely isolated');throw Error('Shared product')}
 }
 const schema=await request('/categories/'+CATEGORY+'/attributes');
 const byId=new Map(schema.map(x=>[x.id,x]));
 const edits=[];
 for(const v of desired){
  const s=byId.get(v.id),old=a.get(v.id);
  if(!s||s.tags?.read_only||s.tags?.hidden)throw Error('Schema mismatch');
  if(v.value_id==='-1'){
   if(old?.value_id==='-1')continue;
   if(old?.value_name!=null||old?.value_id!=null)throw Error('Frame field already manually filled');
  }else if(v.id==='RECOMMENDED_AGE_GROUP'){
   if(s.value_type!=='list'||!s.values?.some(x=>x.id===v.value_id&&x.name==='5-7 años'))throw Error('Age schema mismatch');
   if(old?.value_id===v.value_id)continue;
   if(old?.value_id!=='28348733'||a.get('MIN_RECOMMENDED_AGE')?.value_name!=='3 años'||a.get('MAX_RECOMMENDED_AGE')?.value_name!=='7 años')throw Error('Age edited or unexpected');
  }else{
   if(s.value_type!=='number_unit'||!s.allowed_units?.some(x=>x.id==='cm'))throw Error('Unit mismatch');
   if(old?.value_name===v.value_name)continue;
   if(old?.value_name!=null||old?.value_id!=null)throw Error('Seat field already manually filled');
  }
  edits.push(v);
 }
 if(!edits.length){console.log('RESULT already matches approved dimensions, no writes');process.exit(0);}
 const protectedValues=x=>({title:x.title,price:x.price,available_quantity:x.available_quantity,status:x.status,pictures:x.pictures?.map(z=>z.id),category_id:x.category_id,seller_id:x.seller_id,shipping:x.shipping,variation_count:x.variations?.length||0,user_product_id:x.user_product_id,other_attributes:(x.attributes??[]).filter(z=>!desired.some(v=>v.id===z.id)).map(z=>[z.id,z.value_id,z.value_name]).sort((a,b)=>a[0].localeCompare(b[0]))});
 const current=await get();if(!equal(protectedValues(current),protectedValues(i))||!equal(current.attributes,i.attributes))throw Error('Concurrent listing change');
 const last=await read('read');if(last.version!==first.version||last.envelope!==first.envelope||grant.expires<=Date.now()+15000)throw Error('Connection changed');
 console.log('PREVIEW',JSON.stringify(edits));
 const result=await request('/items/'+ID,'PUT',{attributes:edits});
 if(result.id!==ID)throw Error('Unconfirmed write');
 const after=await get(), now=map(after);
 const ver=desired.map(x=>({id:x.id,expected:x.value_id??x.value_name,actual:now.get(x.id)?.value_id??now.get(x.id)?.value_name,ok:x.value_id?now.get(x.id)?.value_id===x.value_id:now.get(x.id)?.value_name===x.value_name}));
 console.log('RESULT',JSON.stringify({verified:ver,protected_unchanged:equal(protectedValues(after),protectedValues(i))}));
 if(ver.some(x=>!x.ok)||!equal(protectedValues(after),protectedValues(i)))process.exitCode=1;
 try{const perf=await request('/item/'+ID+'/performance');console.log('QUALITY',JSON.stringify({score:perf.score,level:perf.level}));}catch{}
} catch {console.log('Stopped exact attribute change; verify live state before retrying.');process.exitCode=1;}
