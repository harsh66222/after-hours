import { NextResponse } from 'next/server';
import { randomBytes, createHash } from 'node:crypto';
import { transaction, hashPassword, checkPassword } from '../../../lib/db';
import {demoReviews,ratingSummary} from '../../../lib/worlds';
import {parseProduct,productImage} from '../../../lib/products';
import {storeImage,readImage} from '../../../lib/uploads';
import {cloudGet,cloudPost} from '../../../lib/cloud';
export const runtime='nodejs';
const attempts=new Map();
function error(message,status=400){return NextResponse.json({error:message},{status});}
function digest(s){return createHash('sha256').update(s).digest('hex');}
function auth(db,req){const token=req.cookies.get('ah_admin')?.value;if(!token)return false;return db.sessions.some(s=>s.token===digest(token)&&s.expires>Date.now());}
function sameOrigin(req){
 const origin=req.headers.get('origin');if(!origin)return true;
 try{
  // Next can normalise req.url to localhost even when the browser used 127.0.0.1.
  // Use the actual HTTP Host (including port), not the rewritten URL's hostname.
  // Do not trust arbitrary forwarded-host headers or allow both loopback aliases.
  const url=new URL(req.url),host=req.headers.get('host')||url.host;
  return origin===new URL(`${url.protocol}//${host}`).origin;
 }catch{return false;}
}
function clean(s,max=200){return typeof s==='string'?s.trim().slice(0,max):'';}
function viewOrder(o){const {paymentToken,...safe}=o;return safe;}
export async function GET(req,{params}){
 const route=(await params).path?.join('/')||'';
 if(process.env.AH_BACKEND==='supabase')return cloudGet(req,route);
 if(process.env.NODE_ENV==='production'&&(process.env.VERCEL||process.env.NETLIFY))return error('Cloud backend must be configured before this site can open.',503);
 if(route.startsWith('media/')){const data=await readImage(route.slice(6));return data?new NextResponse(data,{headers:{'Content-Type':'image/webp','Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}}):error('Image not found.',404);}
 return transaction(db=>{
  if(route==='catalog')return NextResponse.json({products:db.products.filter(p=>p.active).map(p=>({...p,rating:ratingSummary([...demoReviews(p.id),...db.reviews.filter(r=>r.productId===p.id)])})),story:db.story,demo:true});
  if(route.startsWith('reviews/')){const id=route.split('/')[1];if(!db.products.some(p=>p.id===id&&p.active))return error('Product not found.',404);return NextResponse.json({reviews:[...db.reviews.filter(r=>r.productId===id),...demoReviews(id)],demo:true});}
  if(route==='admin/session')return NextResponse.json({authenticated:auth(db,req),setupRequired:!db.admin});
  if(route==='admin/data'){if(!auth(db,req))return error('Please sign in.',401);return NextResponse.json({products:db.products,orders:db.orders.map(viewOrder),story:db.story});}
  return error('Not found',404);
 });
}
export async function POST(req,{params}){
 if(!sameOrigin(req))return error('Request origin not allowed.',403);
 const route=(await params).path?.join('/')||'';
 if(process.env.AH_BACKEND==='supabase')return cloudPost(req,route);
 if(process.env.NODE_ENV==='production'&&(process.env.VERCEL||process.env.NETLIFY))return error('Cloud backend must be configured before this site can open.',503);
 if(route==='admin/upload'){
  if(!(await transaction(db=>auth(db,req))))return error('Please sign in.',401);
  if(Number(req.headers.get('content-length')||0)>6*1024*1024)return error('Image upload is too large.',413);
  try{const form=await req.formData();return NextResponse.json({url:await storeImage(form.get('file'))},{status:201});}catch(e){return error(e.message||'Could not upload image.');}
 }
 let body;try{body=await req.json();}catch{return error('Invalid request.');}
 if(!body||typeof body!=='object'||Array.isArray(body))return error('Invalid request.');
 return transaction(db=>{
  if(route==='reviews'){
   if(!db.products.some(p=>p.id===body.productId&&p.active))return error('Product not found.',404);
   const name=clean(body.name,60),title=clean(body.title,100),text=clean(body.text,1000);
   if(!name||!title||text.length<10||!Number.isInteger(body.rating)||body.rating<1||body.rating>5)return error('Enter a name, title, 1–5 star rating and a review of at least 10 characters.');
   const review={id:randomBytes(12).toString('hex'),productId:body.productId,name,title,text,rating:body.rating,demo:true,example:false,createdAt:new Date().toISOString()};
   db.reviews.unshift(review);return NextResponse.json({reviews:[...db.reviews.filter(r=>r.productId===body.productId),...demoReviews(body.productId)],demo:true},{status:201});
  }
  if(route==='admin/setup'){
   if(db.admin)return error('Admin account already exists.',409);
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email||'')||typeof body.password!=='string'||body.password.length<12||body.password.length>128)return error('Enter an email and a password of 12–128 characters.');
   db.admin={email:body.email.trim().toLowerCase(),password:hashPassword(body.password)};
   return NextResponse.json({ok:true});
  }
  if(route==='admin/login'){
   const key=req.headers.get('x-forwarded-for')||'local';const a=attempts.get(key)||{count:0,until:Date.now()+600000};
   if(a.until<Date.now()){a.count=0;a.until=Date.now()+600000;}if(a.count>=10)return error('Too many attempts. Try again in 10 minutes.',429);
   if(!db.admin||typeof body.password!=='string'||body.password.length>128||body.email?.trim().toLowerCase()!==db.admin.email||!checkPassword(body.password,db.admin.password)){a.count++;attempts.set(key,a);return error('Email or password is incorrect.',401);}
   attempts.delete(key);const token=randomBytes(32).toString('hex');db.sessions=db.sessions.filter(s=>s.expires>Date.now());db.sessions.push({token:digest(token),expires:Date.now()+8*3600000});
   const res=NextResponse.json({ok:true});res.cookies.set('ah_admin',token,{httpOnly:true,sameSite:'strict',secure:new URL(req.url).protocol==='https:',path:'/',maxAge:8*3600});return res;
  }
  if(route==='admin/logout'){const token=req.cookies.get('ah_admin')?.value;db.sessions=db.sessions.filter(s=>s.token!==digest(token||''));const res=NextResponse.json({ok:true});res.cookies.delete('ah_admin');return res;}
  if(route==='orders'){
   if(!Array.isArray(body.items)||!body.items.length||body.items.length>20)return error('Your bag is empty or invalid.');
   const c=body.customer||{};const customer=Object.fromEntries(['name','email','phone','address','city','pin','state'].map(k=>[k,clean(c[k],k==='address'?400:150)]));
   if(Object.values(customer).some(x=>!x)||!/^\S+@\S+\.\S+$/.test(customer.email)||!/^\d{6}$/.test(customer.pin)||!/^\+?[\d\s()-]{10,18}$/.test(customer.phone))return error('Please enter a complete Indian delivery address, valid email and phone number.');
   const counts=new Map();for(const item of body.items){if(!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>10)return error('Quantity must be between 1 and 10.');counts.set(item.id,(counts.get(item.id)||0)+item.quantity);}
   const items=[];for(const [id,quantity]of counts){const p=db.products.find(p=>p.id===id&&p.active);if(!p||quantity>10||p.stock<quantity)return error('A fragrance is unavailable or has insufficient stock.',409);items.push({id,name:p.name,quantity,price:p.price,size:p.size,image:productImage(p)});}
   const order={id:'AH-'+Date.now().toString(36).toUpperCase()+'-'+randomBytes(2).toString('hex').toUpperCase(),createdAt:new Date().toISOString(),customer,items,total:items.reduce((s,i)=>s+i.price*i.quantity,0),payment:'pending',status:'Awaiting payment',demo:true,paymentToken:randomBytes(32).toString('hex')};db.orders.unshift(order);
   return NextResponse.json({order:viewOrder(order),paymentToken:order.paymentToken},{status:201});
  }
  if(route==='orders/status'){
   const o=db.orders.find(o=>o.id===body.orderId&&o.paymentToken===body.paymentToken);if(!o)return error('Order not found.',404);
   return NextResponse.json({order:viewOrder(o)});
  }
  if(route==='payments/demo'){
   const o=db.orders.find(o=>o.id===body.orderId&&o.paymentToken===body.paymentToken);if(!o)return error('Order not found.',404);
   if(!['success','failed','cancelled'].includes(body.outcome))return error('Invalid payment outcome.');
   if(o.payment==='paid')return NextResponse.json({order:viewOrder(o)});
   if(body.outcome==='success'){
    if(o.items.some(i=>{const p=db.products.find(p=>p.id===i.id&&p.active);return !p||p.stock<i.quantity;}))return error('Stock changed. Please return to your bag.',409);
    o.items.forEach(i=>db.products.find(p=>p.id===i.id).stock-=i.quantity);o.payment='paid';o.status='Confirmed';
   }else{o.payment=body.outcome;o.status='Awaiting payment';}
   return NextResponse.json({order:viewOrder(o)});
  }
  if(route.startsWith('admin/')){
   if(!auth(db,req))return error('Please sign in.',401);
   if(route==='admin/product'||route==='admin/products/create'){
    const p=db.products.find(p=>p.id===body.id),creating=route==='admin/products/create';
    if(creating&&p)return error('That URL slug is already used. Choose another.',409);
    if(!creating&&!p)return error('Product not found.',404);
    try{const product=parseProduct(body,creating?null:p);if(creating)db.products.push(product);else Object.assign(p,product);return NextResponse.json({ok:true,product}, {status:creating?201:200});}catch(e){return error(e.message);}
   }
   if(route==='admin/story'){const story=clean(body.story,5000);if(!story)return error('Story cannot be empty.');db.story=story;return NextResponse.json({ok:true});}
   if(route==='admin/order'){
    const o=db.orders.find(o=>o.id===body.id);if(!o)return error('Order not found.',404);
    if(o.payment!=='paid')return error('Unpaid orders cannot be fulfilled.',409);
    if(!['Confirmed','Packed','Dispatched','Delivered'].includes(body.status))return error('Invalid order status.');
    o.status=body.status;o.tracking=clean(body.tracking,200);return NextResponse.json({ok:true});
   }
  }
  return error('Not found',404);
 });
}
