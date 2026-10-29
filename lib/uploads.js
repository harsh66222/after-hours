import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import sharp from 'sharp';
const folder=path.join(process.env.AH_DATA_DIR||path.join(process.cwd(),'data'),'uploads');
export async function storeImage(file){
 if(!file||typeof file.arrayBuffer!=='function'||!file.size)throw new Error('Choose an image to upload.');
 if(file.size>5*1024*1024)throw new Error('Images must be 5 MB or smaller.');
 const data=Buffer.from(await file.arrayBuffer());let encoded;
 try{const image=sharp(data,{limitInputPixels:25000000});const meta=await image.metadata();if(!['jpeg','png','webp'].includes(meta.format))throw new Error('Unsupported format');encoded=await image.rotate().resize({width:2000,height:2000,fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer();}
 catch{throw new Error('Upload a valid JPG, PNG or WebP image (up to 25 megapixels).');}
 await fs.mkdir(folder,{recursive:true});const name=randomBytes(16).toString('hex')+'.webp';await fs.writeFile(path.join(folder,name),encoded);return '/api/media/'+name;
}
export async function readImage(name){if(!/^[a-f0-9]{32}\.webp$/.test(name))return null;try{return await fs.readFile(path.join(folder,name));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
