import { View } from "nsh";
import { paperEdge } from "./material.tsx";
import { glyph, lettering, printed, stock } from "./common.tsx";
import type { CardFace, Mask, Suit } from "./model.ts";
import { rankText, show } from "./model.ts";
import type { Page, Print } from "./skin.ts";
import { ink, red } from "./skin.ts";

const box=(page:Page,x:number,y:number,w:number,h:number)=>({
  x:x*page.width/840, y:y*page.height/1200, width:w*page.width/840, height:h*page.height/1200
});
export function illustration(p:Page,print:Print,key:string){
  const asset=print.art[key];
  return asset && printed(p.id+"-art",asset,box(p,0,252,840,840));
}
export function point(p:Page,print:Print,rank:number,isRed:boolean){
  const b=box(p,31,31,124,120);
  if(rank<1 || rank>13) return lettering(p.id+"-rank",rankText(rank),b,isRed?red:ink);
  return glyph(p.id+"-rank",print.ranks,b,124*(rank-1),isRed?120:0,124,120);
}
export function suit(p:Page,print:Print,value:Suit){
  const cell={"♠":0,"♥":1,"♣":2,"♦":3}[value];
  return glyph(p.id+"-suit",print.suits,box(p,37,145,112,112),112*cell,0,112,112);
}
export function title(p:Page,print:Print,value:string){
  const src=print.titles[value],b=box(p,215,22,460,232);
  return src ? printed(p.id+"-title",src,b) : lettering(p.id+"-title",value,b);
}
export function family(p:Page,print:Print,value:string){
  const src=print.families[value],b=box(p,664,99,90,140);
  return src ? printed(p.id+"-family",src,b) : lettering(p.id+"-family",value,b,red,true);
}
// Description and input handling belong to the host: no pointer, sound,
// action, layout or game state is embedded in the illustration.
export function cardFace(p:Page,print:Print,c:CardFace,mask:Mask={}){
  return <View testID={p.id} style={{width:p.width,height:p.height,overflow:"hidden",borderRadius:p.width*.051}}>
    {show(mask,"paper") && stock(p,print.stock)}
    {show(mask,"art") && illustration(p,print,c.illustration)}
    {show(mask,"rank") && point(p,print,c.rank,c.suit==="♥"||c.suit==="♦")}
    {show(mask,"suit") && suit(p,print,c.suit)}
    {show(mask,"title") && title(p,print,c.title)}
    {show(mask,"family") && family(p,print,c.family)}
    {show(mask,"paper") && paperEdge(p.width)}
  </View>;
}
