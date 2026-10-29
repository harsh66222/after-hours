import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
const folder = process.env.AH_DATA_DIR || path.join(process.cwd(), 'data');
const filename = path.join(folder, 'store.json');
const initialProducts = [
 {id:'equus',name:'Equus',subtitle:'The golden hour',family:'Warm & Woody',notes:'Amber · Cedar · Vanilla',price:2490,stock:30,size:30,color:'#bf681d',description:'Warm amber meets textured cedar and a soft vanilla finish. A bold little companion for evenings that unfold slowly.',top:'Bergamot, pink pepper',heart:'Cedar, soft spices',base:'Amber, vanilla',active:true},
 {id:'regalia',name:'Regalia',subtitle:'An ornate obsession',family:'Deep & Spiced',notes:'Oud · Saffron · Amber',price:2790,stock:25,size:30,color:'#a95019',description:'An opulent study in contrasts: luminous saffron, rich oud and an amber trail. For the moments you want to make your own.',top:'Saffron, cardamom',heart:'Oud, rose',base:'Amber, sandalwood',active:true},
 {id:'aer',name:'Aer',subtitle:'A different kind of air',family:'Fresh & Clean',notes:'Citrus · Sandalwood · Musk',price:2490,stock:35,size:30,color:'#deb660',description:'Bright citrus opens into smooth sandalwood and a quiet musk. Fresh, fluid and quietly unexpected.',top:'Bergamot, mandarin',heart:'Sandalwood, iris',base:'Musk, soft woods',active:true}
];
export function hashPassword(password, salt=randomBytes(16).toString('hex')) {return salt+':'+scryptSync(password,salt,64).toString('hex');}
export function checkPassword(password, stored) {try {const [salt,hash]=stored.split(':');return timingSafeEqual(Buffer.from(hash,'hex'),scryptSync(password,salt,64));} catch{return false;}}
let queue=Promise.resolve();
export function transaction(fn) {
 const operation=queue.then(async()=>{
  await fs.mkdir(folder,{recursive:true}); let db;
  try {db=JSON.parse(await fs.readFile(filename,'utf8'));}
  catch(e) {if(e.code!=='ENOENT')throw e;db={products:initialProducts,orders:[],sessions:[],admin:null,story:'An evening deserves a fragrance as special as the moments it holds. After Hours is a concept collection of three miniature perfumes, inspired by the sculptural world of collectible spirits bottles. A small object. A personal ritual. A lasting impression.'};}
  db.reviews ||= [];
  const result=await fn(db);
  const temp=filename+'.tmp'; await fs.writeFile(temp,JSON.stringify(db,null,2));await fs.rename(temp,filename);
  return result;
 });queue=operation.catch(()=>{});return operation;
}
export const publicProduct=p=>({...p});
