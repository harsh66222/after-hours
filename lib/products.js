export const builtinIds=['equus','regalia','aer'];
export function productImage(p){return p?.images?.front||p?.image||(builtinIds.includes(p?.id)?`/products/${p.id}.png`:'/product-placeholder.svg');}
export function validImagePath(s){return typeof s==='string'&&(/^\/api\/media\/[a-f0-9]{32}\.webp$/.test(s)||/^\/products\/(equus|regalia|aer)\.png$/.test(s));}
const clean=(s,max=200)=>typeof s==='string'?s.trim().slice(0,max):'';
export function parseProduct(body,previous){
 const id=previous?.id||clean(body.id,70),name=clean(body.name,60),description=clean(body.description,1200),notes=clean(body.notes,150);
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)||id.length>64)throw new Error('Use a URL slug of 1–64 lowercase letters, numbers or hyphens.');
 if(!name||!description||!notes)throw new Error('Name, description and fragrance notes are required.');
 if(!Number.isInteger(body.price)||body.price<1||body.price>1000000||!Number.isInteger(body.stock)||body.stock<0||body.stock>100000)throw new Error('Enter valid whole-number price and stock values.');
 const size=body.size??previous?.size??30;if(!Number.isInteger(size)||size<1||size>1000)throw new Error('Bottle size must be a whole number from 1 to 1000 ml.');
 const images=body.images===undefined?(previous?.images||{}):body.images;
 if(!images||typeof images!=='object'||Array.isArray(images))throw new Error('Invalid product images.');
 const safeImages={};for(const key of ['front','back','side','atomizer']){if(images[key]){if(!validImagePath(images[key]))throw new Error('Please use an uploaded image for '+key+'.');safeImages[key]=images[key];}}
 if(body.active&&!safeImages.front&&!builtinIds.includes(id))throw new Error('Upload a front image before publishing this bottle.');
 let character=previous?.character;
 if(body.character!==undefined){const c=body.character;if(!c)character=null;else{
  const characterName=clean(c.character,60),title=clean(c.title,100),story=clean(c.story,2500);
  if(!characterName||!title||!story)throw new Error('Character name, title and story are required when adding a character.');
  if(c.image&&!validImagePath(c.image))throw new Error('Use an uploaded character image.');
  character={character:characterName,title,story,quote:clean(c.quote,200),realm:clean(c.realm,100),image:c.image||''};
 }}
 return {id,name,description,notes,price:body.price,stock:body.stock,size,active:!!body.active,images:safeImages,character,subtitle:clean(body.subtitle??previous?.subtitle,100)||'Your signature',family:clean(body.family??previous?.family,60)||'Signature',top:clean(body.top??previous?.top,150)||'To be revealed',heart:clean(body.heart??previous?.heart,150)||'To be revealed',base:clean(body.base??previous?.base,150)||'To be revealed'};
}
