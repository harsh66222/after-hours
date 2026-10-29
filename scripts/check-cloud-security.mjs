import assert from 'node:assert/strict';
const base=process.env.CHECK_BASE_URL||'http://127.0.0.1:3219';
async function call(path,body,origin=base){const r=await fetch(base+'/api/'+path,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json',Origin:origin},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()};}
const catalog=await call('catalog');assert.equal(catalog.status,200);assert.equal(catalog.data.demo,false);assert.equal(catalog.data.checkoutEnabled,false);assert.ok(catalog.data.products.length>=3);assert.ok(catalog.data.products.every(p=>p.rating.count===0));
assert.equal((await call('admin/data')).status,401);
const session=await call('admin/session');assert.equal(session.data.setupRequired,false);assert.equal(session.data.authenticated,false);
assert.equal((await call('admin/setup',{})).status,403);
assert.equal((await call('admin/product',{})).status,401);
assert.equal((await call('payments/demo',{})).status,403);
assert.equal((await call('orders',{})).status,503);
assert.equal((await call('admin/login',{},'https://unrelated.example')).status,403);
assert.equal((await call('reviews',{})).status,403);
const form=new FormData();form.set('file',new Blob(['test']),'test.png');assert.equal((await fetch(base+'/api/admin/upload',{method:'POST',headers:{Origin:base},body:form})).status,401);
console.log('Cloud checks passed: live catalog, no invented ratings, private admin data, disabled public setup, blocked unauthenticated writes/uploads, closed checkout, blocked demo payments and cross-origin requests.');
