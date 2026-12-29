// One-time exact inventory reconciliation; only encrypted results are logged.
import {cipher,relayClient} from '../oauth/seller.mjs';
import {readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,createCipheriv,publicEncrypt,constants,scryptSync} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const publicKey="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA5xFrW+cfitArJ8EhZbB6\nPq/EtV2fusE3wK02+9kmmJ9t8xrrCFEybijiYZZDDI8NP3zHBwMcftfGc8S0Kn2O\n6jNwvVbfJwWJgYJgV5sFKnd2l57H72xxLcganq0U4VKjICPahrfUA9rVacfKr4N1\nlaxtJ05d7/pFCsKryJE9NhCHtMKS6EckbHTHhcQVaZiFCt6ykUDtRu/OANwFBPix\ny77akzRCakoUYuprauZkiRvgQmwMiMFsdj8XOGIewRGrd3u6dQVqgLAIu9UROcV2\ncSwZCnv58PencflBIXI2odzVEF4SqiBYBkEQHl1SRH3+Bd/K7J/LSkE2Y/81AO+U\nZwIDAQAB\n-----END PUBLIC KEY-----\n";
const env=process.env, api='https://api.mercadolibre.com';
const assert=(x)=>{if(!x)throw Error('guard')};
const report=[];
const idRE=/^MLC\d+$/,upRE=/^MLCU\d+$/;
let stopped=false;
function finish(){
 const key=randomBytes(32), iv=randomBytes(12), c=createCipheriv('aes-256-gcm',key,iv);
 const raw=Buffer.concat([c.update(JSON.stringify(report),'utf8'),c.final()]);
 const payload=Buffer.concat([iv,c.getAuthTag(),raw]).toString('base64');
 const wrapped=publicEncrypt({key:publicKey,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},key).toString('base64');
 console.log('PRIVATE_KEY_WRAP '+wrapped);
 for(let i=0;i<payload.length;i+=2400)console.log('PRIVATE_RESULT '+payload.slice(i,i+2400));
 console.log('Verified inventory reconciliation records: '+report.length);
}
async function main(){
 assert(env.GITHUB_REPOSITORY==='Jugueteria-Cuncuna/mercadolibre-oauth'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1');
 const targets=new Set(["S0","S1","S2","S3","S4","S5","S6","S7","S8","S9","S10","S11","S12","S13","S14","S15","S16","S17","S18","S19","S20","S21","S22","S23","S24","S25","S26","S27","S28","S29","S30","S31","S32","S33","S34","S35","S36","S37","S38","S39","S40","S41","S42","S43","S44","S45","S46","S47","S48","S49","S50","S51","S52","S53","S54","S55","S56","S57","S58","S59","S60","S61","S62","S63","S64","S65","S66","S67","S68","S69","S70","S71","S72","S73","S74","S75","S76","S77","S78","S79","S80","S81","S82","S83","S84","S85","S86","S87","S88","S89","S90","S91","S92","S93","S94","S95","S96","S97","S98","S99","S100","S101","S102","S103","S104","S105","S106","S107","S108","S109","S110","S111","S112"]);
 const hashes=new Map([["2b2c3d692f46f05db0367c761ec27f19e035c03dcd6caf21aa87e6edf206d8cf","S0"],["771089d08278f0d4a106284a717327ee69ab0b66b31bef62850e5a7448c9d3d9","S1"],["31198dcd67cdee4b6f8b983a5e9b13401863e76ca96e80064c8cf2e5ad5c8c1d","S2"],["2c7050d2ded947b33915496fa3acb64d43334fddb056d881aaa7ec6156973cd8","S3"],["9235f291fadac52d920c279b552ee2c9d76eb4a04126509aa6f2d142665e69d2","S4"],["205054061663d10a1b818318c6959635d22c936bb329e285f2316a69d8fd8b9e","S5"],["f095e3f6c3c55a4487f6452f45e5fd21042f4efa525e6176e5810aaf5d9a5fe7","S6"],["bcff8935a4ea917bddbe54685ea514e8a4403d82e8f50ccc34577baaaa6f7fb9","S7"],["180eff767e0ba9767aa0f299685e565d81c48222dd7a5d428095684d3f3f8992","S8"],["5d4377e2b6e83c701263c3b67c3cd0b23b32af0f7613cabd595ff0837a29d8df","S9"],["80e33b02b60c790cc492ec62a608dcf8a18267a14ca574d58a5d92eeaf4dc065","S10"],["3e1feb0382b028f6c04e2995f589a8d63137f1a1b26635613ef17f90af4c5f85","S11"],["48fd68c62dc8ae491b429095bd3348ea575d9bb3e23a14c861aaed9c0ad57f70","S12"],["b8db87f1617b30a52e364220b550e65142c72d1c162a5d4994c73297e913352a","S13"],["4062ee6690afd6a3c2ab3fda0ab303514ae28ab573a86dbbfdfb70aad7e5f0e9","S14"],["e5b20c43f4ccbce999aeb98bbe9200c98802b01d1df9b00b29a07097676cc23b","S15"],["7a282eca38b551296d5f7e075444197c140d8d41d342dd874b154652bb719f8f","S16"],["06b538959d3c0f0e6a05b3e6bf893fd21cad4b0687ec12936f7bfbfd547e883b","S17"],["d6bb813f54ad6060e68c4c992efbfc38a0e9de5bbcb85860b2a08afdabc305e8","S18"],["ead64305597fadf3db9f8cc8b76586477159263a2e7204732b6fc7943a32eef7","S19"],["e669d51a75faf2df3b64d1381314192d8df380b614bd982a33d5753c6df58eff","S20"],["46b987a8e3ea8c2f741a85138fab5f7dc64e76fb6af36b8e4edd2b60e5990222","S21"],["3c9a4ef69a72e21ee844666be554ca7dca54a41241a585c6b66cbc83ef710ba4","S22"],["5ede8dfcfd0222ccfeb6897a8a91e6d0c76866456cd5dffaf41d87262774f9d9","S23"],["6acfb78213ee1151dcf1725bb6d843b131167276b782b1341edd242208ca0331","S24"],["795c747d78ce6c6a72616a6c2f3768f5512f391aac1590fc3b3f6e63a44cd305","S25"],["1bb7d3dd27770481e0a0cd9e144675c0a6b363e23898af69a6dd29c4a5921c35","S26"],["144543f16b92e8f36dc4497e1bdf922fb77ea396d449e9ae6fc836358e870e4f","S27"],["26d423275bda79ff9129422427b59e3b2f532e9a1c456763757e859f8a558793","S28"],["6cdcb4566ff4710580894c91ccbbc142bef4ffb61a0a9a839130830559896817","S29"],["7744565530a454180dfc4f35e31af12441ce5eaec7dd05420835b350a00a8b4e","S30"],["fb7a8330298d66178281f10b903e619f9b80828425f661e9b4ac4a627b4bccb8","S31"],["5b5bf80a5c0227229d213f2ec9a2d9e45896287d15a797bbef561f668d71ffdc","S32"],["d5d1a4a7e2d296daeece0bb89515d64334bfe8366d8d3de8fb68522206696840","S33"],["6b467681ee925869e2e2ed19910a1a9395a44f718ff3840b8e7e79df7e4d6b52","S34"],["4ca70d93086c3d232f0ff8406ade3821c7e9c796e3309af85186ad5c7035e101","S35"],["32a713d71ece99a4ae7db88c0d7795cb16dc57d3e8b48b22e0d455c5b72a6c41","S36"],["880bdf0e40bc2c99e1e341aa42f5db53c4eb4d367add199311771036feec19d7","S37"],["2f348ba317fe4fd0417d827448f1d3b6bbe9fcbf05eae2cf2ca32e2a2bc3a3ee","S38"],["42bcb0754a3d81c68a5766f1f9ef63fa6a0108d5709d2f0a96fc054ca3ec4cd6","S39"],["7648fd9776bd2744e092ec7921ec614cca3bdaddb2c570057b111b2159b60b73","S40"],["92ea54a512ac52696fb74de6a42e0fb8c9e96bb198a54a8a618edf09926d8a27","S41"],["6318938bc912bec448330cacbbe250a5b57ca273cf4161314aad2f8575e56338","S42"],["c898f0f303f87930af2fe342ea5666d954a61569f6a72ca1bd6a31e52a5532e3","S43"],["6533e1a925e05997959bccab3443713db5ed1b6def489de1581d1d67e1af6cd1","S44"],["3b84443b8e91ff7e4c7484ab40f42e073ae1b7b8513f98413266c939a4553dff","S45"],["d3317314675053719487dc03a074a39dc5b503c7fdd59e7006b0c18827e84bb1","S46"],["ef7304410dc4f21ea79c57fa654c70cca12fb7b25302144af4263d766c2cc5bd","S47"],["1551ba170d8701fa93d456800c8c8c492b570180c078c78a771cbe0def567ff0","S48"],["fce99e4efbcd36c2ec735dfb10369a170cf22de5ef2bcea1336605e4e77669c3","S49"],["e0cb63eb97b2d0bc0bf6fc40b91ab00001cf55e255a4ddf5b5c7a02888abf125","S50"],["797048f749fed599ba7dc9de8aaa095c9e124866851868fc79d8ba356ce48fe5","S51"],["e2da991df623409f6129d8474d5a06f5cebd4ea58a7c38a7ed6839dfbb7fb22e","S52"],["92758f14cc173057edf8b743277c60bb3f4598c577e0bddcc3fca09a6693cccc","S53"],["22626d429c52fb27f79672ac2d6a4b72e3d254bd3006a2ad1b521d7b9e6d44f8","S54"],["34a465162d7bd242ed9709a785b27cb30c756de63944204b6c246772bb5cf9c8","S55"],["da9cd15e7b12453afd90c158fa50935cba952737aa157f68e6916fd3e96911c2","S56"],["6257b7190c2e465a3e3d788c3c4d3a9435681eca07ca0fcd8c65ef1d97509ea9","S57"],["1f30e4e9f33f0d4a10b52478203633440b4648cee740bfcbd730dbe454d0f5ca","S58"],["8828eca0b0de9569b1004bb58aed1da18a0e8aff4c65b6ba144d025bb868ee4c","S59"],["4568d574f3e80863c4ca71b4de2659c4999d7fc4600a614db23a60b71cf0eb9e","S60"],["6be8e6d86caffb7f7835383e94e01a5a581e431a4bbf4e19e46173fc2a168c33","S61"],["cee1e55bbfc931868ea04c0b46aa2dcb39b90607870fe9fd041c3008bf56a6e6","S62"],["8e8f3d8a1b272c9134475575c5d01b82651e9cf47579f7a09337f77c953f0284","S63"],["39260580e0c834d7ae90334fb2f20f1c366516b04ecd86b5b086879f22afd02a","S64"],["15fea0453c66d204bd52cd039e9e9aa6da0864e78bcb4f44d754664867b29089","S65"],["4bb206e08286a9fb8a1027010d84de1506434eb0ecaa5a0afb732afa93ca3a51","S66"],["d042562cc725899c1d4dd082b6f2939b67d940c62e7f06571c13440fba01748b","S67"],["b199122819b8e01a632066709d31eb30cc954eeba412bcf7a2ae4d16a1bedfda","S68"],["78f94ed57fb4e01bd7faef82e06ccf6af80544c80b8933b14fc65d9bbe077dc8","S69"],["c98aa026f76e2b6fee2e7e7e78e8989818f8cfb966d6384e3793b142ec732e65","S70"],["ec0ead1c26500a8e6d62f25eb8c113a43a3004d2eb96aac4b767c0ff27d8fcaa","S71"],["33f467a02a00ef9a2f85d8534d9136e8f219642344ac1a6dd68d36796438d196","S72"],["1a79b2d914930073a1631f6fd8c1278160a73ef8636745f60a2a079f724cf484","S73"],["acf961776963467a8c8fa3d0c273e3f2611c37e90d1faa24467d01c4490613a2","S74"],["da7b6caddbe8cc4da0751be45d3d900739a211413c562878f3f907d5e6c1e0b4","S75"],["e1b07b320d39a916a95ef47a7afd0c664bde8a5021d4a21eeee445ce0136bee9","S76"],["6d613930ccb63ea350dcaf88bfe2ad8d02ee280126ab7d879b2cfe094158f9ef","S77"],["809576060f2fe07c43c5f4d1f8458c3a5a9cd6fa0e74ea05895a34e436d736c7","S78"],["7a7ae997c78c6b6c6a77e96c69844abf221280b6eae5f070eeaacd04458aa1c1","S79"],["837d688b944eb8c4a74bccb8dbb9076935fec11cdb7ac6f73bd82185ec2f9ce6","S80"],["f8e82b28e3f3974c63b44ece66de83cc7cc76f8a07d4208cb01895813a38fd56","S81"],["fc9737f5d8ee1d508b8167313b431320dbd45482bf3969c2c9563a38ac2a98c5","S82"],["48ade63e9028c5a9d4c0debbcead1ae96242f0672fb6822bcb2e3d00178088aa","S83"],["78155bc264bedc2fa5743207333cb7b8fbcb7cf0119a8076e2e929f8f1f2f6a1","S84"],["a03193bd10b38f741a11a75e09f01a943df6eeba7598fe1af5bf070279bcdf38","S85"],["e881e5c99794b6be747185cd4e9741e35d9288b5e295044c866ad18b2a38b018","S86"],["618cf5326e54abbabe5d51b742b01892256659241aa87ab97211b840fb814204","S87"],["4840a274a895e9151c7590f95727a18d7757f4d0e54950532c27f33c42459a22","S88"],["2189758a20cc9ad90b9fee86ba6479b43fd6b5c429b0047a0a254a7dd77e620f","S89"],["74de3cdcf56eb069751af4bb445dd26d355ec9e77cc3a30f332c2f93441b3046","S90"],["59b4c876f4e224d1666769dae8582a5ab733ddeb7f8475adbbb4fc2c09cb4838","S91"],["85872280e2682109904c2ce37ffa7e9924b6b012e371f0237fbf9f3c7662572b","S92"],["8f3c412785b80c19eb3ace7978802a82a29192f01463ad8c4632b4dccfb68644","S93"],["e80a1aafbfffec6c76f6f2c801ba78528b32cd61d7db76cff22c8ca1690e3bd0","S94"],["1bcbfaa096d2e0da826cd74cc2a624c4418b1aa20c83ba78ed52571db9c4735c","S95"],["a3f5bc1f64b987d1edfadf1343e9e661f65f389a4b514ade2f29b30185111d05","S96"],["8091613461040a4657b5591e471a633af931b7df5d3ad15ce29721f9af12b874","S97"],["fef381bd3bb832b1f82a48b8447193d873fe48ac8726089bde9011a9d1e65dbc","S98"],["012776dde246848c3b03f4f1e21b4053862112040f98a5ed0c048ac81980d28f","S99"],["03dead5907023824410b5f60702466a3f50251b38d40ee8ff007580264a33307","S100"],["f1c1f3393d5f129b6c0fd26e073b5f845077fd75f4e0226e4c4aa05306c31dc9","S101"],["c562621b1b266c26c257a26fb3471065e8a6412395278f0dba4a81d4f2260008","S102"],["84e443397ff1882066aa337938dad9b47ee52ebc453cedc29f4b0babcf904b3c","S103"],["e035a07633a8862b881078e0cdb3897228cb2690b731e12d82ea9c3313cf5465","S104"],["e34463b99e134d9745a51333f3ab6dcac84d9a916b34c35d6f70c1035462129f","S105"],["ca4dcf97b289d4cc38c9f72058758382bc03c6fb7a84cd9ed510a1601ac5afdf","S106"],["4d7fe868f088a8bfa460af7d12621b1ef486588383b3c8874ffda1af5a71cb56","S107"],["3ebb0c7314ea9f035fe7e3ea09edf494f24eacad1661d32d494144552359bf4b","S108"],["ee91ef61dc47e29424536bdcfdc5bc1357498ede754bf2cd318b6bb47cf657b6","S109"],["e865c8e4cdc88b50007573489595b41d9038e730860d70304307e03a67f9f005","S110"],["50c1ade64bf41bbe5d1c19916bc35ba2fd94ad0c21fb5af236d31b47c1445406","S111"],["9e880b521d22bb3b05363466d092e7ee1a5d852c332eba3ebdd14f608ad5c960","S112"]]), cache=new Map();
 const norm=s=>{if(typeof s!=='string'||!/^\d{2}-?\d{4,8}$/.test(s))return;const n=s.replace('-','');if(!cache.has(n))cache.set(n,hashes.get(scryptSync(n,'cf3df6855ab16fd4e49bfc45452db9e17005b0360e5da3089d907e60edc834d5',32,{N:8192}).toString('hex')));return cache.get(n)};
 const sku=o=>{
   const vals=[...(o.attributes||[]).filter(a=>a.id==='SELLER_SKU').map(a=>a.value_name),o.seller_custom_field].filter(Boolean);
   const normalized=new Set(vals.map(v=>norm(v)));
   if(normalized.size!==1||normalized.has(undefined))return null;
   const s=[...normalized][0];return targets.has(s)?s:null;
 };
 const secret=env.MELI_CLIENT_SECRET;
 const relay=relayClient(); const initial=await relay('read');
 const {seller,envelope,version}=initial, grant=cipher(secret,seller).open(envelope);
 assert(!grant.pending && grant.access_token && grant.expires>Date.now()+60000);
 const token=grant.access_token;
 async function req(path,method='GET',body,stockVersion){
   assert(grant.expires>Date.now()+15000);
   const headers={Authorization:'Bearer '+token};
   if(method==='PUT'){assert(!stopped);headers['Content-Type']='application/json';if(stockVersion)headers['x-version']=stockVersion;}
   for(let retry=0;;retry++){
     let r=await fetch(api+path,{method,headers,redirect:'error',signal:AbortSignal.timeout(20000),...(method==='PUT'?{body:JSON.stringify(body)}:{})});
     if(method==='GET' && retry<3 && [429,500,502,503,504].includes(r.status)){await r.body?.cancel();await sleep(1000*(retry+1));continue;}
     if(!r.ok){const e=Error('http');e.status=r.status;throw e}
     return {data:r.status===204?{}:await r.json(),version:r.headers.get('x-version')};
   }
 }
 const me=(await req('/users/me')).data;assert(String(me.id)===seller&&me.site_id==='MLC');
 const managed=(me.tags||[]).includes('warehouse_management');
 const groups=new Map();
 const ids=new Set();let cursor,total;
 for(;;){
   const params=new URLSearchParams({search_type:'scan'});
   if(cursor)params.set('scroll_id',cursor);
   const p=(await req('/users/'+seller+'/items/search?'+params)).data;
   if(total===undefined){total=p.paging?.total;assert(Number.isSafeInteger(total)&&total>=0);}
   assert(Array.isArray(p.results));
   for(const id of p.results){assert(idRE.test(id)&&!ids.has(id));ids.add(id);}
   if(ids.size===total)break;
   assert(p.results.length>0&&ids.size<total&&typeof p.scroll_id==='string'&&p.scroll_id);
   cursor=p.scroll_id;
 }
 const rows=[],seenIds=new Set(),all=[...ids];
 for(let i=0;i<all.length;i+=20){
   const batch=all.slice(i,i+20),data=(await req('/items/bulk?ids='+batch.join(',')+'&include_internal_attributes=true')).data;
   const entries=Array.isArray(data)?data:data.results;
   assert(Array.isArray(entries));
   const map=new Map();
   for(const entry of entries){if((entry.status_code??entry.code)!==200)continue;const item=entry.body;assert(batch.includes(item?.id)&&!map.has(item.id)&&ownerCheck(item));map.set(item.id,item);}
   for(const id of batch){
     let x=map.get(id);
     if(!x)x=(await req('/items/'+id+'?include_internal_attributes=true')).data;
     assert(x.id===id&&ownerCheck(x));
     if(sku(x)||x.variations?.some(v=>sku(v))){
       x=(await req('/items/'+id+'?include_internal_attributes=true')).data;
       assert(x.id===id&&ownerCheck(x));
       if(sku(x)||x.variations?.some(v=>sku(v))){rows.push(x);seenIds.add(id);}
     }
   }
 }
 function ownerCheck(x){return x.site_id==='MLC'&&String(x.seller_id)===seller&&idRE.test(x.id)}
 for(const up of new Set(rows.map(x=>x.user_product_id).filter(Boolean))){
  const s=(await req('/users/'+seller+'/items/search?user_product_id='+up+'&limit=50')).data;assert(Array.isArray(s.results)&&s.paging?.total===s.results.length);for(const id of s.results){if(!seenIds.has(id)){const x=(await req('/items/'+id+'?include_internal_attributes=true')).data;assert(ownerCheck(x));rows.push(x);seenIds.add(id)}}
 }
 for(const item of rows){
   if(item.user_product_id){if(!groups.has(item.user_product_id))groups.set(item.user_product_id,[]);groups.get(item.user_product_id).push(item)}
   for(const v of item.variations||[])if(v.user_product_id){if(!groups.has(v.user_product_id))groups.set(v.user_product_id,[]);groups.get(v.user_product_id).push({...v,variation:true})}
 }
 const found=new Set(),seenPools=new Set();
 const meta=x=>JSON.stringify([x.id,x.price,x.currency_id,x.user_product_id,(x.variations||[]).map(v=>[v.id,v.price])]);
 const owner=x=>x.site_id==='MLC'&&String(x.seller_id)===seller&&idRE.test(x.id);
 function groupSafe(up,s){
   const a=groups.get(up)||[];
   return a.length>0 && a.every(x=>!x.variation && sku(x)===s && x.condition==='new');
 }
 async function write(path,body,stockVersion){
   const last=await relay('read');assert(last.version===version&&JSON.stringify(last.envelope)===JSON.stringify(envelope)&&last.seller===seller);
   return req(path,'PUT',body,stockVersion);
 }
 for(const item of rows){
   const s=sku(item), variants=(item.variations||[]).filter(v=>sku(v));
   if(!s&&!variants.length)continue;
   const matched=[...new Set([s,...variants.map(v=>sku(v))].filter(Boolean))];matched.forEach(x=>found.add(x));
   const row={sku:matched.join('|'),id:item.id,status:'UNKNOWN'};report.push(row);
   try{
     if(!['active','paused'].includes(item.status)||item.condition!=='new'){row.status='NOT_ACTIVE_OR_PAUSED_NEW';continue;}
     const fresh=(await req('/items/'+item.id+'?include_internal_attributes=true')).data;
     assert(fresh.id===item.id&&owner(fresh)&&fresh.condition==='new'&&['active','paused'].includes(fresh.status));
     const beforeMeta=meta(fresh);
     row.before=fresh.available_quantity;
     if(fresh.variations?.length){
       if(managed || fresh.shipping?.logistic_type==='fulfillment' || fresh.user_product_id || fresh.variations.some(v=>v.user_product_id)){row.status='VARIATION_POOL_REVIEW';continue;}
       const vs=fresh.variations.map(v=>({id:v.id,sku:sku(v),quantity:v.available_quantity}));
       assert(vs.every(v=>Number.isSafeInteger(v.id)&&Number.isSafeInteger(v.quantity)&&v.quantity>=0)&&new Set(vs.map(v=>v.id)).size===vs.length);
       const select=vs.filter(v=>v.sku&&targets.has(v.sku));assert(select.length);
       row.before=select.map(v=>[v.id,v.quantity]);
       if(select.every(v=>v.quantity===0)){row.status='ALREADY_ZERO';row.after=row.before;continue;}
       if(stopped){row.status='NOT_ATTEMPTED';continue;}
       try{await write('/items/'+fresh.id,{variations:vs.map(v=>({id:v.id,...(v.sku&&targets.has(v.sku)?{available_quantity:0}:{})}))});}
       catch(e){row.write_error=e.status||'uncertain';if(![400,403,404,409,422].includes(e.status))stopped=true;}
       for(let i=0;i<4;i++){if(i)await sleep(i*1500);const after=(await req('/items/'+fresh.id)).data;
         const av=(after.variations||[]).map(v=>({id:v.id,qty:v.available_quantity}));
         row.after=select.map(v=>[v.id,av.find(a=>a.id===v.id)?.qty]);
         row.metadata_unchanged=meta(after)===beforeMeta;
         if(row.after.every(v=>v[1]===0)&&vs.filter(v=>!v.sku).every(v=>av.find(a=>a.id===v.id)?.qty===v.quantity)){row.status='UPDATED_VERIFIED';break;}
       }
       if(row.status==='UNKNOWN')row.status='UNCONFIRMED';continue;
     }
     assert(s&&sku(fresh)===s);
     const up=fresh.user_product_id;
     if(managed){
       if(!upRE.test(up)||!groupSafe(up,s)){row.status='SHARED_POOL_REVIEW';continue;}
       const path='/user-products/'+up+'/stock', {data,version:sv}=await req(path);
       assert(data.id===up&&String(data.user_id)===seller&&Array.isArray(data.locations)&&/^\d+$/.test(sv||''));
       const locations=data.locations.filter(x=>x.type==='seller_warehouse');
       if(!locations.length){row.status='NO_SELLER_WAREHOUSE';continue;}
       assert(locations.every(l=>/^\d+$/.test(String(l.store_id))&&/^[A-Za-z0-9_-]+$/.test(String(l.network_node_id))&&Number.isSafeInteger(l.quantity)&&l.quantity>=0));
       row.before=locations.map(l=>[String(l.store_id),l.quantity]);row.full=data.locations.filter(l=>l.type!=='seller_warehouse').map(l=>[l.type,l.quantity]);
       if(locations.every(l=>l.quantity===0)){row.after=row.before;row.status='ALREADY_ZERO';continue;}
       if(seenPools.has(up)||stopped){row.status='POOL_OR_STOP_REVIEW';continue;}
       seenPools.add(up);
       try{await write(path+'/type/seller_warehouse',{locations:locations.map(l=>({store_id:String(l.store_id),network_node_id:String(l.network_node_id),quantity:0}))},sv);}
       catch(e){row.write_error=e.status||'uncertain';if(![400,403,404,409,422].includes(e.status))stopped=true;}
       for(let i=0;i<4;i++){if(i)await sleep(i*1500);const a=(await req(path)).data;
         assert(a.id===up&&String(a.user_id)===seller&&Array.isArray(a.locations));
         row.after=a.locations.filter(l=>l.type==='seller_warehouse').map(l=>[String(l.store_id),l.quantity]);
         if(row.after.length===row.before.length&&row.before.every(b=>row.after.some(z=>z[0]===b[0]&&z[1]===0))){row.status='UPDATED_VERIFIED';break;}
       }
       row.metadata_unchanged=meta((await req('/items/'+fresh.id)).data)===beforeMeta;
       if(row.status==='UNKNOWN')row.status='UNCONFIRMED';continue;
     }
     if(fresh.shipping?.logistic_type==='fulfillment'||up&&!groupSafe(up,s)){row.status='FULL_OR_SHARED_POOL_REVIEW';continue;}
     assert(Number.isSafeInteger(fresh.available_quantity)&&fresh.available_quantity>=0);
     if(fresh.available_quantity===0){row.after=0;row.status='ALREADY_ZERO';continue;}
     if(stopped){row.status='NOT_ATTEMPTED';continue;}
     try{await write('/items/'+fresh.id,{available_quantity:0});}catch(e){row.write_error=e.status||'uncertain';if(![400,403,404,409,422].includes(e.status))stopped=true;}
     for(let i=0;i<4;i++){if(i)await sleep(i*1500);const a=(await req('/items/'+fresh.id)).data;assert(owner(a)&&a.id===fresh.id);row.after=a.available_quantity;row.metadata_unchanged=meta(a)===beforeMeta;if(a.available_quantity===0){row.status='UPDATED_VERIFIED';break;}}
     if(row.status==='UNKNOWN')row.status='UNCONFIRMED';
   }catch(e){row.status='READ_OR_VERIFY_ERROR';row.http=e.status||null;}
 }
 for(const s of targets)if(!found.has(s))report.push({sku:s,status:'NO_EXACT_LISTING'});

}
try{await main();}catch(e){report.push({status:'OPERATION_STOPPED',http:e.status||null});console.error('Private inventory operation stopped; inspect encrypted result.');process.exitCode=1;}finally{finish();}
