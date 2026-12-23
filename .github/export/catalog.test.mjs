import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {cipher} from '../oauth/seller.mjs';
import {exportCatalog} from './catalog.mjs';

function fixture(t, n = 1) {
  const directory = mkdtempSync(join(tmpdir(), 'catalog-'));
  t.after(() => rmSync(directory, {recursive:true,force:true}));
  const seller = '987', secret = 'fixture-secret';
  // Already inside the normal renewal window. Export must never refresh.
  const box = cipher(secret, seller);
  const grant = {access_token:'fixture-access', refresh_token:'fixture-refresh', expires:60000};
  const ids = Array.from({length:n}, (_,i) => 'MLC' + (100000 + i));
  const calls = [], ops = [];
  const item = id => ({id, seller_id:987, site_id:'MLC', price:7000, title:'Muñeca', available_quantity:0,
    access_token:grant.access_token, shipping:{address:'private'}, attributes:[{name:'Color',value_name:'Azul'}]});
  const f = {directory, secret, grant, ids, item, calls, ops, now:()=>0,
    sleep:async()=>{}, saved:{seller, envelope:box.seal(grant), version:3},
    relay:async op => {ops.push(op); assert.equal(op,'read'); return {...f.saved};},
    http:async (url, options)=>{
      assert.equal(options.method, 'GET');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, 'Bearer fixture-access');
      const u = new URL(url);
      assert.equal(u.origin, 'https://api.mercadolibre.com');
      calls.push(u.pathname);
      const response = f.intercept?.(u);
      if (response) return response;
      if (u.pathname === '/users/me') return Response.json({id:987,site_id:'MLC'});
      if (u.pathname === '/users/987/items/search') {
        assert.equal(u.searchParams.get('search_type'),'scan');
        const cursor = u.searchParams.get('scroll_id');
        const start = cursor ? Number(cursor.split('+/=')[1]) : 0;
        return Response.json({paging:{total:n},results:ids.slice(start,start+50),scroll_id:'scan+/='+(start+50)});
      }
      if (u.pathname === '/items/bulk') {
        const keys = u.searchParams.get('ids').split(',');
        assert.ok(keys.length <= 20);
        return Response.json(keys.reverse().map(id=>({status_code:200,id,body:f.item(id)})));
      }
      assert.match(u.pathname,/^\/items\/MLC[0-9]+$/);
      return Response.json(f.item(u.pathname.split('/').at(-1)));
    }};
  return f;
}

test('scan 1,031 distinct listings, reorder batches and verify the same stored grant', async t => {
  const f = fixture(t,1031);
  assert.equal(await exportCatalog(f),1031);
  assert.deepEqual(f.ops,['read','read']);
  assert.equal(f.calls.filter(p=>p==='/items/bulk').length,52);
  const data = readFileSync(join(f.directory,'products.jsonl'),'utf8');
  assert.doesNotMatch(data,/private|fixture-|seller_id|access_token/);
  const rows = data.trim().split('\n').map(line=>JSON.parse(line));
  assert.deepEqual(rows.map(r=>r.id),f.ids);
  assert.equal(rows[0].available_quantity,0);
  assert.equal(rows[0].title,'Muñeca');
});
test('empty seller account is a valid zero-row export', async t => {
  const f = fixture(t,0);
  assert.equal(await exportCatalog(f),0);
  assert.equal(readFileSync(join(f.directory,'products.jsonl')).length,0);
});
test('bounded throttling retry and missing bulk result use GET only', async t => {
  const f = fixture(t);
  let attempt=0;
  f.intercept = u => u.pathname==='/items/bulk' &&
    (++attempt === 1 ? new Response('',{status:429}) : Response.json([]));
  assert.equal(await exportCatalog(f),1);
  assert.equal(f.calls.at(-1),'/items/MLC100000');
});
for (const [name, configure] of Object.entries({
  expired:f=>{f.now=()=>60001;},
  pending:f=>{f.saved.envelope=cipher(f.secret,'987').seal({pending:true});},
  seller:f=>{f.intercept=u=>u.pathname==='/users/me' && Response.json({id:321,site_id:'MLC'});},
  revoked:f=>{f.intercept=()=>new Response('sensitive',{status:401});},
  incomplete:f=>{f.intercept=u=>u.pathname.endsWith('/search') && Response.json({paging:{total:4},results:[]});},
  duplicate:f=>{f.intercept=u=>u.pathname.endsWith('/search') && Response.json({paging:{total:2},results:[f.ids[0],f.ids[0]]});},
  foreign:f=>{f.item=id=>({id,site_id:'MLC',seller_id:432});},
  leaked:f=>{f.item=id=>({id,site_id:'MLC',seller_id:987,title:f.grant.access_token});},
  changed:f=>{f.intercept=()=>{f.saved.version++;};}
})) test(name + ' fails without publication or token writes',async t=>{
  const f=fixture(t);
  configure(f);
  await assert.rejects(exportCatalog(f),error=>!error.message.includes('sensitive'));
  assert.deepEqual(readdirSync(f.directory),[]);
  assert.ok(f.ops.every(op=>op==='read'));
  if (name==='expired'||name==='pending') assert.equal(f.calls.length,0);
});

test('a confirmed expired GET restarts once with the rotated grant and only publishes final rows',async t=>{
  const {withRecovery}=await import('../oauth/seller.mjs');
  const f=fixture(t,0);
  const box=cipher(f.secret,'987');
  let posts=0,cycles=0;
  const relay=async(op,b)=>{
    if(op==='read')return {...f.saved};
    assert.equal(op,'save');
    assert.equal(b.version,f.saved.version);
    f.saved.envelope=b.envelope;
    return {version:++f.saved.version};
  };
  const http=async(url,opts)=>{
    if(url.endsWith('/users/me'))return {id:987,site_id:'MLC'};
    assert.equal(opts.method,'POST');
    posts++;
    return {user_id:987,access_token:'fresh',refresh_token:'next',expires_in:21600};
  };
  const count=await withRecovery(async relay=>{
    cycles++;
    return exportCatalog({...f,relay,http:async(url,opts)=>{
      assert.equal(opts.method,'GET');
      if(opts.headers.Authorization==='Bearer fixture-access')return Response.json({error:'expired_token'},{status:401});
      assert.equal(opts.headers.Authorization,'Bearer fresh');
      return Response.json(url.endsWith('/users/me')?{id:987,site_id:'MLC'}:{paging:{total:0},results:[]});
    }});
  },{secret:f.secret,relay,http,report:async()=>{},now:f.now,sleep:f.sleep});
  assert.deepEqual([cycles,posts,count],[2,1,0]);
  assert.equal(box.open(f.saved.envelope).refresh_token,'next');
});
