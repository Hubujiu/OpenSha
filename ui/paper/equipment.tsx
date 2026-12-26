import { Canvas, Text, View } from "nsh";
import { tabStock } from "./material.tsx";
import type { Equipment, Items, Mask, Slot } from "./model.ts";
import { show, slots, slotNames } from "./model.ts";
import { brush, cream, indigo, ink, red } from "./skin.ts";

// Icons use a local 48-unit grid. They are a property of a slot, not an
// illustration, the effect text, or the card occupying that slot.
export function slotMark(slot:Slot,size:number){
  return <Canvas style={{width:size,height:size,pointerEvents:"none"}} draw={(g,r)=>{
    g.scale(r.width/48,r.height/48);
    const color=slot==="weapon"||slot==="offensive"?red:indigo;
    g.strokeStyle=color;g.fillStyle=color;g.lineJoin="round";g.lineCap="round";
    const path=(xy:number[],fill=true,width=3)=>{
      g.lineWidth=width;g.beginPath();g.moveTo(xy[0],xy[1]);
      for(let i=2;i<xy.length;i+=2)g.lineTo(xy[i],xy[i+1]);
      if(fill){g.closePath();g.fill()}else g.stroke();
    };
    if(slot==="weapon"){
      path([42,4,39,15,20,34,14,28,33,9]);
      path([9,25,23,39],false,4);path([16,33,7,42],false,5);
      path([9,41,7,35,3,45,12,43]);g.strokeStyle=cream;path([20,28,37,11],false,1.35);
    }else if(slot==="armor"){
      path([6,12,17,5,24,13,31,5,42,12,36,21,38,39,24,44,10,39,12,21]);
      g.strokeStyle=cream;path([15,10,24,19,33,10],false,2.4);
      for(let j=0;j<3;j++)path([16,22+6*j,24,25+6*j,32,22+6*j],false,2);
    }else if(slot==="treasure"){
      path([5,19,10,10,38,10,43,19,43,39,5,39]);
      path([18,11,19,6,29,6,30,11],false,3);
      g.strokeStyle=cream;path([5,23,43,23],false,2.8);g.fillStyle=cream;
      path([19,21,29,21,29,28,24,31,19,28]);
    }else{
      path([4,27,13,13,13,3,21,9,29,7,37,14,42,26,33,20,38,32,33,30,37,42,11,42,22,26,12,28,7,32]);
      g.fillStyle=cream;g.beginPath();g.arc(15,19,2,0,Math.PI*2);g.fill();
      g.strokeStyle=color;path([35,7,46,7],false,3.5);
      if(slot==="defensive")path([40.5,1.5,40.5,12.5],false,3.5);
    }
  }}/>;
}
export type Detail = (slot:Slot, equipment: Equipment)=>void;
export function equipmentSlot(id:string,slot:Slot,item:Equipment,w:number,h:number,onDetail:Detail){
  const compact=w<83, value=slot==="weapon"?String(item.value):"";
  const size=Math.floor(Math.min(h*.76,w*(compact?(value?.56:.80):.24),35));
  const fs=Math.floor(Math.min(22,h*.59,(w-size-(value?23:12))/item.card.title.length));
  return <View testID={id+"-"+slot} accessibilityLabel={slotNames[slot]+"，"+item.card.title+"，"+item.card.effect}
    role="button" onPress={()=>onDetail(slot,item)}
    class="items-center justify-center flex-row active:opacity-75"
    style={{width:w,height:h,...tabStock(h),gap:compact?0:3}}>
    {slotMark(slot,size)}
    {!compact&&<Text style={{fontFamily:brush,color:ink,fontSize:fs,numberOfLines:1}}>{item.card.title}</Text>}
    {!!value&&<Text style={{fontSize:Math.min(17,h*.51,w*.32),color:red,fontWeight:700}}>{value}</Text>}
  </View>;
}
export function rackHeight(width:number){
  const h=Math.min(44,Math.max(22,width*.133));
  return (width<200?h:2*h+4);
}
export function equipmentRack(id:string,width:number,items:Items,mask:Mask,onDetail:Detail){
  const active=slots.filter(key=>items[key]);
  const h=Math.min(44,Math.max(22,width*.133)),gap=width<200?2:4;
  const rows=width<200?[active]:[active.filter(k=>k==="weapon"||k==="armor"),
    active.filter(k=>k!=="weapon"&&k!=="armor")].filter(row=>row.length>0);
  return <View testID={id+"-items"} style={{width,height:rackHeight(width),gap}}>
    {rows.map(row=>{
      const w=(width-(row.length-1)*gap)/Math.max(1,row.length);
      return <View class="flex-row" style={{gap,height:h}}>
        {row.map(k=>show(mask,k) ? equipmentSlot(id,k,items[k]!,w,h,onDetail) : <View style={{width:w,height:h}}/>)}
      </View>;
    })}
  </View>;
}
