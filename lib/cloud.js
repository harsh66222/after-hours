import {NextResponse} from 'next/server';
import {randomBytes} from 'node:crypto';
import sharp from 'sharp';
import {parseProduct} from './products';
import {ratingSummary} from './worlds';

const reply=(value,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store'}});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
function config(){
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw fail('Cloud database is not configured.',503);
 return {url,key};
}
async function request(path,{token,method='GET',body,headers={}}={}){
 const {url,key}=config();
 const response=await fetch(url+path,{method,cache:'no-store',signal:AbortSignal.timeout(15000),headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await response.text();let data;try{data=text?JSON.parse(text):null;}catch{throw fail('Unexpected cloud response.',502);}
 if(!response.ok)throw fail(response.status===401||response.status===403?'Please sign in with an authorised admin account.':'Cloud request failed. Please retry or contact the store.',response.status===401||response.status===403?401:502);
 return data;
}
async function admin(req){
 const token=req.cookies.get('ah_cloud_access')?.value;
 if(!token)throw fail('Please sign in.',401);
 // The Auth server verifies the token; never trust decoded browser claims alone.
 await request('/auth/v1/user',{token});
 if(!await request('/rest/v1/rpc/is_store_admin',{token,method:'POST',body:{}}))throw fail('This account does not have store admin permission.',403);
 return token;
}
const orderView=o=>({id:o.id,createdAt:o.created_at,customer:o.customer,items:o.items,total:Number(o.total),payment:o.payment,status:o.status,tracking:o.tracking,demo:false});
const reviewView=r=>({id:r.id,productId:r.product_id,name:r.name,title:r.title,text:r.text,rating:r.rating,createdAt:r.created_at,demo:false,example:false});
export async function cloudGet(req,route){
 try{
  if(route==='catalog'){
   const [products,settings,reviews]=await Promise.all([request('/rest/v1/products?select=*&active=eq.true&order=id.asc'),request('/rest/v1/store_settings?select=story&id=eq.true'),request('/rest/v1/store_reviews?select=product_id,rating&approved=eq.true')]);
   return reply({products:products.map(p=>{const {created_at,character,...safe}=p;return {...safe,price:Number(p.price),...(character?{character}:{}),rating:ratingSummary(reviews.filter(r=>r.product_id===p.id))};}),story:settings[0]?.story||'',demo:false,checkoutEnabled:false});
  }
  if(route==='admin/session'){
   try{await admin(req);return reply({authenticated:true,setupRequired:false,cloud:true});}catch(e){if(e.status===401||e.status===403)return reply({authenticated:false,setupRequired:false,cloud:true});throw e;}
  }
  if(route==='admin/data'){
   const token=await admin(req);
   const [products,orders,settings,reviews]=await Promise.all([request('/rest/v1/products?select=*&order=id.asc',{token}),request('/rest/v1/store_orders?select=id,created_at,customer,items,total,payment,status,tracking&order=created_at.desc',{token}),request('/rest/v1/store_settings?select=story&id=eq.true',{token}),request('/rest/v1/store_reviews?select=*&approved=eq.false',{token})]);
   return reply({products:products.map(p=>({...p,price:Number(p.price),character:p.character||undefined})),orders:orders.map(orderView),story:settings[0]?.story||'',reviews:reviews.map(reviewView),cloud:true});
  }
  if(route.startsWith('reviews/')){
   const id=encodeURIComponent(route.slice(8));
   return reply({reviews:(await request('/rest/v1/store_reviews?select=*&approved=eq.true&product_id=eq.'+id+'&order=created_at.desc')).map(reviewView),demo:false});
  }
  if(route.startsWith('media/')){
   const name=route.slice(6);if(!/^[a-f0-9]{32}\.webp$/.test(name))throw fail('Image not found.',404);
   const {url}=config();const response=await fetch(url+'/storage/v1/object/public/perfume-images/'+name,{signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw fail('Image not found.',404);
   return new NextResponse(await response.arrayBuffer(),{headers:{'Content-Type':'image/webp','Cache-Control':'public,max-age=31536000,immutable','X-Content-Type-Options':'nosniff'}});
  }
  throw fail('Not found.',404);
 }catch(e){return reply({error:e.status?e.message:'Cloud service unavailable. Please retry.'},e.status||503);}
}
export async function cloudPost(req,route){
 try{
  if(route==='payments/demo')throw fail('Simulated payments are disabled on the cloud store.',403);
  if(['orders','orders/status','payments/create','payments/verify'].includes(route))throw fail('Checkout is not open yet. Payment integration is still being configured.',503);
  if(route==='admin/setup')throw fail('Public administrator registration is disabled. Use your provisioned store account.',403);
  if(route==='admin/upload'){
   const token=await admin(req);const form=await req.formData(),file=form.get('file');
   if(!file||!file.size||file.size>5*1024*1024)throw fail('Choose a JPG, PNG or WebP image up to 5 MB.');
   let bytes;try{const image=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:25000000});const meta=await image.metadata();if(!['jpeg','png','webp'].includes(meta.format))throw new Error();bytes=await image.rotate().resize({width:2000,height:2000,fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer();}catch{throw fail('Upload a valid JPG, PNG or WebP image.');}
   const {url,key}=config(),name=randomBytes(16).toString('hex')+'.webp';
   const response=await fetch(url+'/storage/v1/object/perfume-images/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'image/webp'},body:bytes,signal:AbortSignal.timeout(20000)});
   if(!response.ok)throw fail('Image upload failed.',502);
   return reply({url:'/api/media/'+name},201);
  }
  let body;try{body=await req.json();}catch{throw fail('Invalid request.');}
  if(!body||typeof body!=='object'||Array.isArray(body))throw fail('Invalid request.');
  if(route==='admin/login'){
   if(typeof body.email!=='string'||typeof body.password!=='string'||body.password.length>128)throw fail('Enter your email and password.');
   let session;try{session=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:body.email.trim(),password:body.password}});}catch{throw fail('Email or password is incorrect.',401);}
   const allowed=await request('/rest/v1/rpc/is_store_admin',{token:session.access_token,method:'POST',body:{}});
   if(!allowed)throw fail('This account does not have store admin permission.',403);
   const res=reply({ok:true});res.cookies.set('ah_cloud_access',session.access_token,{httpOnly:true,secure:process.env.NODE_ENV==='production'&&new URL(req.url).hostname!=='127.0.0.1',sameSite:'strict',path:'/',maxAge:Math.min(session.expires_in||3600,3600)});return res;
  }
  if(route==='admin/logout'){
   const token=req.cookies.get('ah_cloud_access')?.value;
   if(token)try{await request('/auth/v1/logout',{token,method:'POST'});}catch{}
   const res=reply({ok:true});res.cookies.delete('ah_cloud_access');return res;
  }
  if(route==='reviews')throw fail('Public reviews will open after launch. No fictional ratings are used in this cloud store.',403);
  const token=await admin(req);
  if(route==='admin/product'||route==='admin/products/create'){
   const creating=route.endsWith('/create');const existing=creating?[]:await request('/rest/v1/products?id=eq.'+encodeURIComponent(body.id)+'&select=*',{token});
   if(!creating&&!existing[0])throw fail('Product not found.',404);
   let product;try{product=parseProduct(body,existing[0]);}catch(e){throw fail(e.message);}
   await request('/rest/v1/products'+(creating?'':'?id=eq.'+encodeURIComponent(product.id)),{token,method:creating?'POST':'PATCH',body:product});
   return reply({ok:true,product},creating?201:200);
  }
  if(route==='admin/story'){
   const story=typeof body.story==='string'?body.story.trim():'';if(!story||story.length>5000)throw fail('Enter a story up to 5000 characters.');
   await request('/rest/v1/store_settings?id=eq.true',{token,method:'PATCH',body:{story}});return reply({ok:true});
  }
  if(route==='admin/order'){
   await request('/rest/v1/rpc/fulfil_store_order',{token,method:'POST',body:{order_id:body.id,new_status:body.status,new_tracking:typeof body.tracking==='string'?body.tracking.trim().slice(0,200):''}});return reply({ok:true});
  }
  throw fail('Not found.',404);
 }catch(e){return reply({error:e.status?e.message:'Cloud service unavailable. Please retry.'},e.status||503);}
}
