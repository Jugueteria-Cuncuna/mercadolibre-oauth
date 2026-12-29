// One-time exact inventory reconciliation; only encrypted results are logged.
import {cipher,relayClient} from '../oauth/seller.mjs';
import {readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,createCipheriv,publicEncrypt,constants,scryptSync} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const publicKey="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtd7irwmncVHh8EQfu22Y\nWk3PJHq2QTKh63OzFM014ZrcnViiV1mXQ2ocu9U2ufRj/Y1bG8w4l7EKJBmNObWN\nAO9S2vlPFJa28JYquXJLe7hMysxF074OogsMS+M3ZjYSFdJz0fta1p1pKz9TCJ71\nzHRWod00yJIWFEhmhb4Z1B2kygeWmMkTmVhY87xbAhEq1ye2GmQXikqDKBc1KzaG\nwcEh4Qx18XtiNAeXkSMyb/oCbNfUq44d46AIptH4y+nAo3hFV1cpBEjt+/VSPx8W\nxyftJJoJV74OENvNE0S/r/FM21hDZ5urvZQxBmOrhULIZN0C94BkgBddCxG8rX7N\nCwIDAQAB\n-----END PUBLIC KEY-----\n";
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
 const targets=new Set(["S0","S1","S2","S3","S4","S5","S6","S7","S8","S9","S10","S11","S12","S13","S14","S15","S16","S17","S18","S19","S20","S21","S22","S23","S24","S25","S26","S27","S28","S29","S30","S31","S32","S33","S34","S35","S36","S37","S38","S39","S40","S41","S42","S43","S44","S45","S46","S47","S48","S49","S50","S51","S52","S53","S54","S55","S56","S57","S58","S59","S60","S61","S62","S63","S64","S65","S66","S67","S68","S69","S70","S71","S72","S73","S74","S75","S76","S77","S78","S79","S80","S81","S82","S83","S84","S85","S86","S87","S88","S89","S90","S91","S92","S93","S94","S95","S96","S97","S98","S99","S100","S101","S102","S103","S104","S105","S106","S107","S108","S109","S110","S111","S112","S113","S114","S115","S116","S117","S118","S119","S120","S121","S122","S123","S124","S125","S126","S127","S128","S129","S130"]);
 const hashes=new Map([["b516c75e8e3b6bf8820316d4a0bb41fe424d4a2e858c214187af1678a99551b3","S0"],["ab0478ba86079a95f8e0d3775fdfe73a4b45394d50c4367766fc8e2689229d43","S1"],["79a1100df9b5228c402104455b9a079862778fedd7dd791191ddd9b648c722c7","S2"],["b2e158c4dc60b311a1377fd9cb8fbd09088f7d935577d6a8f3bf878b441c163d","S3"],["b9e415a6f5a6fc8c06f06346f17107b40c98300fbd328869f0ab5f21b7b19847","S4"],["4cbf465f842decc978ef07beda12643e0f4e274d9c1f35002392c61f20aadf06","S5"],["13cbde5e045e4b27d49983374390a7cec78ab9e8c70b6e5fce7590e1ac051e35","S6"],["d69924167533a3c1c381c832e5bb33364d457f56ff878286dd6ef321a0159695","S7"],["68779fdd8df45a88337bd1f4c73ea48d0ae44bed17ce9e79fe95ece4b041067e","S8"],["54e2f1a71bf975a560d0b937d83b6d594dea3ef29b9f490d7322c3a1f726be84","S9"],["3dfdeb52f11785bfbc891f785b8cfa2d3ac4bd0842d5376513ba644f66156e01","S10"],["e0697cf9597be40474d059d587d937641339646dd1f9a9de558fb773c5a20133","S11"],["abf7b2db0e8b13a061243bdee8660ed75ada9ced84821cf06ed0c8e986f7ffa5","S12"],["e3652d4a47d543fc4f55008c0f6f064f8349d8860c3a9460275d30e02f5f4a6a","S13"],["51c831ef8e372d3f8eb5cad08441868e20d91c892e84259f7247ab7cf6f4e615","S14"],["28af5821868a135cf23a75f332452987a80fae81f4abe7873eb3a98277b84685","S15"],["a9ac369fe29279b911a7f04e45fa541f77530c385c6766d518ba1dfe2d70f880","S16"],["9c03c7890b798970af87f1f20f026f6f980a933fa7ca2b061692abca14ed2888","S17"],["7a183f1b627f0c32177b6afbd3da470b392e0ca730e17f3f791ae7eef481576e","S18"],["e56a9209efb6d83c29b22e57acd15ed6abd330dc97f6316d3625af56034687fc","S19"],["b78a26e49f1b9d687ecf752b0ae08d6f46dd2856a1a762042460338cc96c6827","S20"],["4ec9e8b07ef6d0a0ed12b854c29785b5d88a82fbcf213cf3327e01672568d2e3","S21"],["f9ffb0992b498cc4aaba047278e94f9b097f49c5eda61c471d5692ec128a73cc","S22"],["c611415fe7fa36ae704419b5b4b491e17245d166e3627fc0fdc2d58a85d9d857","S23"],["045ee63dbb87fad8c76a06da3bb932f605f32962bf1a411f74684e6c4bb2be0f","S24"],["c22c8fe5ffe1a16d94318b140121c7eaef6d67ea48eefe6f99ef3806fed0fcdf","S25"],["4a4e9ba376ed86a4fb16b90a691b691f532eb57a774add999593ee4331f32f65","S26"],["3372ca444007bb7c50e5a1a15cc7ba810c0b619a6adf734a859a7b7035a555f5","S27"],["d2407ea1cf1d232aa3a97be99051e2edec84985eba5a71af1c466c32d15e8780","S28"],["106ec294b2522952b9252a5f1f64fa4570061c9227620c30816c8da94eb41397","S29"],["bbf4acbf266918c3890837feb18d7dd0fa36ed4fc2b379825c575ed4d1f4f6e2","S30"],["fb940c1882daba9a8541fe2c82ee80d1657f5edcf6ba86b5d612442e2b684056","S31"],["0df5e604ffe9006c436f9f5dc9f4d606f4bb9b5f936d5379266517723a2e43c9","S32"],["98d417b077b504c7469bbd05318f875a8cb7e2282872a1449b58808cf2028c37","S33"],["1c820123bb85ca55475de00c8e4d72923a441476d2e55126bd4fd8942e1e9fc1","S34"],["b37d92ee92acadc447ad0481bf987519fe132cba10adbeb4a9b30e65e72ccce7","S35"],["cd2ead7df4ed94ec8cac44c10909e8ed40e0f1a4fc45c32548861ef497f8892c","S36"],["f2846ec8f9c93b08b3a38c35c920d729a24cd65d5eae5139c7c04ee826d4f58b","S37"],["5a918bb5997728caef6a91b9a242432e60af98dd7c85022e5704c4067567717f","S38"],["86cf0ad6dec8318611ec23e4503f28fcd28eee7abaa27d1f0112229e15279820","S39"],["7f0aabbf28dc25f1e84c7c41caad507191803403e81d06e1c42f6a3c0faf252f","S40"],["779dfdd2979fcb5aa6420023d339e29ba3574483d50deda487bbafa3330722ef","S41"],["3d1afbfb375f8e7b0c0126c7c5c0da116639dd29d9ed3fe30b9193e898ee5772","S42"],["a4bb9a79c7a4d51ff2790518f2cc87c7f64613cd01342ab0d1a94a954d609b94","S43"],["7ef9865343ad8d1c6caae498e5ff370ba917c3e359eeb7153f68fe0e950ca143","S44"],["948b3bf5ca55c509b6a509c558db5ccb1fa097edd4c0186fc3e5f2ae53061fc0","S45"],["a962f8d65c06bb04fa9872c11aa475d45681be68b74b795c36b81a077d1b92e3","S46"],["397fe6fb0b95053d7e0e8153d8fee416da57b36da4ad1d700c10f9c2ac93337a","S47"],["c577f23a8dbb16ec580636389385a92df4242a32a862dda30759771b54fde035","S48"],["13262132b8963d4da88f3f5bd9b43a180c350140b18e7cc5295b33eeeab80aec","S49"],["f7b379a2e3c0943e889ef137a8f676b03db76405565d5e7b30c433daade7d86d","S50"],["a3787dcb57a76518de8f10d56d1979378822cce4a27f1fa74b2fba55e1f1ea30","S51"],["638b6d0f05e158b993fb5ddfe6b41efbdb0cb711698eeaa9e87998c41f06d3d1","S52"],["d827f05acf9eec37fed2832f4d4e6e92fc65d4faab891054ac5ff6a53cb02e4b","S53"],["e3f4cb36a3280f1305453dd691cb42f00752f56276add1c3d2fad5417865b24b","S54"],["b6ff9b1e8a76eb2d0a7f9e8486fb457c7d2fdf4db1889fff50ecccdfc2d140f8","S55"],["54cb34cc06fede92d49dec08767d3bc62e9f1d51e9772ff4dbd79abe28543a8b","S56"],["18d157572ee8fe26318295a1d88fad0e29716b17053f28d619cc13cb83076ee4","S57"],["33fc9ff89f77b34ccd664bf4b48a9016f0d39908d41a84badbd8ad02d831045c","S58"],["c46e36caa3e82f6bbc7f725cae9e13f32b96f044582e04ebec676245e569de21","S59"],["fcc306e0dac5d58a62766db5e5d09b08ba9ee5afd04996f31e992276a812f602","S60"],["d8eb3b7855c0b49f1edbeda4161da7924a878a1a2679e6d625861d8ac44217cf","S61"],["b3223e94aced8609ad7fa2986d6d22e318d8a5cfb0d2af78eafeb0c0d4b52259","S62"],["58fd4d6e2fa8b611b5d92c91033860f895fadbe3112598b1d2e674fda528fe94","S63"],["5a2a314350e57f732dd7064b760c513b2a1f193ea4d2b81fc7c37ee17add4a7c","S64"],["51a00e87e4c1d4228f8805997f2b0f593f8078aa9d07a0954a9cb0714d9ae944","S65"],["4a983b559de55674271e34f0ba91728f4ca8d1f5882b5e2821d6fb79cd5ce47f","S66"],["dd71674a72ee4d20d65e6f77d6d29220424b3bec3b81a27a2d0cba34c9147e76","S67"],["60cb92fc16273bd5682f09f2e846b93a6b6b86176200e3db4f2f7d0dc7e43984","S68"],["fc8356cdc973e125cca33d36fce4c6c0fcff2304b21a238dd9f261cb637b9a46","S69"],["24432511ac97813360b320b695e32431744be66161a259e8b9f6d07942a87eb3","S70"],["332ecc32f69d0eb69f01dad9d3d844ffb43b9190c246d7beb1b9d06ae96a5abe","S71"],["366044eff6c669b90899bc8d5b0e39f2525fbd49700d1bed0b7246f53a0f816f","S72"],["1c6ef200f11d5d445c102eafec552728ddabdd8fd460196ea12658db3ee2f2d9","S73"],["0de11bd0369510cdeea8c360d5f84bf569491ff0a6e35091f0f7e58c302f9881","S74"],["a36453157b7da9f78459321533bb456b9237d7d9606bef6345a2b1836e0cd8c9","S75"],["bb1ae18debc4fbc343cd1276a4fcb5ab2788227b6c6fe01aa6d7bca1e744bff8","S76"],["786d59e3b73ba3ab50f83edd584fe8c0c9c4774727271d66b4ecefbc6bb716ee","S77"],["4c555f94d074228b8b8cd365d52fda161d718b501d66554381f830ab9c363a19","S78"],["0387eb8707e8d079571050bc967cf0aa3ccedb84d38cd3317fc0b8ae352ca939","S79"],["ce97f8edca5e1ea94365cb22ca845a14f1767810ad85ec7ff2790cfa894213f6","S80"],["683c880a5e8f070c4f7b60f43bafb9947d261016694ad07b1d9f955be6c435d8","S81"],["4db7ee502a46bf4235a6e45e8543deb747adff1f1b1e802324a40731a8287e7d","S82"],["be780f3bfe8b489a32c25b545f282244ecf0b6a47dd4a5660d0c70fa183561e6","S83"],["44bba94a71d0bfb622343c06adeca24379d794d2642c0aa694ee1640ec4cf54a","S84"],["b127d7149272d96e7f2897d9b90cc33a0e261064dadb75cf46cf2edc2ad899a3","S85"],["aeacbecfc5586f0a634114f2453911d314ff5c60e57c66cc26c70a1eeaa72107","S86"],["e2ad8168172634d1737f7e09640eda1c6ee72b0a414c06ca977c71da7e27e4fd","S87"],["870b167692a07bc656305f6afe0061d93269b8f9fd9b5ac38c6ee4fab35b208a","S88"],["7c48cc96cdcb6253df8ccb20e0a2aed33a33e2a479e248ee6e55a0964bd27d6e","S89"],["07233c9859b943dfb627e447dea008b1ee39fd478545c8e645063af3c8b5af09","S90"],["db5e54b653a80c5fc88260c4c84becc67f36cea99b0abd075eed6e09e221d3b9","S91"],["03ce692b5f0f23f767c33bc0503adfee675c85103095a7a7c0c039d34952d4a0","S92"],["6b26f58b55dc074dad01b8b18f1a9a5b60b21c73c1af32915d5d55aaa0c755cd","S93"],["21abcbc3d5d1199365e6e68ee39cd0aafa8fbd48aa67ab01b16287f83ed02d7a","S94"],["c3aef2acffec27f61620f82e8ef357c1ad1ac0e06be8984b6dbfa73517eebef1","S95"],["c9d7611dec64189b12ede61ed99d76381a33ed2e2935a55a55d03b8350e5fb20","S96"],["8b2828c23e63569bf254853916b47c31280a1b09ba5cf366cbcad023bb96fa58","S97"],["b082a006035bcddf3f60a2094a54edeff2ab36aabaf46010f97f93f558427e45","S98"],["570d5033f4b6e0d1c8f149a11432b226712745435dbdb4d2778b3fb705126dec","S99"],["39e4c9faede74035ecf17aa20c76721db3fd371c0cb8953163fe83731bd0e76d","S100"],["e7dfe1e7f349f70af74b688ceeeb9ba5a99ec60400919463619b96d58e343eb0","S101"],["6a2cad52f2808cbcc45223a0d06e8823f7e2a33058b99f79c53b1589fe073103","S102"],["3f256b0d07431f7ff92ac544337f172258a882f5ce1cd10438e9a20870769d94","S103"],["9b7c9f26794f53cb98fa1dedf9a7fb9e217f977cc00f14d74e3fdb11467e3201","S104"],["67804665e875927780ef50752a02e65a30e69fb7b3c0bf89c15536372a114351","S105"],["b4416d153570b52ef16088fb8ddc6af2baebc4c1a01537371f067ebbf6832233","S106"],["687ba47e36ea9fea355358659dc2f35639fb845661e0fd457590380065fc061e","S107"],["1da80b9ef654ae22c938f72b300a5dd92322a4cf891f17ba73f0a9ae361c0010","S108"],["8798636379aec867f2e3c865c0ab18fa4089d1ba4462722bc74d726385f08fba","S109"],["f4e2dcb70ccd9f07f5b81ff350764e02ee0995b185323c881982891a2237bd50","S110"],["26028df369512b725bdc025f12cba6135ceb9df5d67de98d7e70478289f30f6a","S111"],["9f87df912fb4700dbe6ac93637bfc8018356f8b11c7f9456ce98f92ee61fc775","S112"],["94464a218561e0b18e344cbefc005eddb39eeb40aeaa918e68fb49e95d95d96c","S113"],["f204c7002d3346e5aa1e2c4d2004f9e54e86021848b6c265ab301ee35e1a0635","S114"],["2238a3a73d587d83b41e12f7516f54632c4f09f7a3c0b5a792d77918cb2da1c1","S115"],["f958ca3a0dda60c16e4e832b2b17a389dd27772a56df9108f3f210ef34887a21","S116"],["ed8e2c8cde20d3e0c3f528597db88225644125631ba2914d017cfc6ceaf30e57","S117"],["010cd2037fa79a47f0497be6b19da4f0dd3b949556cbab9f475c9a447a8f77be","S118"],["edf42b23835365389a462a032e8b6a51f39b6289007eb93c66c42ec2d4a3e545","S119"],["79336f498dced0fd6a7193a41a2b11743997dc295899c19daef7297bc83014d1","S120"],["56f506a9ce97ea73ea818ca4402c5f14352d84f0df78f24c325bb086d8f8dc0b","S121"],["334073055b00883532b5ea71396fda77b4748eaec2d7e00cdc07d52f4588410c","S122"],["60c8ccfee72137827012d519c489c8473e57379584b5524ea048aad24b4d23cb","S123"],["0e6d4bc6a891b74148306c6c164588d1562793c132a857d12890b346bd091498","S124"],["7fa26d29742b797a5896f3334c71bbeb5ab38a324d7a3d10337ba782727b5eac","S125"],["c52e26a8c38b440e4b64a0d956c9e1f8b673c61a919fc060316fa147d8bdbd8f","S126"],["e056cf64e042f32f8de7bdda3e02e686b24bc755dbeb8e3cf56c3434d3e19128","S127"],["79f6e619adaca27379a81861a672730fa8214c47b36d733cebb3e0bed47ebd53","S128"],["9481ea87b22d4aeb862da1e5eea59f747d5103de0217e40178cf3479ef8cc76d","S129"],["5b3592566f91fc2d62c5d21af662d5d3a0206bb01e9284a4803e6f5b1f9661af","S130"]]), cache=new Map();
 const norm=s=>{if(typeof s!=='string'||!/^\s*\d{1,2}[- ._–]?\d{4,8}\s*$/.test(s))return;const n=String(Number(s.replace(/\D/g,'')));if(!cache.has(n))cache.set(n,hashes.get(scryptSync(n,'6a17696a5cd1c3cd768fcb82f4d84a116dbe13fbd9cb0d3c52fe8e915f42962e',32,{N:8192}).toString('hex')));return cache.get(n)};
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
