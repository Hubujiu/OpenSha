import { Canvas, Image, Text, View } from "nsh";
import type { ImageAsset } from "nsh";
import type { Page, Rect } from "./skin.ts";
import { brush, ink } from "./skin.ts";

export function at(box:Rect){
  return {left:box.x,top:box.y,width:box.width,height:box.height};
}
export function printed(id:string,asset:ImageAsset,box:Rect){
  return <Image testID={id} class="absolute" src={asset}
    style={{...at(box),pointerEvents:"none",objectFit:"fill"}}/>;
}
export function glyph(id:string,asset:ImageAsset,box:Rect,sx:number,sy:number,sw:number,sh:number){
  return <Canvas testID={id} class="absolute" style={{...at(box),pointerEvents:"none"}}
    draw={(ctx,area)=>ctx.drawImage(asset,sx,sy,sw,sh,0,0,area.width,area.height)}/>;
}
export function stock(page:Page,paper:ImageAsset){
  return printed(page.id+"-paper",paper,{x:0,y:0,width:page.width,height:page.height});
}
export function lettering(id:string,label:string,box:Rect,color=ink,vertical=false){
  const count=Math.max(1,Array.from(label).length);
  const fontSize=.88*Math.min(box.width/(vertical?1:count),box.height/(vertical?count:1));
  return <View testID={id} class="absolute items-center justify-center" style={{...at(box),pointerEvents:"none"}}>
    <Text style={{fontFamily:brush,fontSize,lineHeight:fontSize*1.08,color,textAlign:"center"}}>
      {vertical?Array.from(label).join("\n"):label}
    </Text>
  </View>;
}
export function description(id:string,text:string,fontSize:number,color=ink){
  return <Text testID={id+"-effect"} style={{color,fontSize,lineHeight:fontSize*1.45,textAlign:"center"}}>{text}</Text>;
}
