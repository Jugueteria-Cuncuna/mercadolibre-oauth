import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {cipher} from '../oauth/seller.mjs';
import {exportCatalog} from '../export/catalog.mjs';
import {performance} from './collect.mjs';

const example={entity_id:'MLCU1',score:0,buckets:[{key:'USER_PRODUCT',variables:[{rules:[
  {status:'PENDING',key:'UP_HAS_GTIN',mode:'WARNING',wordings:{label:'Revisar código',link:'private'}},
  {status:'COMPLETED',key:'OTHER'}
]}]}]};
test('ignores unrelated offers, keeps a zero score and does not copy raw responses',()=>{
  assert.equal(performance(example,'MLCU2',[]),null);
  const quality=performance(example,'MLCU1',[]);
  assert.equal(quality.score,0);
  assert.deepEqual(quality.pending,[{key:'HAS_GTIN',warning:true,listing:null,label:'Revisar código'}]);
});
test('manual audit reuses GET and grant checks, groups products and avoids publishing descriptions',async t=>{
  const directory=mkdtempSync(join(tmpdir(),'mlc-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const secret='test-credentials',seller='123',ops=[],requests=[];
  const envelope=cipher(secret,seller).seal({access_token:'synthetic-token',expires:Date.now()+60000});
  const relay=async op=>{ops.push(op);return {seller,envelope,version:1};};
  const ids=['MLC1','MLC2','MLC3'];
  const http=async(url,opts)=>{
    assert.equal(opts.method,'GET');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer synthetic-token');
    const u=new URL(url);
    assert.equal(u.origin,'https://api.mercadolibre.com');
    const p=u.pathname;
    requests.push(p);
    if(p==='/users/me')return Response.json({id:123,site_id:'MLC'});
    if(p.includes('/items/search'))return Response.json({paging:{total:3},results:ids});
    if(p==='/items/bulk')return Response.json(ids.map(id=>({status_code:200,body:{id,site_id:'MLC',seller_id:123,
      user_product_id:'MLCU1',category_id:'MLC777',status:id==='MLC3'?'closed':'active'}})));
    if(p==='/categories/MLC777/attributes')return Response.json([{id:'A',tags:{required:true}},{id:'B',tags:{hidden:true}}]);
    if(p==='/user-product/MLCU1/performance')return Response.json(example);
    if(p==='/items/MLC1/description')return Response.json({plain_text:'sensitive description'});
    if(p==='/items/MLC2/description')return new Response('',{status:404});
    throw Error('Unexpected route');
  };
  assert.equal(await exportCatalog({http,relay,secret,directory,audit:true,sleep:async()=>{}}),3);
  assert.deepEqual(ops,['read','read']);
  assert.equal(requests.filter(p=>p.endsWith('/performance')).length,1);
  assert.equal(requests.filter(p=>p.endsWith('/attributes')).length,1);
  const raw=readFileSync(join(directory,'evidence.json'),'utf8');
  assert.doesNotMatch(raw,/synthetic-token|sensitive description|private/);
  const result=JSON.parse(raw);
  assert.equal(result.categories.MLC777.length,1);
  assert.deepEqual(result.descriptions,{MLC1:'presente',MLC2:'sin respuesta (404)'});
});
