import test from 'node:test';
import assert from 'node:assert/strict';
import {cipher} from '../oauth/seller.mjs';
import {batch,parseCSV,inputCSV} from './batch.mjs';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const examples={
  import:'family_name;category_id;price;available_quantity;picture_url;sku\r\n"Muñeca; azul";MLC123;17000;4;https://example.org/item.jpg;0012',
  prices:'id,new_price\nMLC123,16000',
  inventory:'\ufeffid;new_quantity\r\nMLC123;0',
  update:'id,new_status\nMLC123,paused'
};
function fixture(op) {
  const secret='test-only-secret', seller='987', calls=[], ops=[], logs=[];
  const envelope=cipher(secret,seller).seal({access_token:'access-synthetic',refresh_token:'refresh-synthetic',expires:120000});
  const f={op,csv:examples[op],secret,now:()=>0,calls,ops,logs,log:m=>logs.push(m),
    stored:{version:11,seller,envelope},item:{id:'MLC123',site_id:'MLC',seller_id:987,user_product_id:'MLCU1',
      status:'active',family_name:'Original',price:15000,available_quantity:5,currency_id:'CLP'},
    relay:async op=>{ops.push(op);assert.equal(op,'read');return {...f.stored};},
    http:async(url,o)=>{
      const u=new URL(url);
      assert.equal(u.origin,'https://api.mercadolibre.com');
      assert.equal(o.headers.Authorization,'Bearer access-synthetic');
      assert.equal(o.redirect,'error');
      calls.push({method:o.method,path:u.pathname,body:o.body && JSON.parse(o.body)});
      if (f.hook) {
        const res=f.hook(u,o);
        if(res) return res;
      }
      if(o.method!=='GET')return Response.json({...f.item,...JSON.parse(o.body)});
      if(u.pathname==='/users/me')return Response.json({id:987,site_id:'MLC'});
      if(u.pathname==='/categories/MLC123')return Response.json({id:'MLC123',children_categories:[]});
      if(u.pathname==='/pricing-automation/users/987/items')return Response.json({items:[],paging:{total:0}});
      if(u.pathname.endsWith('/description'))return Response.json({plain_text:'Original'});
      assert.match(u.pathname,/^\/items\/MLC\d+$/);
      return Response.json({...f.item,id:u.pathname.split('/').pop()});
    }};
  return f;
}

for(const op of Object.keys(examples)){
  test(op+' preview uses only GET and rechecks the stored grant', async()=>{
    const f=fixture(op);
    const res=await batch(f);
    assert.equal(res.planned,1);
    assert.equal(res.writes,0);
    assert.ok(f.calls.every(c=>c.method==='GET'));
    assert.deepEqual(f.ops,['read','read']);
    assert.doesNotMatch(f.logs.join(' '),/synthetic|secret|Muñeca/);
  });
  test(op+' simulated apply needs matching confirmation and sends only planned fields',async()=>{
    const f=fixture(op);
    const {digest}=await batch(f);
    const res=await batch({...f,dryRun:false,confirmation:'APPLY '+digest});
    assert.equal(res.writes,1);
    const call=f.calls.at(-1);
    assert.equal(call.method,op==='import'?'POST':'PUT');
    assert.equal(call.path,op==='import'?'/items':'/items/MLC123');
    if(op==='import') {
      assert.equal(call.body.attributes[0].value_name,'0012');
      assert.equal(call.body.family_name,'Muñeca; azul');
    } else assert.deepEqual(call.body,{inventory:{available_quantity:0},prices:{price:16000},update:{status:'paused'}}[op]);
  });
}
test('only the chosen nonempty edits in a mixed CSV are selected',()=>{
  const text='id;new_price;new_quantity;new_description\nMLC1;15;;\nMLC2;;0;"línea 1\nlínea 2"';
  assert.deepEqual(parseCSV('prices',text),[{record:2,values:{id:'MLC1',new_price:'15'}}]);
  assert.equal(parseCSV('update',text)[0].values.new_description,'línea 1\nlínea 2');
});
test('description uses the description resource', async()=>{
  const f=fixture('update');
  f.csv='id;new_description\nMLC123;texto';
  const {digest}=await batch(f);
  await batch({...f,dryRun:false,confirmation:'APPLY '+digest});
  assert.deepEqual(f.calls.at(-1),{path:'/items/MLC123/description',method:'PUT',body:{plain_text:'texto'}});
});
for(const [name,setup] of Object.entries({
  'missing confirmation':f=>{f.dryRun=false;},
  'wrong confirmation':f=>{f.dryRun=false;f.confirmation='APPLY '+'0'.repeat(64);},
  'replayed write':f=>{f.dryRun=false;f.attempt='2';f.confirmation='APPLY '+'0'.repeat(64);},
  'duplicate header':f=>{f.csv='id,id,new_quantity\nMLC1,MLC2,4';},
  'blank rows':f=>{f.csv='id,new_quantity\nMLC1,';},
  'noninteger':f=>{f.csv='id,new_quantity\nMLC1,1.2';},
  'negative stock':f=>{f.csv='id,new_quantity\nMLC1,-1';},
  'shared pool':f=>{f.csv='id,new_quantity\nMLC1,2\nMLC2,3';},
  'unsafe input':f=>{f.csv='id,new_quantity,access_token\nMLC1,2,secret';},
  'other owner':f=>{f.item.seller_id=88;},
  'expired':f=>{f.now=()=>120000;},
  'stale CSV':f=>{f.csv='id,new_quantity,available_quantity\nMLC1,2,100';},
  'changed connection':f=>{f.hook=()=>{f.stored.version++};},
  'automation':f=>{f.op='prices';f.csv=examples.prices;f.hook=u=>u.pathname.includes('pricing-automation') &&
    Response.json({items:['MLC123'],paging:{total:1}});},
  'import with ID':f=>{f.op='import';f.csv='id;'+examples.import.replace('\r\n','\r\nMLC123;');},
  'expired token response':f=>{f.hook=()=>new Response('sensitive',{status:401});}
})){
  test(name+' fails without writes',async()=>{
    const f=fixture('inventory');setup(f);
    await assert.rejects(batch(f));
    assert.ok(f.calls.every(c=>c.method==='GET'));
    assert.ok(f.ops.every(op=>op==='read'));
  });
}
test('price changing between preview and apply invalidates confirmation',async()=>{
  const f=fixture('prices');
  const {digest}=await batch(f);
  f.item.price++;
  await assert.rejects(batch({...f,dryRun:false,confirmation:'APPLY '+digest}),/Preview again/);
  assert.ok(f.calls.every(c=>c.method==='GET'));
});
test('CSV export neutralizes spreadsheet formulas and preserves zeros',t=>{
  const dir=mkdtempSync(join(tmpdir(),'csv-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'data');
  writeFileSync(file,JSON.stringify({id:'MLC1',title:'=2+2',available_quantity:0,attributes:[{id:'SELLER_SKU',value_name:'00123'}]}));
  const proc=spawnSync('python3',['-I','.github/products/csv_tool.py','export',file,file+'.csv']);
  assert.equal(proc.status,0);
  assert.match(readFileSync(file+'.csv','utf8'),/MLC1;00123;'=2\+2;0;/);
});

test('one-line web form supports literal line breaks',()=>{
  assert.equal(parseCSV('prices',inputCSV('id;new_price\\nMLC1;1200'))[0].values.new_price,'1200');
});

function managed(op) {
  const f=fixture(op);
  const loc={store_id:'17',network_node_id:'CLP1',type:'seller_warehouse',quantity:12};
  f.locations=[loc,{...loc,store_id:'18',network_node_id:'CLP2',quantity:3}];
  f.version='9912345678901234567';
  f.hook=(u,o)=>{
    if(u.pathname==='/users/me')return Response.json({id:987,site_id:'MLC',tags:['warehouse_management']});
    if(u.pathname==='/users/987/stores/search')return Response.json({paging:{total:1},results:[
      {user_id:'987',status:'active',tags:['stock_location'],id:'17',network_node_id:'CLP1'}]});
    if(u.pathname==='/user-products/MLCU1/stock')return Response.json({id:'MLCU1',user_id:987,locations:f.locations},
      {headers:{'x-version':f.version}});
    if(o.method==='PUT')f.submittedVersion=o.headers['x-version'];
  };
  return f;
}
test('warehouse import resolves seller warehouse IDs, omits direct item stock',async()=>{
  const f=managed('import');
  const preview=await batch(f);
  assert.equal(preview.writes,0);
  await batch({...f,dryRun:false,confirmation:'APPLY '+preview.digest});
  const call=f.calls.at(-1);
  assert.equal(call.path,'/items/multiwarehouse');
  assert.equal(call.body.available_quantity,undefined);
  assert.deepEqual(call.body.stock_locations,[{store_id:'17',network_node_id:'CLP1',quantity:4}]);
});
test('warehouse inventory preserves siblings and exact x-version including large numbers',async()=>{
  const f=managed('inventory');
  await assert.rejects(batch(f),/Multiple seller warehouses/);
  f.csv='id,new_quantity,store_id\nMLC123,0,17';
  const preview=await batch(f);
  assert.equal(preview.writes,0);
  await batch({...f,dryRun:false,confirmation:'APPLY '+preview.digest});
  const call=f.calls.at(-1);
  assert.equal(call.path,'/user-products/MLCU1/stock/type/seller_warehouse');
  assert.equal(f.submittedVersion,f.version);
  assert.deepEqual(call.body.locations,[{store_id:'17',network_node_id:'CLP1',quantity:0},
    {store_id:'18',network_node_id:'CLP2',quantity:3}]);
});
test('changed stock version invalidates prior approval',async()=>{
  const f=managed('inventory');
  f.locations.pop();
  const preview=await batch(f);
  f.version='9912345678901234568';
  await assert.rejects(batch({...f,dryRun:false,confirmation:'APPLY '+preview.digest}),/Preview again/);
  assert.ok(f.calls.every(c=>c.method==='GET'));
});

function pictureFixture() {
  const f=fixture('update');
  f.op='pictures';
  f.csv='id;sku;expected_primary_id;new_primary_picture_url\nMLC123;18-123;111-MLC123_122026;https://yek5shop.sirv.com/products/test.jpg';
  Object.assign(f.item,{
    catalog_listing:false,catalog_product_id:null,variations:[],
    attributes:[{id:'SELLER_SKU',value_name:'18-123'}],
    pictures:[{id:'111-MLC123_122026'},{id:'222-MLC123_122026'}]
  });
  // SOI, SOF0 (baseline 1200x1200), EOI; header metadata fixture only.
  const jpg=Buffer.from('ffd8ffc0000b0804b004b001011100ffd9','hex');
  f.mediaHttp=async (url,opts)=>{
    assert.equal(url,'https://yek5shop.sirv.com/products/test.jpg');
    assert.equal(opts.redirect,'error');
    assert.ok(!opts.headers?.Authorization);
    return new Response(jpg,{headers:{'content-type':'image/jpeg','content-length':String(jpg.length)}});
  };
  f.hook=(u,o)=>{
    if(u.pathname==='/users/987/items/search') {
      assert.equal(u.searchParams.get('user_product_id'),'MLCU1');
      return Response.json({results:['MLC123'],paging:{total:1}});
    }
    if(o.method==='PUT') {
      assert.deepEqual(JSON.parse(o.body),{pictures:[{source:'https://yek5shop.sirv.com/products/test.jpg'},{id:'222-MLC123_122026'}]});
      f.item.pictures=[{id:'333-MLC123_122026',secure_url:'https://http2.mlstatic.com/D_333-MLC123_122026-O.jpg'},{id:'222-MLC123_122026'}];
      return Response.json(f.item);
    }
  };
  return f;
}

test('picture preview is read-only; apply replaces only first picture and verifies secondary IDs',async()=>{
  const f=pictureFixture();
  const {digest,writes}=await batch(f);
  assert.equal(writes,0);
  const r=await batch({...f,dryRun:false,confirmation:'APPLY '+digest});
  assert.equal(r.writes,1);
  assert.equal(f.calls.filter(c=>c.method==='PUT').length,1);
  assert.match(f.logs.join(' '),/Gallery verified/);
  assert.equal(f.item.pictures[1].id,'222-MLC123_122026');
  assert.equal(f.item.price,15000);
});
test('picture change refuses wrong SKU, shared product, catalog, variation, and stale primary',async()=>{
  for (const mutate of [
    f=>f.item.attributes[0].value_name='other',
    f=>{const old=f.hook;f.hook=(u,o)=>u.pathname.endsWith('/search')?Response.json({results:['MLC123','MLC124'],paging:{total:2}}):old(u,o);},
    f=>f.item.catalog_listing=true,
    f=>f.item.variations=[{id:1}],
    f=>f.item.pictures[0].id='999-MLC123_122026',
    f=>f.csv=f.csv.replace('yek5shop.sirv.com','127.0.0.1'),
  ]) {
    const f=pictureFixture(); mutate(f);
    await assert.rejects(batch(f));
    assert.ok(f.calls.every(c=>c.method==='GET'));
  }
});
test('picture update with changed bytes or gallery cannot reuse approval',async()=>{
  const f=pictureFixture(); const p=await batch(f);
  f.item.pictures[1].id='999-MLC123_122026';
  await assert.rejects(batch({...f,dryRun:false,confirmation:'APPLY '+p.digest}),/Preview again/);
  assert.ok(f.calls.every(c=>c.method==='GET'));
});
test('picture pending or changed secondary is not reported as verified',async()=>{
  const f=pictureFixture(); const p=await batch(f);
  const orig=f.hook;
  f.hook=(u,o)=>{ if(o.method==='PUT'){orig(u,o);f.item.pictures[1].id='999-MLC123_122026';return Response.json(f.item);} return orig(u,o);};
  await assert.rejects(batch({...f,dryRun:false,confirmation:'APPLY '+p.digest}),/Verify/);
  assert.doesNotMatch(f.logs.join(' '),/Gallery verified/);
});

test('an expired response to a product write stops without retry or rotation',async()=>{
  const f=fixture('prices');
  const {digest}=await batch(f);
  f.hook=(_,opts)=>opts.method==='PUT'?Response.json({error:'expired_token'},{status:401}):undefined;
  await assert.rejects(batch({...f,dryRun:false,confirmation:'APPLY '+digest}),/Stopped at record/);
  assert.equal(f.calls.filter(c=>c.method==='PUT').length,1);
  assert.ok(f.ops.every(o=>o==='read'));
});
