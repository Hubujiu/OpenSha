import { Image, Text, View, pixelRatio } from "nsh";
import { paperEdge, stripEdge, tabDepth } from "./material.tsx";
import type { JSX } from "nsh";
import { glyph, lettering, printed, stock, at } from "./common.tsx";
import { heroLayout as L } from "./hero-layout.ts";
import type { Faction, Mask, Role, SeatView } from "./model.ts";
import { meter, show } from "./model.ts";
import type { Binding, Page, Rect, Skin, Imprints } from "./skin.ts";
import { cream, indigo } from "./skin.ts";

function frame(p:Page,b:Rect){
  const x=p.width/L.width,y=p.height/L.height;
  return {x:b.x*x,y:b.y*y,width:b.width*x,height:b.height*y};
}
const stripWidth=(p:Page)=>Math.round(p.width*L.strip/L.width);

export function portrait(p:Page,skin:Binding,key:string){
  const x=stripWidth(p);
  const box={x,y:0,width:p.width-x,height:p.height};
  const asset=skin.portraits[key];
  if(!asset)return lettering(p.id+"-portrait-label",key,
    {x:x+box.width*.14,y:p.height*.16,width:box.width*.72,height:p.height*.68},indigo,true);
  return <Image testID={p.id+"-portrait"} class="absolute" src={asset}
    style={{...at(box),pointerEvents:"none",objectFit:skin.portraitFit??"fill",
      objectPosition:skin.portraitPosition??"center"}}/>;
}
export function paperStrip(p:Page,skin:Binding){
  return printed(p.id+"-binding",skin.strip,{x:0,y:0,width:stripWidth(p),height:p.height});
}
export function faction(p:Page,skin:Binding,value:Faction){
  const asset=skin.emblems[value],b=frame(p,L.faction);
  return asset ? printed(p.id+"-faction",asset,b) : lettering(p.id+"-faction",value,b,cream);
}
export function heroName(p:Page,skin:Binding,label:string){
  const asset=skin.names[label],b=frame(p,L.name);
  return asset ? printed(p.id+"-name",asset,b) : lettering(p.id+"-name",label,b,cream,true);
}
export function vitality(p:Page,skin:Binding,hp:number,max:number){
  const m=meter(hp,max), {x,y,width,height,step}=L.life;
  const box=frame(p,{x:0,y,width:L.strip,height:height+step*3});
  if(m.mode==="count"){
    const [now,limit]=m.text.split("/");
    const size=(v:string)=>Math.min(box.width*.75,box.width*1.45/Math.max(1,v.length));
    return <View testID={p.id+"-hp"} class="absolute items-center justify-center" style={{...at(box),gap:p.height*.01}}>
      <Text style={{color:cream,fontSize:size(now),fontWeight:700}}>{now}</Text>
      <View style={{width:box.width*.65,height:1,backgroundColor:cream}}/>
      <Text style={{color:cream,fontSize:size(limit)}}>{limit}</Text>
    </View>;
  }
  const v=Math.min(1,4/max);
  return <View testID={p.id+"-hp"} class="absolute inset-0" style={{pointerEvents:"none"}}>
    {m.pips.map((on,i)=>printed(p.id+"-hp-"+i+(on?"-on":"-off"),on?skin.filled:skin.spent,
      frame(p,{x:x+width*(1-v)/2,y:y+step*(4-(max-i)*v),width:width*v,height:height*v})))}
  </View>;
}
export function shield(p:Page,skin:Binding,n:number){
  if(n<=0)return null;
  const b=frame(p,{x:7,y:595,width:122,height:135});
  return <View testID={p.id+"-shield"} class="absolute items-center justify-center" style={at(b)}>
    {printed(p.id+"-shield-stamp",skin.shield,{x:0,y:0,width:b.width,height:b.height})}
    <Text style={{color:indigo,fontSize:b.width*(n>99?.29:n>9?.39:.6),fontWeight:800,paddingBottom:b.height*.034}}>{n}</Text>
  </View>;
}

// A pressed blank and its ink are different assets. Never bake a role,
// team, shadow or label into the portrait to indicate a table state.
function seal(p:Page,key:"role"|"team",atlas:Imprints,label:string,second=false){
  const round=key==="team",w=Math.max(25,p.width*.246);
  const id=p.id+"-"+key;
  const {stock,ink,sizes,labels}=atlas;
  const cell=labels.indexOf(label),dots=w*pixelRatio();
  let size=sizes[0],y=0;
  for(let i=1;i<sizes.length&&dots<=sizes[i]*1.32;i++){
    y+=size;size=sizes[i];
  }
  const box={x:0,y:0,width:w,height:w};
  return <View testID={id} accessibilityLabel={(key==="role"?"身份":"队伍")+" · "+(label==="未知"?"未公开":label)}
    class="absolute" style={{pointerEvents:"none",
    left:p.width-w*.705,top:w*(second?.76:-.242),width:w,height:w,
    transform:[{rotate:round?"4deg":"-6deg"}]}}>
    {tabDepth(w,round)}
    {printed(id+"-stock",stock,box)}
    {cell>=0 ? glyph(id+"-ink",ink,box,size*cell,y,size,size)
      :lettering(id+"-ink",label,{x:w*.16,y:w*.14,width:w*.68,height:w*.68},indigo)}
  </View>;
}
export function identity(p:Page,skin:Binding,role:Role){
  return seal(p,"role",skin.roles,role);
}
export function team(p:Page,skin:Binding,label:string,second:boolean){
  return seal(p,"team",skin.teams,label,second);
}

// One composition, no live Player dependency. Badges sit above the cut,
// so their anchoring never changes the bounds or crop of the portrait.
export function heroCard(p:Page,skin:Skin,seat:Pick<SeatView,"character"|"status">,mask:Mask={},motion?:JSX.Element|null){
  const {character:c,status:s}=seat;
  const showRole=!!s.role && show(mask,"role");
  return <View testID={p.id} style={{width:p.width,height:p.height}}>
    <View style={{width:p.width,height:p.height,overflow:"hidden",borderRadius:p.width*L.radius/L.width}}>
      {show(mask,"paper") && stock(p,skin.face.stock)}
      {show(mask,"portrait") && portrait(p,skin.hero,c.portrait)}
      {show(mask,"portrait") && motion}
      {show(mask,"binding") && paperStrip(p,skin.hero)}
      {show(mask,"binding") && stripEdge(p.width,stripWidth(p))}
      {show(mask,"faction") && faction(p,skin.hero,c.faction)}
      {show(mask,"name") && heroName(p,skin.hero,c.name)}
      {show(mask,"hp") && vitality(p,skin.hero,s.hp,s.maxHp)}
      {show(mask,"shield") && shield(p,skin.hero,s.shield)}
      {show(mask,"paper") && paperEdge(p.width)}
    </View>
    {showRole && s.role && identity(p,skin.hero,s.role)}
    {s.team && show(mask,"team") && team(p,skin.hero,s.team,!!s.role)}
  </View>;
}
