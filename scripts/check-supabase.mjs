// Read-only connection check. Never prints API keys or changes store data.
import {loadEnvFile} from 'node:process';
try { loadEnvFile('.env.local'); } catch (e) { if(e.code !== 'ENOENT') throw e; }
const url=process.env.SUPABASE_URL;
const key=process.env.SUPABASE_PUBLISHABLE_KEY;
if(!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in .env.local.');
const endpoint=new URL('/rest/v1/products',url);
endpoint.search=new URLSearchParams({select:'id,name,price,stock',active:'eq.true',order:'id.asc'}).toString();
const response=await fetch(endpoint,{headers:{apikey:key},signal:AbortSignal.timeout(15000)});
if(!response.ok) throw new Error(`Supabase connection failed (HTTP ${response.status}). Check the project URL, publishable key and products SELECT policy.`);
const products=await response.json();
if(!Array.isArray(products)) throw new Error('Unexpected catalog response.');
console.log(`Supabase connection verified: ${products.length} published products.`);
for(const p of products) console.log(`${p.id}: ${p.name} | INR ${p.price} | stock ${p.stock}`);
console.log('Read-only check complete. The storefront still uses its local database until migration.');
