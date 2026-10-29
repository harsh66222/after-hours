// Use the original approved bottle renders everywhere. No WebGL, model switch,
// automatic rotation or pointer-driven perspective effects.
import {productImage} from '../lib/products';
export default function ProductVisual({id='equus',name='Equus',image,interactive=false}){
 return <div className={'product-visual product-visual--'+id+(interactive?' is-featured':'')}><div className="product-render"><img src={productImage({id,image})} alt={`${name} perfume bottle`} draggable={false} fetchPriority={interactive?'high':'auto'}/></div></div>;
}
