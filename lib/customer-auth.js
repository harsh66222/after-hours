import {NextResponse} from 'next/server';
import {email,passwordPair,displayUser} from './auth-validation.mjs';
const ACCESS='ah_customer_access',REFRESH='ah_customer_refresh';
const attempts=new Map();
const json=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store, max-age=0',Vary:'Cookie','Referrer-Policy':'no-referrer'}});
const problem=(message,status=400)=>Object.assign(new Error(message),{status});
const emailReady=()=>process.env.AH_AUTH_EMAIL_READY==='true';
function site(){return (process.env.AH_SITE_URL||'https://after-hours-perfumes.netlify.app').replace(/\/$/,'');}
async function auth(path,{method='GET',body,token}={}){
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw problem('Account services are not configured yet.',503);
 const response=await fetch(url+'/auth/v1'+path,{method,cache:'no-store',signal:AbortSignal.timeout(15000),headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 let data;try{data=await response.json();}catch{data={};}
 if(!response.ok){
  if(data.code==='email_not_confirmed'||data.error_code==='email_not_confirmed')throw problem('Verify your email before signing in. You can request another verification email below.',403);
  if(response.status===429)throw problem('Too many requests. Please wait a few minutes before trying again.',429);
  if(data.code==='email_address_not_authorized'||data.error_code==='email_address_not_authorized')throw problem('Email delivery is not open for this address yet. Please try again after the sender is connected.',503);
  if(path.startsWith('/token'))throw problem('Email or password is incorrect.',401);
  if(path==='/user')throw problem(method==='GET'?'Please sign in again.':'Could not update your password. Try a different password or request a new reset link.',method==='GET'?401:400);
  if(path==='/verify')throw problem('This email link is invalid, expired or already used. Request a new link.',400);
  throw problem('We could not complete that request. Please try again shortly.',response.status>=500?503:400);
 }
 return data;
}
async function user(req){const token=req.cookies.get(ACCESS)?.value;if(!token)throw problem('Please sign in.',401);const u=await auth('/user',{token});if(!u.email_confirmed_at)throw problem('Verify your email before signing in.',403);return {user:u,token};}
function cookies(res,session,req){
 const local=['127.0.0.1','localhost'].includes(new URL(req.url).hostname);
 const opts={httpOnly:true,secure:!local,sameSite:'lax',path:'/'};
 if(!session.access_token||!session.refresh_token)throw problem('Could not establish your session. Please sign in.',502);
 res.cookies.set(ACCESS,session.access_token,{...opts,maxAge:Math.min(session.expires_in||3600,3600)});
 res.cookies.set(REFRESH,session.refresh_token,{...opts,path:'/api/auth',maxAge:30*24*3600});
 return res;
}
function clear(res){res.cookies.set(ACCESS,'',{httpOnly:true,sameSite:'lax',path:'/',maxAge:0});res.cookies.set(REFRESH,'',{httpOnly:true,sameSite:'lax',path:'/api/auth',maxAge:0});return res;}
function checkOrigin(req){const origin=req.headers.get('origin');if(!origin)return;const url=new URL(req.url);const host=req.headers.get('host')||url.host;if(origin!==url.protocol+'//'+host)throw problem('Request origin not allowed.',403);}
function limit(req,action){if(!['login','signup','resend','recover','verify','reset','password'].includes(action))return;const ip=req.headers.get('x-nf-client-connection-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'local';const key=action+':'+ip;const now=Date.now();let entry=attempts.get(key);if(!entry||entry.until<now)entry={count:0,until:now+600000};if(entry.count>=12)throw problem('Too many attempts. Please wait ten minutes.',429);entry.count++;attempts.set(key,entry);if(attempts.size>10000)for(const [k,v]of attempts)if(v.until<now)attempts.delete(k);}
export async function customerGet(req,action){try{
 if(action!=='session')return json({error:'Not found.'},404);
 try{const current=await user(req);return json({authenticated:true,user:displayUser(current.user),emailReady:emailReady()});}catch(e){if([401,403].includes(e.status))return json({authenticated:false,canRefresh:!!req.cookies.get(REFRESH)?.value,emailReady:emailReady()});throw e;}
}catch(e){return json({error:e.status?e.message:'Account services are temporarily unavailable.'},e.status||503);}}
export async function customerPost(req,action){try{
 checkOrigin(req);limit(req,action);
 if(Number(req.headers.get('content-length')||0)>16000)throw problem('Request is too large.',413);
 let body;try{const text=await req.text();if(text.length>16000)throw problem('Request is too large.',413);body=JSON.parse(text);}catch(e){if(e.status)throw e;throw problem('Invalid request.');}
 if(!body||typeof body!=='object'||Array.isArray(body))throw problem('Invalid request.');
 if(action==='login'){
  const address=email(body.email);if(typeof body.password!=='string'||!body.password||body.password.length>128)throw problem('Enter your password.');
  const session=await auth('/token?grant_type=password',{method:'POST',body:{email:address,password:body.password}});
  const verified=await auth('/user',{token:session.access_token});if(!verified.email_confirmed_at)throw problem('Verify your email before signing in.',403);
  return cookies(json({ok:true,user:displayUser(verified)}),session,req);
 }
 if(action==='logout'){
  const token=req.cookies.get(ACCESS)?.value;if(token)try{await auth('/logout?scope=local',{method:'POST',token});}catch{}
  return clear(json({ok:true}));
 }
 if(action==='refresh'){
  const token=req.cookies.get(REFRESH)?.value;if(!token)return clear(json({error:'Please sign in again.'},401));
  try{const session=await auth('/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:token}});const verified=await auth('/user',{token:session.access_token});if(!verified.email_confirmed_at)throw problem('Please verify your email.',403);return cookies(json({ok:true,user:displayUser(verified)}),session,req);}catch{return clear(json({error:'Your session has expired. Please sign in again.'},401));}
 }
 if(action==='signup'){
  const address=email(body.email),password=passwordPair(body.password,body.confirmPassword);const name=typeof body.name==='string'?body.name.trim().slice(0,60):'';if(!name)throw problem('Enter your name.');
  if(!emailReady())throw problem('New accounts open once our verification email service is connected. Existing members can still sign in.',503);
  const result=await auth('/signup?redirect_to='+encodeURIComponent(site()+'/auth/confirm'),{method:'POST',body:{email:address,password,data:{full_name:name}}});
  // Never silently create an authenticated session if confirmations were disabled.
  if(result.access_token)throw problem('Email confirmation must be enabled before registration can open.',503);
  return json({ok:true,message:'If this address can be registered, a verification email will arrive shortly. If you already have an account, sign in or reset your password.'});
 }
 if(action==='resend'||action==='recover'){
  const address=email(body.email);if(!emailReady())throw problem('Email sending is not available yet. Please try again once our email service is connected.',503);
  if(action==='resend')await auth('/resend',{method:'POST',body:{type:'signup',email:address,email_redirect_to:site()+'/auth/confirm'}});
  else await auth('/recover?redirect_to='+encodeURIComponent(site()+'/reset-password'),{method:'POST',body:{email:address}});
  return json({ok:true,message:action==='recover'?'If an account exists for this address, you will receive a password reset email.':'If this address needs verification, a new confirmation email will arrive shortly.'});
 }
 if(action==='verify'){
  if(typeof body.tokenHash!=='string'||!/^[A-Za-z0-9_-]{20,256}$/.test(body.tokenHash))throw problem('This verification link is incomplete. Request a new email.');
  if(!['email','signup'].includes(body.type))throw problem('Invalid verification link.');
  const session=await auth('/verify',{method:'POST',body:{token_hash:body.tokenHash,type:body.type}});
  const verified=await auth('/user',{token:session.access_token});if(!verified.email_confirmed_at)throw problem('Email could not be verified. Request a new link.');
  return cookies(json({ok:true,user:displayUser(verified)}),session,req);
 }
 if(action==='reset'){
  const password=passwordPair(body.password,body.confirmPassword);
  if(typeof body.tokenHash!=='string'||!/^[A-Za-z0-9_-]{20,256}$/.test(body.tokenHash))throw problem('Open a valid password-reset link from your email.');
  const session=await auth('/verify',{method:'POST',body:{token_hash:body.tokenHash,type:'recovery'}});
  await auth('/user',{method:'PUT',token:session.access_token,body:{password}});
  // Require a fresh password sign-in after a reset; do not leave a recovery session.
  try{await auth('/logout?scope=local',{method:'POST',token:session.access_token});}catch{}
  return clear(json({ok:true,message:'Your password is updated. Sign in with your new password.'}));
 }
 if(action==='password'){
  const current=await user(req);const password=passwordPair(body.password,body.confirmPassword);if(typeof body.currentPassword!=='string'||!body.currentPassword||body.currentPassword.length>128)throw problem('Enter your current password.');
  const fresh=await auth('/token?grant_type=password',{method:'POST',body:{email:current.user.email,password:body.currentPassword}});
  const verified=await auth('/user',{token:fresh.access_token});if(verified.id!==current.user.id)throw problem('Could not verify this account.',403);
  await auth('/user',{method:'PUT',token:fresh.access_token,body:{password}});
  return cookies(json({ok:true,message:'Your password has been updated.'}),fresh,req);
 }
 return json({error:'Not found.'},404);
}catch(e){return json({error:e.status?e.message:'Account services are temporarily unavailable. Please try again.'},e.status||503);}}
