import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {email,passwordPair} from '../lib/auth-validation.mjs';

test('password confirmation and email validation',()=>{
 assert.equal(email(' Member@Example.Test '),'member@example.test');
 assert.throws(()=>email('bad email'));
 assert.throws(()=>passwordPair('short','short'));
 assert.throws(()=>passwordPair('a long passphrase','different passphrase'));
 assert.equal(passwordPair('a long passphrase','a long passphrase'),'a long passphrase');
});

test('customer auth lifecycle uses an isolated mock Auth server, never real email',async t=>{
 let updates=0,sends=0;const used=new Set();
 const verified={id:'member-id',email:'member@example.test',email_confirmed_at:'2026-10-31T00:00:00Z',user_metadata:{full_name:'Test Member',role:'admin'}};
 const session={access_token:'verified-access',refresh_token:'verified-refresh',expires_in:3600,user:verified};
 const provider=createServer(async(req,res)=>{
  let text='';for await(const chunk of req)text+=chunk;const body=text?JSON.parse(text):{};const url=new URL(req.url,'http://localhost');
  const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
  if(url.pathname==='/auth/v1/token'){
   if(url.searchParams.get('grant_type')==='refresh_token')return body.refresh_token==='verified-refresh'?send(200,session):send(400,{code:'invalid_credentials'});
   if(body.password!=='valid-password-12345')return send(400,{code:'invalid_credentials'});
   return send(200,{...session,access_token:body.email==='pending@example.test'?'unverified-access':'verified-access'});
  }
  if(url.pathname==='/auth/v1/user'){
   if(!['Bearer verified-access','Bearer unverified-access'].includes(req.headers.authorization))return send(401,{});
   if(req.method==='PUT'){updates++;return send(200,verified);}
   return send(200,req.headers.authorization==='Bearer unverified-access'?{...verified,email_confirmed_at:null}:verified);
  }
  if(url.pathname==='/auth/v1/signup'){sends++;return send(200,{id:'new-member',email:body.email});}
  if(['/auth/v1/resend','/auth/v1/recover'].includes(url.pathname)){sends++;return send(200,{});}
  if(url.pathname==='/auth/v1/verify'){
   const expected=body.type==='recovery'?'valid_recovery_token_12345':'valid_verification_token_12345';
   if(body.token_hash!==expected||used.has(expected))return send(403,{code:'otp_expired'});
   used.add(expected);return send(200,session);
  }
  if(url.pathname==='/auth/v1/logout')return send(200,{});
  return send(404,{});
 });
 await new Promise(r=>provider.listen(0,'127.0.0.1',r));t.after(()=>provider.close());
 async function server(port,ready){
  const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,AH_BACKEND:'supabase',AH_AUTH_EMAIL_READY:String(ready),AH_SITE_URL:`http://127.0.0.1:${port}`,SUPABASE_URL:`http://127.0.0.1:${provider.address().port}`,SUPABASE_PUBLISHABLE_KEY:'mock-publishable-only',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
  let log='';child.stdout.on('data',c=>log+=c);child.stderr.on('data',c=>log+=c);t.after(()=>child.kill());
  for(let i=0;i<100;i++){try{if((await fetch(`http://127.0.0.1:${port}/api/auth/session`)).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw new Error(log);
 }
 await Promise.all([server(3233,true),server(3234,false)]);
 async function call(action,body,cookie='',port=3233,origin){const base=`http://127.0.0.1:${port}`;const response=await fetch(base+'/api/auth/'+action,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json',Origin:origin||base}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:response.status,data:await response.json(),headers:response.headers,cookies:response.headers.getSetCookie()};}
 let customerCookies='';
 await t.test('guests cannot see private user data and wrong-origin login is blocked',async()=>{
  const guest=await call('session');assert.equal(guest.data.authenticated,false);assert.equal(guest.data.user,undefined);assert.match(guest.headers.get('cache-control'),/no-store/);
  assert.equal((await call('login',{email:verified.email,password:'valid-password-12345'},'',3233,'https://unrelated.example')).status,403);
 });
 await t.test('signup checks password length/confirmation and returns no session',async()=>{
  const input={name:'New Member',email:'new@example.test',password:'a long new password',confirmPassword:'a long new password'};
  assert.equal((await call('signup',{...input,confirmPassword:'wrong'})).status,400);
  assert.equal((await call('signup',{...input,password:'short',confirmPassword:'short'})).status,400);
  const created=await call('signup',input);assert.equal(created.status,200);assert.match(created.data.message,/verification email/);assert.equal(created.cookies.length,0);assert.equal(created.data.access_token,undefined);
 });
 await t.test('unverified user cannot get customer cookies, verified user can',async()=>{
  assert.equal((await call('login',{email:'pending@example.test',password:'valid-password-12345'})).status,403);
  assert.equal((await call('login',{email:verified.email,password:'wrong'})).status,401);
  const signed=await call('login',{email:verified.email,password:'valid-password-12345'});assert.equal(signed.status,200);assert.equal(signed.cookies.length,2);assert.ok(signed.cookies.every(c=>/HttpOnly/i.test(c)));assert.ok(signed.cookies.every(c=>/SameSite=Lax/i.test(c)));assert.equal(signed.data.access_token,undefined);assert.equal(signed.data.user.role,undefined);
  customerCookies=signed.cookies.map(c=>c.split(';')[0]).join('; ');
  const account=await call('session',undefined,customerCookies);assert.equal(account.data.user.email,verified.email);assert.equal(account.data.user.verified,true);
  assert.equal((await fetch('http://127.0.0.1:3233/api/admin/data',{headers:{Cookie:customerCookies}})).status,401);
 });
 await t.test('one-time verification links are verified with the provider',async()=>{
  assert.equal((await call('verify',{tokenHash:'missing',type:'email'})).status,400);
  assert.equal((await call('verify',{tokenHash:'valid_verification_token_12345',type:'recovery'})).status,400);
  assert.equal((await call('verify',{tokenHash:'valid_verification_token_12345',type:'email'})).status,200);
  assert.equal((await call('verify',{tokenHash:'valid_verification_token_12345',type:'email'})).status,400);
 });
 await t.test('password recovery requires its own one-time proof, never a normal login',async()=>{
  const next={password:'my new passphrase 123',confirmPassword:'my new passphrase 123'};
  assert.equal((await call('reset',next,customerCookies)).status,400);
  assert.equal((await call('reset',{...next,tokenHash:'expired_recovery_token_12345'})).status,400);
  assert.equal((await call('reset',{...next,tokenHash:'valid_recovery_token_12345',confirmPassword:'wrong'})).status,400);
  const reset=await call('reset',{...next,tokenHash:'valid_recovery_token_12345'});assert.equal(reset.status,200);assert.ok(reset.cookies.every(c=>/Max-Age=0/.test(c)));assert.equal(updates,1);
  assert.equal((await call('reset',{...next,tokenHash:'valid_recovery_token_12345'})).status,400);
 });
 await t.test('changing a password needs the current password and user identity',async()=>{
  const next={password:'another new passphrase',confirmPassword:'another new passphrase'};
  assert.equal((await call('password',{...next,currentPassword:'wrong'},customerCookies)).status,401);
  assert.equal((await call('password',{...next,currentPassword:'valid-password-12345'},customerCookies)).status,200);
  assert.equal(updates,2);
 });
 await t.test('refresh rotates cookies, invalid refresh and logout clear them',async()=>{
  assert.equal((await call('refresh',{},'ah_customer_refresh=verified-refresh')).status,200);
  assert.equal((await call('refresh',{},'ah_customer_refresh=invalid')).status,401);
  const logout=await call('logout',{},customerCookies);assert.equal(logout.status,200);assert.ok(logout.cookies.every(c=>/Max-Age=0/.test(c)));
 });
 await t.test('email operations are gated until a real sender is configured',async()=>{
  const before=sends;
  for(const action of ['recover','resend'])assert.equal((await call(action,{email:verified.email},'',3234)).status,503);
  assert.equal((await call('signup',{name:'New Member',email:'new@example.test',password:'new password is long',confirmPassword:'new password is long'},'',3234)).status,503);
  assert.equal(sends,before);assert.equal((await call('session',undefined,'',3234)).data.emailReady,false);
  assert.equal((await call('recover',{email:verified.email})).status,200);assert.equal((await call('resend',{email:verified.email})).status,200);
 });
});
