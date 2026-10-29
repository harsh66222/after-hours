'use client';
import {useId,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Expand,X} from 'lucide-react';
import {productImage} from '../lib/products';
const labels=['Front','Back','Side','Atomizer'];
const imageKeys=['front','back','side','atomizer'];
// Crop the source contact sheets with an SVG viewport. The raster assets remain
// intact, with each angle kept at its natural proportions rather than stretched.
const sheets={equus:{width:1774,height:887,edges:[0,591,1030,1774]},regalia:{width:1774,height:887,edges:[0,591,1182,1774]},aer:{width:2172,height:724,edges:[0,724,1448,2172]}};
function Photo({id,name,index,images={}}){
 const clipId='photo-'+useId().replaceAll(':','');
 if(index===0||images[imageKeys[index]])return <img className="gallery-front" src={index===0?productImage({id,images}):images[imageKeys[index]]} alt={`${name} ${labels[index].toLowerCase()} view`} draggable={false}/>;
 const s=sheets[id];if(!s)return null;const start=s.edges[index-1],width=s.edges[index]-start;
 return <svg className="gallery-angle" viewBox={`${start} 0 ${width} ${s.height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${name} ${labels[index].toLowerCase()} view — additional concept render`}><title>{name} — {labels[index]} view</title><defs><clipPath id={clipId}><rect x={start} y="0" width={width} height={s.height}/></clipPath></defs><image href={'/products/'+id+'-views.png'} x="0" y="0" width={s.width} height={s.height} clipPath={`url(#${clipId})`}/></svg>;
}
export default function ProductGallery({id,name,images={}}){
 const [selected,setSelected]=useState(0),dialog=useRef(null);
 const views=[0,1,2,3].filter(i=>i===0||images[imageKeys[i]]||sheets[id]),index=views[selected]??views[0];
 function next(delta){setSelected(i=>(i+delta+views.length)%views.length);}
 function keys(e){if(e.key==='ArrowRight'){e.preventDefault();next(1);}if(e.key==='ArrowLeft'){e.preventDefault();next(-1);}}
 const controls=<><button className="gallery-arrow previous" aria-label="Previous image" onClick={()=>next(-1)}><ArrowLeft size={17}/></button><button className="gallery-arrow next" aria-label="Next image" onClick={()=>next(1)}><ArrowRight size={17}/></button></>;
 return <div className="product-gallery" onKeyDown={keys}><div className="gallery-main"><Photo id={id} name={name} index={index} images={images}/><span className="gallery-counter" aria-live="polite">{String(selected+1).padStart(2,'0')} / {String(views.length).padStart(2,'0')} — {labels[index]} view</span>{views.length>1&&controls}<button className="gallery-expand" aria-label={`Enlarge ${name} ${labels[index].toLowerCase()} view`} onClick={()=>dialog.current.showModal()}><Expand size={15}/><span>Enlarge</span></button></div><div className="gallery-thumbnails" aria-label={`${name} image gallery`}>{views.map((view,i)=><button key={view} aria-pressed={selected===i} aria-label={`Show ${name} ${labels[view].toLowerCase()} view`} onClick={()=>setSelected(i)}><span className="thumbnail-photo"><Photo id={id} name={name} index={view} images={images}/></span><span>{labels[view]}</span></button>)}</div><p className="gallery-disclaimer">{sheets[id]?'Design concept imagery · ':''}{views.length>1?'Explore the bottle from every angle.':'More views can be added by the store admin.'}</p><dialog ref={dialog} className="photo-lightbox" aria-label={`${name} enlarged gallery`}><div className="lightbox-top"><span>{name} / {labels[index]} view</span><button aria-label="Close enlarged image" onClick={()=>dialog.current.close()}><X size={23}/></button></div><div className="lightbox-image"><Photo id={id} name={name} index={index} images={images}/>{views.length>1&&controls}</div><p>Use ← → to change views · Esc to close</p></dialog></div>;
}
