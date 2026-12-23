// Map the seller's own stock locations. Never copy address or contact fields.
export function selectWarehouse(locations, store, fail) {
  fail(locations.length>0, 'No seller warehouse found.');
  const ids=new Set();
  for(const loc of locations) {
    fail(/^\d+$/.test(loc.store_id) && /^[A-Za-z0-9_-]+$/.test(loc.network_node_id) &&
      loc.network_node_id!=='undefined' && loc.network_node_id!=='null' && !ids.has(loc.store_id),
      'Unexpected or duplicate warehouse ID.');
    ids.add(loc.store_id);
  }
  fail(store || locations.length===1,'Multiple seller warehouses. Supply store_id in the CSV.');
  const selected = store ? locations.find(loc=>loc.store_id===store) : locations[0];
  fail(selected,'Unknown warehouse for this seller.');
  return selected;
}

export async function stores(seller, get, check) {
  const page=await get('/users/'+seller+'/stores/search?tags=stock_location');
  check(Array.isArray(page.results) && page.paging?.total===page.results.length,'Incomplete store lookup.');
  return page.results.filter(r=>r.status==='active' && String(r.user_id)===seller && r.tags?.includes('stock_location'))
    .map(r=>({store_id:String(r.id),network_node_id:String(r.network_node_id)}));
}

export async function warehouseStock(item, seller, store, quantity, get, check) {
  const up=item.user_product_id;
  check(/^MLCU\d+$/.test(up),'Listing lacks a User Product ID.');
  const path='/user-products/'+up+'/stock';
  const {data,version}=await get(path,true);
  check(data?.id===up && String(data.user_id)===seller && Array.isArray(data.locations),
    'Unexpected stock owner or User Product.');
  check(typeof version==='string' && /^\d+$/.test(version),'Missing stock version.');
  const locations=data.locations.filter(l=>l.type==='seller_warehouse').map(l=>{
    check(Number.isSafeInteger(l.quantity) && l.quantity>=0, 'Invalid warehouse quantity.');
    return {store_id:String(l.store_id),network_node_id:String(l.network_node_id),quantity:l.quantity};
  });
  const selected=selectWarehouse(locations,store,check);
  if(selected.quantity===quantity) return null;
  return {path:path+'/type/seller_warehouse',version,
    before:{locations},body:{locations:locations.map(l=>l===selected ? {...l,quantity} : l)}};
}
