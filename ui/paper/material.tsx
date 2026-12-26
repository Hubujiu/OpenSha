import { View } from "nsh";
import type { BoxShadowLayer } from "nsh";

// The key light is above the top-left corner. Lengths track printed width,
// with a lower bound so the paper edge still reads at table distance.
export function sheet(width:number){
  const t=Math.max(.85,Math.min(3.6,width*.009));
  const boxShadow:BoxShadowLayer[]=[
    {x:.24*t,y:.56*t,color:"#e0cfb1"},
    {x:.39*t,y:.98*t,color:"#988367"},
    {x:.50*t,y:1.23*t,color:"#6e5942"},
    {x:.7*t,y:1.52*t,blur:1.25*t,color:"#120c0694"},
    {x:1.7*t,y:2.9*t,blur:4.5*t,color:"#0c090857"},
    {x:2.2*t,y:4*t,blur:7.5*t,color:"#100c0926"}
  ];
  return {borderRadius:width*.051,boxShadow};
}
export function paperEdge(width:number){
  const t=Math.max(.5,width*.0037);
  return <View class="absolute inset-0" style={{pointerEvents:"none",borderRadius:width*.051,
    boxShadow:[
      {inset:true,x:t,y:t*1.2,blur:t*1.5,color:"#fff7e494"},
      {inset:true,x:-t,y:-t*1.5,blur:2*t,color:"#5134155b"}
    ]}}/>;
}
export function stripEdge(width:number,left:number){
  return <View class="absolute" style={{pointerEvents:"none",top:0,bottom:0,left:left-1,
    width:Math.max(3,width*.026),backgroundImage:"linear-gradient(90deg,#1f15246b,#25152520 32%,#160f0a00 100%)"}}/>;
}
export function tabStock(h:number){
  const t=Math.max(1,h*.042);
  const boxShadow:BoxShadowLayer[]=[
    {inset:true,x:0,y:t*.73,blur:t,color:"#fff8e7e8"},
    {inset:true,x:-.5*t,y:-.6*t,blur:1.8*t,color:"#78503336"},
    {x:.35*t,y:t,color:"#9c8564"},
    {x:t,y:1.9*t,blur:2.1*t,color:"#170e068a"}
  ];
  return {backgroundColor:"#f6ebd6",borderRadius:h*.138,boxShadow,
    backgroundImage:"linear-gradient(159deg,#fbf4e7,#f8eddb 42%,#e6d7be 100%)"};
}
export function tabDepth(w:number,round:boolean){
  const t=Math.max(1,w*.034);
  const boxShadow:BoxShadowLayer[]=[
    {x:.95*t,y:1.7*t,blur:1.3*t,color:"#240f05ad"},
    {x:1.6*t,y:2.6*t,blur:2.6*t,color:"#2f1c106e"},
    {x:1.9*t,y:3.2*t,blur:4.6*t,color:"#100a082d"}
  ];
  return <View class="absolute" style={{pointerEvents:"none",left:w*.036,top:w*.04,
    width:w*.928,height:w*.928,borderRadius:round?w*.5:w*.13,boxShadow}}/>;
}
