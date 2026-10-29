import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const root=process.cwd();

test('local storefront and commerce integration',async t=>{
 await mkdir(path.join(root,'work'),{recursive:true});
 const directory=await mkdtemp(path.join(root,'work','test-'));
 const port=3217;
 const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{cwd:root,env:{...process.env,AH_DATA_DIR:directory,AH_BACKEND:'local',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
 let log='';server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
 t.after(()=>server.kill());const base=`http://127.0.0.1:${port}`;
 let up=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/api/catalog')).ok){up=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}assert.ok(up,log);
 async function call(route,body,cookie,origin){const r=await fetch(base+'/api/'+route,{method:body!==undefined?'POST':'GET',headers:{...(body!==undefined?{'Content-Type':'application/json',Origin:origin||base}:{}),...(cookie?{Cookie:cookie}:{})},body:body!==undefined?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')};}
 let auth;
 await t.test('browser origin matches the visible Host despite Next URL normalisation',async()=>{assert.equal((await call('orders',null)).status,400);assert.equal((await call('orders',null,undefined,'http://localhost:'+port)).status,403);assert.equal((await call('orders',null,undefined,'http://127.0.0.1:9999')).status,403);const spoof=await fetch(base+'/api/orders',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.test','X-Forwarded-Host':'example.test','X-Forwarded-Proto':'https'},body:'null'});assert.equal(spoof.status,403);});
 await t.test('demo ratings are labelled, validate input and persist per product',async()=>{const first=await call('reviews/equus');assert.equal(first.status,200);assert.equal(first.data.reviews.length,3);assert.ok(first.data.reviews.every(r=>r.demo&&r.example));assert.equal((await call('reviews',{productId:'equus',name:'Test',title:'Rating',text:'Useful local feedback',rating:6})).status,400);assert.equal((await call('reviews',{productId:'missing',name:'Test',title:'Rating',text:'Useful local feedback',rating:5})).status,404);const saved=await call('reviews',{productId:'equus',name:'Local tester',title:'A lovely concept',text:'The gold horse and character story look beautiful.',rating:4});assert.equal(saved.status,201);assert.equal(saved.data.reviews.length,4);assert.equal(saved.data.reviews[0].example,false);assert.equal((await call('reviews/equus')).data.reviews.length,4);assert.equal((await call('reviews/aer')).data.reviews.length,3);assert.equal((await call('catalog')).data.products.find(p=>p.id==='equus').rating.count,4);});
 await t.test('all customer screens serve',async()=>{for(const page of ['/','/collection','/product/equus','/product/regalia','/product/aer','/story','/ritual','/bag','/checkout','/payment','/confirmation','/track','/support','/admin'])assert.equal((await fetch(base+page)).status,200,page);});
 await t.test('admin data requires login and cross-origin mutation is rejected',async()=>{assert.equal((await call('admin/data')).status,401);assert.equal((await call('admin/setup',{email:'admin@example.test',password:'test-password-12345'},null,'https://example.test')).status,403);assert.equal((await call('orders',null)).status,400);});
 await t.test('admin setup, hashed password, login and cookie',async()=>{assert.equal((await call('admin/setup',{email:'admin@example.test',password:'test-password-12345'})).status,200);assert.equal((await call('admin/setup',{email:'admin@example.test',password:'test-password-12345'})).status,409);assert.equal((await call('admin/login',{email:'admin@example.test',password:'wrong'})).status,401);const r=await call('admin/login',{email:'admin@example.test',password:'test-password-12345'});assert.equal(r.status,200);assert.match(r.cookie,/HttpOnly/i);auth=r.cookie.split(';')[0];assert.equal((await call('admin/session',undefined,auth)).data.authenticated,true);assert.ok(!(await readFile(path.join(directory,'store.json'),'utf8')).includes('test-password-12345'));});
 const customer={name:'Demo Customer',email:'demo@example.test',phone:'9000000000',address:'Sample address',city:'Mumbai',pin:'400001',state:'Maharashtra'};
 let order,token;
 await t.test('server calculates price and rejects invalid quantity',async()=>{assert.equal((await call('orders',{customer,items:[{id:'equus',quantity:-1}]})).status,400);const r=await call('orders',{customer,items:[{id:'equus',quantity:2,price:1}],total:1});assert.equal(r.status,201);assert.equal(r.data.order.total,4980);order=r.data.order;token=r.data.paymentToken;assert.equal(order.paymentToken,undefined);});
 await t.test('failure and cancellation preserve inventory, token required',async()=>{assert.equal((await call('payments/demo',{orderId:order.id,paymentToken:'wrong',outcome:'success'})).status,404);for(const outcome of ['failed','cancelled']){assert.equal((await call('payments/demo',{orderId:order.id,paymentToken:token,outcome})).data.order.payment,outcome);assert.equal((await call('catalog')).data.products.find(p=>p.id==='equus').stock,30);}});
 await t.test('successful payment decrements stock exactly once',async()=>{for(let i=0;i<2;i++)assert.equal((await call('payments/demo',{orderId:order.id,paymentToken:token,outcome:'success'})).data.order.payment,'paid');assert.equal((await call('catalog')).data.products.find(p=>p.id==='equus').stock,28);});
 await t.test('admin edits product and story, fulfils order',async()=>{const p=(await call('admin/data',undefined,auth)).data.products[0];assert.equal((await call('admin/product',{...p,price:2590,stock:28},auth)).status,200);assert.equal((await call('catalog')).data.products[0].price,2590);assert.equal((await call('admin/story',{story:'Updated local story.'},auth)).status,200);assert.equal((await call('catalog')).data.story,'Updated local story.');assert.equal((await call('admin/order',{id:order.id,status:'Dispatched',tracking:'DEMO-123'},auth)).status,200);const tracked=await call('orders/status',{orderId:order.id,paymentToken:token});assert.equal(tracked.data.order.status,'Dispatched');assert.equal(tracked.data.order.tracking,'DEMO-123');});
 await t.test('concurrent purchases cannot oversell',async()=>{const p=(await call('admin/data',undefined,auth)).data.products.find(p=>p.id==='aer');await call('admin/product',{...p,stock:1},auth);const pending=await Promise.all([1,2].map(()=>call('orders',{customer,items:[{id:'aer',quantity:1}]})));const results=await Promise.all(pending.map(r=>call('payments/demo',{orderId:r.data.order.id,paymentToken:r.data.paymentToken,outcome:'success'})));assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal((await call('catalog')).data.products.find(p=>p.id==='aer').stock,0);});
 let uploaded;
 await t.test('image uploads require admin, validate formats and serve safe image bytes',async()=>{
  async function upload(bytes,name,cookie){const form=new FormData();form.set('file',new Blob([bytes]),name);const r=await fetch(base+'/api/admin/upload',{method:'POST',headers:{Origin:base,...(cookie?{Cookie:cookie}:{})},body:form});return {status:r.status,data:await r.json()};}
  assert.equal((await upload('not-an-image','bad.png')).status,401);
  assert.equal((await upload('<svg xmlns="http://www.w3.org/2000/svg"/>','bad.svg',auth)).status,400);
  const png=await sharp({create:{width:40,height:60,channels:4,background:{r:180,g:110,b:50,alpha:1}}}).png().toBuffer();
  const r=await upload(png,'bottle.png',auth);assert.equal(r.status,201);uploaded=r.data.url;assert.match(uploaded,/^\/api\/media\/[a-f0-9]{32}\.webp$/);
  const image=await fetch(base+uploaded);assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/webp');assert.ok((await image.arrayBuffer()).byteLength>0);
 });
 await t.test('new bottles support draft, publication, unique slugs, images and custom characters',async()=>{
  const bottle={id:'midnight-bloom',name:'Midnight Bloom',description:'An original floral perfume for a quiet evening.',notes:'Rose · Iris · Musk',price:3490,stock:4,size:50,family:'Floral & Fresh',top:'Rose',heart:'Iris',base:'Musk',active:false,images:{},character:{character:'Nyx',title:'The Moon Gardener',story:'Nyx tends a garden beneath the moon.',realm:'Moon Garden',quote:'Let the night bloom.',image:uploaded}};
  assert.equal((await call('admin/products/create',bottle)).status,401);
  assert.equal((await call('admin/products/create',{...bottle,active:true},auth)).status,400);
  assert.equal((await call('admin/products/create',{...bottle,images:{front:'https://example.test/a.png'}},auth)).status,400);
  assert.equal((await call('admin/products/create',bottle,auth)).status,201);
  assert.equal((await call('admin/products/create',bottle,auth)).status,409);
  assert.ok(!(await call('catalog')).data.products.some(p=>p.id===bottle.id));
  const published={...bottle,active:true,images:{front:uploaded,back:uploaded}};
  assert.equal((await call('admin/product',published,auth)).status,200);
  const p=(await call('catalog')).data.products.find(p=>p.id===bottle.id);assert.equal(p.size,50);assert.equal(p.images.front,uploaded);assert.equal(p.character.character,'Nyx');assert.equal(p.rating.count,0);
  assert.equal((await call('reviews/'+bottle.id)).data.reviews.length,0);assert.equal((await fetch(base+'/product/'+bottle.id)).status,200);
  const persisted=JSON.parse(await readFile(path.join(directory,'store.json'),'utf8'));assert.equal(persisted.products.find(p=>p.id===bottle.id).images.front,uploaded);
  const ordered=await call('orders',{customer,items:[{id:bottle.id,quantity:1}]});assert.equal(ordered.status,201);assert.equal(ordered.data.order.total,3490);assert.equal(ordered.data.order.items[0].size,50);assert.equal(ordered.data.order.items[0].image,uploaded);
  assert.equal((await call('payments/demo',{orderId:ordered.data.order.id,paymentToken:ordered.data.paymentToken,outcome:'success'})).status,200);
  assert.equal((await call('catalog')).data.products.find(p=>p.id===bottle.id).stock,3);
 });
 await t.test('logout revokes the session',async()=>{assert.equal((await call('admin/logout',{},auth)).status,200);assert.equal((await call('admin/data',undefined,auth)).status,401);});
});
