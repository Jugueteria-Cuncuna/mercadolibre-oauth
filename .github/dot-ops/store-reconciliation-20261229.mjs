// One-time exact inventory reconciliation; only encrypted results are logged.
import {run,cipher,relayClient} from '../oauth/seller.mjs';
import {readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,createCipheriv,publicEncrypt,constants,scryptSync} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const publicKey="-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmrxELPEfbtn9+0cujx9e\nloYBiVSSUz4dxaM6dvpzbZ9zVxM+Y7pvlD1w1EdIHjv9fXE9gX8sfYsg4cCrDsYB\nxsfOWfcP5Wzg/PUSEmu3WEDLe7RCHmrYKRagNNfRnknF4XqmfULsN+O9FATS4gyZ\nyJlOa73PuODVc8A214JkbH7uwXyZIBomZRtPoJJRrRnjbg/vKwOPVq6jjtCT9cIf\nY3dkgJK8Cr0V2sn2Ufg7K2dZCjk4PKydudf7Lda0PaId6oRaHhTKfPXl88gze/A3\nVnXY/kvXC1bhUNlqhqA713kwujPubVlUKBHWohWwn1F7SMHE+Xh3Y5eQgV+fBjLb\njwIDAQAB\n-----END PUBLIC KEY-----\n";
const env=process.env, api='https://api.mercadolibre.com';
const assert=(x)=>{if(!x)throw Error('guard')};
const report=[];let stage='connect';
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
 const targets=new Set(["S0","S1","S2","S3","S4","S5","S6","S7","S8","S9","S10","S11","S12","S13","S14","S15","S16","S17","S18","S19","S20","S21","S22","S23","S24","S25","S26","S27","S28","S29","S30","S31","S32","S33","S34","S35","S36","S37","S38","S39","S40","S41","S42","S43","S44","S45","S46","S47","S48","S49","S50","S51","S52","S53","S54","S55","S56","S57","S58","S59","S60","S61","S62","S63","S64","S65","S66","S67","S68","S69","S70","S71","S72","S73","S74","S75","S76","S77","S78","S79","S80","S81","S82","S83","S84","S85","S86","S87","S88","S89","S90","S91","S92","S93","S94","S95","S96","S97","S98","S99","S100","S101","S102","S103","S104","S105","S106","S107","S108","S109","S110","S111","S112","S113","S114","S115","S116","S117","S118","S119","S120","S121","S122","S123","S124","S125","S126","S127","S128","S129","S130","S131","S132","S133","S134","S135","S136","S137","S138","S139","S140","S141"]);
 const hashes=new Map([["8cb731e53518df585d4891615accdb46ee8ccea75f7c2452a2c464a7264c798a","S0"],["2db1a1c1c07f3e9479956d2f11e45a96940d15fee5f7ce4a8ed990e3fb21aab1","S1"],["5b0e42c77cebc0153644a285d6c3ce815138946e303911e82f81058faca4afaa","S2"],["56d3abd780dbd76190085776eebcab95ed4e8386cc4a708d97bba3ef4e19893a","S3"],["762fca4b08da1611a97d479bf6f316345b2189138b75d438b74f2a35b9e1c5ea","S4"],["7a0982f02a64a36858d3250016b598df8dc3d2dab7253f144172eb001a495f4d","S5"],["205f0d1dce54b111c608b999cb6ce0832d461f9cc36d0a7936f701edbaee404c","S6"],["c9749abc4e53b70de22c5bb9d1e5915379cc7a6e78f1552f81638ed0c54d63b5","S7"],["a9e1af116b2cbe51592d60405a7515e45323868731e1fc177be876c8dca471e4","S8"],["7b281496723997151b8e149e478205c5ef3fb34fae89de8c76f92eb3bb2afab1","S9"],["4cc678504342e2104e8cc139fdf08aec95fba56836d2a091d374e90d62f198ac","S10"],["8d826b9c30ecaf5890edb40aeb271f92f7d04d4c6db7339968004bf26692c6b7","S11"],["d7374fc5f956f92b04ffa427c2e48459ec43c4e452c3880d4a644ac95fb96778","S12"],["8b236bd751dbe40320cff43fb3dc544584cd1fe176d461098dded7cfdc8ab2f8","S13"],["3656e924b7fb97debda7c08f28b297e20272078d6e16702280626eac3b4c5311","S14"],["95caa0fdc8415154cbe79096c9e03bb4c2383ef84e725422a45fe0c9a80350d8","S15"],["6738c32a4377abed4e20c120fd8de317fd24c61a6262f42f9043cd634b349800","S16"],["d3bf4de7bb13801910a4ad34449477f29c5e79950dcfb7125e5571a3eea947a0","S17"],["47fe263e205cc030a35256aa46d363e8a7c087ceb13d062c6e597c581e1f27d1","S18"],["46e7fb753689afc31efd372207fb666701b43a98ed8fd2b7b5972a83692fc133","S19"],["15cdd74d02f1ee8f01741d7486bd81cd2bbfa9311456e83f1c9f0d2930828e4b","S20"],["2855585d6a2503bdb8c70eeb6ba40b350bbdf8bbff38098824f18f1209eaf74e","S21"],["a3eded4df1ccfe640b5c278f39e074924c7adfcdcc690561209819a61dae1196","S22"],["2ddee05b65ca79a0ef20a9d1eaa04389e11644ede3b6b7af10a2e04a42e65869","S23"],["ddf7ad5075d06df0b01aaffbe54df72f840f3ee2220c826729ffb2abd26589eb","S24"],["ee4fd864467232de5a789889d59675cb97be5809acfa68a34d50ddbaa1f404bb","S25"],["d997d13355204481b32a24f1be7e9f9dcbc595a283b2dab1213afbabd5ebbf47","S26"],["9183985269e43ce985d00ae2c71935dcfd9b4dcfb9e5be88b7d3fede46f126e4","S27"],["0368130b652bd52858c8fa0b8f90110ffc14c13d8a2c0774fed3d35c76f63e6c","S28"],["8e02fb66864cf843602c07784e93cf822dab8b89fec7aac3fad6c7ed78df61cf","S29"],["8760582084d69eb31295aaf48a14b7c96bc2867349f96c1ede6072236752fcdc","S30"],["6238200bf03af477d337362b1efffa7568b3c1aa101672cfd1d6dcc2dc087b0b","S31"],["2838927876d05c5701bb293fa4c770c0da7264ff83b918a28a59a54e9858b9c4","S32"],["c26ad4b04893ed549d493ae55c56a37eaa76878f43d8dee7dbfd9623bb0ddd94","S33"],["28e00a66fef5d1ef6f74722837a14e9b7b0b0e336d12e1e2a096db02aeeed6ee","S34"],["baf174f123782e11c1b4ee9962fdd5bbe05c4ba8b278bc72bbc7fbdc1290349b","S35"],["757d925c5e45997eb31747a7be8b31c2a70a3af970d5ca3417fe5ce4f54360ba","S36"],["413a7606c4f1f26550b16f1630da5d2d58707b89d387c25b8c8b5733a052172c","S37"],["6ce558eccdf8ef58414cb7a5d55eedae2cce16db5d66ba755152803eee3e59ce","S38"],["7b7cdf6f0411e2abc6264f169b0fabd06f03cfb4dcb67ea5d5d1f753d851e331","S39"],["70ca9d7efe1220d840a6554ba0cac66e49ce3c84092c7688d1bbaa0d31dfb14e","S40"],["9fcd4af6a385ba13842e0f0196d14592e80931723fdf45e669a2f916257974db","S41"],["a4e4a1ea398cf6cbb3e92c8c84515c0d14b1c69d0012c35fe7b77714b8127326","S42"],["7a72da77b57dc53ee47f0db62207a42db0e49f1f8a9bde01763a256e1efd5be8","S43"],["d2bb154cea09f4c0f0be1d48b9b73adf851177e1e0f287893dbd93e288cc8912","S44"],["29ed63fce4b4dce86385f21fa5b537d4136e02df91143b824681f69296b40b53","S45"],["c8ab329220b1140244cfff480e91dc70d54112c11822c49c4e45a65bf121eb08","S46"],["092afcc4061131b7ba09e4fd88f177dd694e24f73fa77788f095a56dfd121f88","S47"],["ba2b967a6bcbc8e5890b3436aa4627a5f9e488252e15f882e66d2bd1640afa83","S48"],["738a32d02c5b6edbadaa588c39b4b623239819e40b6366681353342d0ae3e9e9","S49"],["f0b336229e67fee895c8a4b6d8c0baf13864519252b6179fc72298baba3439a8","S50"],["f3f8d8c32ecfe8db99ec933f809e8d07fb02e1f58e22cde3151f9175e416c68d","S51"],["979aa68c5b129226b01d4ce08a058c48c8990867756b9c5a7a7479584e85c149","S52"],["a920401b7dfe1a49f385539ec3572380b4aba1fb6aa4d745637105cd6ebaa9a3","S53"],["45095ddbfcce1d19d54d07a2ed1322b368b768418f8dfec38c1aa9d39cb00bd9","S54"],["cfa255c17ac5558d54315dcfc65274a1297193118b92f05f081123778ea34b4f","S55"],["564f8d9f87d22677141f91d045b15cecf6b22d134a0470d562770edce74f28b2","S56"],["b4d1026b4e4d072ac068932988c1d6c6d7b5ca96821415dc2cf5a49fd3747036","S57"],["1ddf5dbe6cb53310c8730c5e67ce9e0baa924f396024b2dcc7e84bc32e8c458e","S58"],["9ccaf91604fa4b3529636267b6030b59d890f7a424ac677f9ecdb76ee2a853d6","S59"],["2bdbea37be4b2599044db0e5f20e33182bfe774acad9e31758f63dbb39bfcf13","S60"],["c33fd9ffb223a34096b32c2eeda298e9f1431616288d1887003f7e241ff2203b","S61"],["f1dbbe8646e9c6b4c149a270baa2926a840806adf7725bd4109b44e29a643f02","S62"],["89db27195fd4185de26e004325e24c3e4eee796e90863cba29c4a81c27891611","S63"],["36a03f9f3d603590b2f6dc277fe0b9f31a34aa0fd432a354cdc125dc7795ac15","S64"],["2a2c7cd7b075f7b2e62a5f11976f1345154c3943b1af0559c2283a7c75a74d0c","S65"],["7ed0ac4487c1c0f6a8ed9903f8864486e351f49a35c67ce8dd383f8524d3c372","S66"],["a17efd386e572146e631792171dcbe44ecd459618c6332ac4a0c75d7c4de6a0f","S67"],["38e149364ae3a4ab115783d5cfb8114c2b4ae46146387f01f253684c39287a9c","S68"],["3bbf56fa898c5fa87c0ad58dcceaebebf1a34d42e5335c7cdf28ef5ec22024b4","S69"],["2258925cc2e809a452d18184821aeb4a54379afe4381da1b37ad42587809b4f6","S70"],["b5cca813737ca75644ae28130163d35b0de016bafdcafa4c02fb541e2c52c450","S71"],["6229db264c5eba9c4da31149b5d5072e77838342dd0e2640203e5a0a353c47d0","S72"],["dd101b8fb5de1f65275bc464f8dd379d4ec776959f502798498e032d1717b87c","S73"],["fc7c8feaa451b101fbc47085339598e76d6b7108304fe475edb195c2197926db","S74"],["3015b1f0a4cf47bbc325657c32655f48d53e96004cb97f4b05dd096c43115449","S75"],["d8398269f43cb72056aa72054addf46e7dd5f320690167526ec13347217b50a8","S76"],["a09326a46ebdcbde05acc3d409785f46666397d8c58d136c6b6e8f4177544b53","S77"],["df538d32b382ffd738f6c161e86484a9ea13b68b0fd67fdd12b09b21061be121","S78"],["9ee2b701f138694fa55d50d828d6f17f23114d87f43d90e387a8bc6365e31371","S79"],["fcce90d95ea5edec4912617c8f5118a80274c4a6a3958827d74ff449fee06638","S80"],["be5371f9e23549a97efb326132792551f14669fb25b67a677bcde034d060088f","S81"],["c66637f2880dc222427e941d0561bc2abf76eb32bc6894f4b5ca9acec88f3303","S82"],["e638a1789f98e03c98fb4f12622cda97b40317f4294a241ee26f23a04f3dc509","S83"],["deb2aedf4ee00b1850c180a9b4c5524f6fa1417e9e99f9343ed3ff0c1b95d910","S84"],["72c1413922cbec6b9630676813ed85e34a1fe608da3df81112b8c3280e92dbfd","S85"],["7ab27cbe4e50825b299af23355a9942239585a24aaee24e50509b8a8c29fb32f","S86"],["b65b03c6f3ac3d8f41666a971dd8c82091c69654f0a14b03436fa3bd7207ea1c","S87"],["f721ea0874adfd11faeb8966cd19d17095d9fc6eb9fd5f8af6e419bb5ee93ad4","S88"],["2691372f04962de1d805ea58331e23edb683c366ed730752d681a117f87dccab","S89"],["8307223122df33a4a1dd08e844254d740f8a640ded467a86313ff1cde1cd768a","S90"],["a169d696bfb1153b351bfd685baaaee84d100622455c43965afca044e8e02b6f","S91"],["8a3a2a20faf175da132d44930d41be0f15f6429dee69168a6c51fe5aa4a8cc0e","S92"],["55fff89b199a397497922dcb5e97ae04a5a2901a19132d14a3d7f94b82893f51","S93"],["6c886816bfb7286bdc662d55f8ba593c3f93ff98ab599267a750a05650ff58e6","S94"],["5e8ad3536178f394162ab72185fb3f8853797d98bb4cdac069971f186af8ed44","S95"],["58d54537e52999e4cc2badc958cc632cb3fb9c0f52683d455cd0357d04ad0011","S96"],["010495a7808773d2ea122712a603ccb1b122780d38df243eb4dcd7129430dcd4","S97"],["1bb6feb7cf12f5e2023a6b607fa1ebab255a632b3bcc53aff19daa422c9d37ff","S98"],["46b1ba7ef219e3de7c69d86d351949d08377d236532d18ce829356ef2fe058b3","S99"],["2709a5d07e6244f7e9a49da69b503fedccb95db57796a1997ed2f1d78f3fde9e","S100"],["2d7a37fb3518df59319240e882add6442ab0796bf0ac3de73576e3ad0c6a8dd4","S101"],["879b11c13e026b2ede3d1664107083ce9ccb0c9258557e9c5ef9764dd034e0e5","S102"],["58898ae856842576770b9bdc37b010083bb5b1fba0a35a769e92de252b3a02a2","S103"],["cbdf522ab247b3f9dd4aa6436636623247667ae9f4973decc5275e23dcb78a4c","S104"],["8a9d4f1aa8d9729fc75abf760570474b992fccfcc1e5d798e27bc28d1b391f17","S105"],["27d1de0bf2f68b06b536a49b5553e2200d82aa8df88ad26e83811d650d53a730","S106"],["7fb414cb717b973325a4c462be0b53f944fb78907777b33b6e94b74b64e34bbe","S107"],["2bfcf5381d8b2f26c342e1c188784d76cbf9fd3f89a5c9c886692fc432dbb215","S108"],["fb4dfeca1547eb6d326c89cd41dcb6b2a40f604d03db936607d70fb9d8510d06","S109"],["c7c359d58a8925cdf198101244e9b115b735c22dcb0f90ca228e82ca1b62cbfa","S110"],["2047b5d9a4e108c9ddedaca7f3bdb13d07c7db0bf230bbdcc6327ce489d1f74e","S111"],["7eedf24fee8e84a9e8a48a89ca6ddc7cd0f42b51824ca5a1f33dea0fd22e24e5","S112"],["4496ca952ca86dc1525baed3a5934e714aee42b2b4e5473c7a557020d5b193d5","S113"],["f93abe8ab661f5453a2d05975e7c02581aa0d354c8da436aec741284dd33ea8e","S114"],["cda63ae5a56032395cc63cfed62e44776a4775ebc22f3874fb59a472ad1cd272","S115"],["a5f73f297b2e5707c6ab8f9bbbcf6377d4bf2e9e0eae37f81915e8db4efb0af4","S116"],["03bdd643805503877517e3246456ac82109b8b252e2823ac8f785d3e75c09bef","S117"],["22e941ce841a0e25cbdab07856779c58256a6fad6d6ac04eb0761b020dc01506","S118"],["7b06d56f0dec6f5a64f351daec453df8aa2001a4aecaba6a6708c2c17a074ff6","S119"],["86a6f474f0e64f37652b9eeacfcef2b8e5aae81108c98ac1389907b2e024296a","S120"],["e3f14e385248c293645589ef4605cb16eaf222fc2413b397de49c6e51e332a84","S121"],["ee2cd2843a6a12bf1f5fa29cc6866b2204dbbf863e657d9cef2740d503595d14","S122"],["b8207d02d705de58d7d95dc1cf8676f528b8e0448ecbe540185212821429811b","S123"],["d33c63526316b3ef5f8c969d18da9b8e0df15f1758a3cf701163d5295b8cc2a2","S124"],["a04a954efe01a3bdc1c5fb01fb5e6484b6780ac783c3f000eec5d6b5b181010f","S125"],["6eef9b4e126bebed33467d8ac5b6fd96490f915448da939f2d2f38a82169a285","S126"],["fb1b892e23f70d464022b71cf1567d9a907054e6d2fed3eaedc4da72c8b65029","S127"],["5cd14c065ffcccfe3998597d653c5dfcec64186f52d2dbd6dfd6bbb41eb39d22","S128"],["7bc59142c97352d368d4536901889f6859273c423984027b0d6c511481db24cc","S129"],["1b29ab68e6f938bed716580e0ca00b52b9ba15ba2ffb9f9b731016699c118303","S130"],["425ed76f5955781f2bc8760065b02b523250e51cfa6cb4edf3773c3f538707bf","S131"],["ff793c12e6274ceed97bcf25e2e4e650f1032e75889a7d4c7ef387cfcbc9daef","S132"],["154e375059cbcc538d7f837ef9ff82958d0c742823739098a16ad674e4c3a367","S133"],["cc682a5a28a088b1d6cb5aa1a4a44b08fa6e007db01c033ac6dbda83f5d2303a","S134"],["d2723181ccbed2ca5907d9926e29f55580b87232260f7ade56dd559bcd5f73ed","S135"],["2981b421697b640523c39c39bf6694386182b00f3b12769329d876a2cc20acd6","S136"],["b16dd2f22404901ac30e9bd6064c8ef1725960d98494edb1b46eee92286275ae","S137"],["5dc8c19dc7115dc0bb5315a31d2f89d0c1988075dd74085a8bea6a593f1b4aeb","S138"],["1960c546f1781be572aab01554916cf69b727a366e97c55d1aa78fa8e97125d0","S139"],["c370de0dc7f286bda85ce39b675598303a246dcf8157eac0f4f017b6251dc71a","S140"],["e83ed5d723a7c858fb21f8284262bd4fe41c33a8cff1af1f6fee434389d3fd3f","S141"]]), cache=new Map();
 const norm=s=>{if(typeof s!=='string'||!/^\s*\d{1,2}[- ._–]?\d{4,8}\s*$/.test(s))return;const n=String(Number(s.replace(/\D/g,'')));if(!cache.has(n))cache.set(n,hashes.get(scryptSync(n,'c29dae2a28b43b27d50de6b1e179c82c698232f755944aaa34ec792e88c37c37',32,{N:8192}).toString('hex')));return cache.get(n)};
 const sku=o=>{
   const vals=[...(o.attributes||[]).filter(a=>a.id==='SELLER_SKU').map(a=>a.value_name),o.seller_custom_field].filter(Boolean);
   const normalized=new Set(vals.map(v=>norm(v)));
   if(normalized.size!==1||normalized.has(undefined))return null;
   const s=[...normalized][0];return targets.has(s)?s:null;
 };
 const secret=env.MELI_CLIENT_SECRET;
 await run({secret});
 const relay=relayClient(); const initial=await relay('read');
 const {seller,envelope,version}=initial, grant=cipher(secret,seller).open(envelope);
 assert(!grant.pending && grant.access_token && grant.expires>Date.now()+60000);
 const token=grant.access_token;
 async function req(path,method='GET',body,stockVersion){
   stage=path.split('?')[0].replace(/\d+/g,'#');assert(grant.expires>Date.now()+15000);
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
   const batch=all.slice(i,i+20);let data;try{data=(await req('/items/bulk?ids='+batch.join(',')+'&include_internal_attributes=true')).data;}catch(e){if(e.status!==403)throw e;data=[];}
   const entries=Array.isArray(data)?data:data.results;
   assert(Array.isArray(entries));
   const map=new Map();
   for(const entry of entries){if((entry.status_code??entry.code)!==200)continue;const item=entry.body;assert(batch.includes(item?.id)&&!map.has(item.id)&&ownerCheck(item));map.set(item.id,item);}
   for(const id of batch){
     let x=map.get(id);
     if(!x){try{x=(await req('/items/'+id+'?include_internal_attributes=true')).data;}catch(e){if([403,404].includes(e.status)){report.push({status:'ITEM_UNAVAILABLE',id});continue;}throw e;}}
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
  try{const s=(await req('/users/'+seller+'/items/search?user_product_id='+up+'&limit=50')).data;assert(Array.isArray(s.results)&&s.paging?.total===s.results.length);for(const id of s.results){if(!seenIds.has(id)){const x=(await req('/items/'+id+'?include_internal_attributes=true')).data;assert(ownerCheck(x));rows.push(x);seenIds.add(id)}}}catch(e){groups.set(up,[{variation:true}])}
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
     if(matched.some(k=>Number(k.slice(1))>=137)){row.status='CHECK_ONLY';row.before=fresh.available_quantity;continue;}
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
try{await main();}catch(e){report.push({status:'OPERATION_STOPPED',line:e.stack?.split('\n')[1]?.match(/:(\d+):\d+/)?.[1],stage,reason:e.name,http:e.status||null});console.error('Private inventory operation stopped; inspect encrypted result.');process.exitCode=1;}finally{finish();}
