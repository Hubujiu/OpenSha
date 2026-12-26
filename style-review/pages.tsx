import { Image, Text, View } from "nsh";
import type { AnimatedValue } from "nsh";
import { paperEdge } from "../ui/paper/material.tsx";
import { stock } from "../ui/paper/common.tsx";
import { heroCard } from "../ui/paper/hero.tsx";
import { cardFace } from "../ui/paper/face.tsx";
import { equipmentRack, rackHeight } from "../ui/paper/equipment.tsx";
import type { Detail } from "../ui/paper/equipment.tsx";
import { cream } from "../ui/paper/skin.ts";
import { inkSet } from "./ink.ts";
import { blank, hand, scenes } from "./samples.ts";
import { button, caption, shadow } from "./chrome.tsx";
import { relief } from "./relief.tsx";
import painting from "./assets/paper/xiahou-art.webp";

export type Actions={
  detail:Detail; play:(i:number)=>void; pulse:AnimatedValue; chosen:number;
  toggle:(key:"raw"|"small"|"hp"|"pip"|"shield")=>void;
  raw:boolean; small:boolean; hp:number; pip:number; shield:number;
};
function three(vertical:boolean,gap:number,render:(i:number)=>ReturnType<typeof View>){
  return <View class="flex-1 items-center justify-center" style={{gap,flexDirection:vertical?"column":"row"}}>
    <View class="flex-row" style={{gap}}>{render(0)}{render(1)}</View>
    {render(2)}
  </View>;
}
export function compare(width:number,height:number,a:Actions){
  const vertical=width<height*.87;
  const gap=Math.floor(Math.min(112,width*(vertical?.088:.067)));
  const row=(height-(vertical?18:0))/(vertical?2:1);
  const w=Math.floor(Math.min((width-(vertical?2.3:3.25)*gap)/(vertical?2:3),
    (row-(vertical?56:69))*.572,400));
  const cardW=Math.max(60,Math.floor(Math.min(w,(row-rackHeight(w)-50)*.7)));
  const cardH=Math.round(cardW/.7);
  const tight=cardW<202;
  function render(i:number){
    const p={id:"seat-"+i,width:cardW,height:cardH};
    const s=scenes[i],seat=i===1?{...s,status:{...s.status,shield:a.shield}}:s;
    const label=["身份未明","身份已明","组队对局"][i];
    return <View class="items-center" style={{width:cardW,gap:tight?5:9}}>
      {caption(label,cardW,tight)}
      <View role="button" testID={"state-"+i} accessibilityLabel={label+"，夏侯惇"} style={shadow(cardW)}
        onPress={()=>i===1?a.toggle("shield"):a.play(2+i)}>
        {heroCard(p,inkSet,seat,{},a.chosen===i+2?relief(a.pulse,2):null)}
      </View>
      {i===0?<View class="items-center" style={{width:cardW,height:rackHeight(cardW),paddingTop:tight?3:10}}>
        <Text style={{color:"#e6d9c4b0",fontSize:tight?12:15}}>未装备</Text>
      </View>:equipmentRack(p.id,cardW,seat.items,{},a.detail)}
    </View>;
  }
  return three(vertical,vertical?Math.min(14,gap):gap,render);
}

export function prints(width:number,height:number,a:Actions){
  const vertical=width<height*.88;
  const gap=Math.min(44,width*(vertical?.032:.029)),tight=height<410||width<580;
  const controls=tight?39:48;
  const H=Math.max(84,Math.floor(Math.min((height-controls-(vertical?88:48))/(vertical?2:1),
    (width-(vertical?2:4)*gap)/(vertical?1.4:2.1),790)));
  const h=a.small?Math.min(H,160):H;
  function tile(i:number){
    const raw=i===2&&a.raw;
    const w=Math.round(h*(raw?2/3:.7)),p={width:w,height:h,id:"print-"+i};
    const f=hand[a.pip];
    const seat={...blank,status:{...blank.status,hp:a.hp}};
    const animation=a.chosen===i?relief(a.pulse,i):null;
    return <View class="items-center" style={{gap:tight?3:8}}>
      <View style={{width:w,height:h,...shadow(w)}}>
        {i===2&&!raw
          ?heroCard(p,inkSet,seat,{},animation)
          :<View style={{width:w,height:h,borderRadius:w*.051,overflow:"hidden"}}>
             {i===0?stock(p,inkSet.face.stock):i===1?cardFace(p,inkSet.face,f):<Image src={painting} style={{width:w,height:h}}/>}
             {i===0&&paperEdge(w)}
             {animation}
           </View>}
        <View testID={"sample-"+i} role="button" class="absolute inset-0"
          accessibilityLabel={["纸牌基座","雷杀","夏侯惇"][i]} onPress={()=>raw?a.toggle("raw"):a.play(i)}/>
        {i===2&&!raw&&<View testID="vital" role="button" accessibilityLabel="切换体力" class="absolute"
          style={{width:w*.164,height:h}} onPress={()=>a.toggle("hp")}/>}
      </View>
      {caption(["纸牌基座","雷杀","夏侯惇"][i],w,tight||w<180)}
    </View>;
  }
  return <View class="flex-1">
    <View class="flex-row items-center justify-center" style={{height:controls,gap:6}}>
      {button("scale",a.small?"放大":"手牌尺寸",()=>a.toggle("small"),a.small,30,true)}
      {button("pip","换点数花色",()=>a.toggle("pip"),!!a.pip,30,true)}
      {button("art",a.raw?"武将牌":"看立绘",()=>a.toggle("raw"),a.raw,30,true)}
    </View>
    {three(vertical,gap,tile)}
  </View>;
}
