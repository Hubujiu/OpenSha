import { Text, View, signal } from "nsh";
import { cardFace } from "../ui/paper/face.tsx";
import { heroCard } from "../ui/paper/hero.tsx";
import { description } from "../ui/paper/common.tsx";
import { equipmentRack } from "../ui/paper/equipment.tsx";
import { show, slotNames, heroLayers, faceLayers } from "../ui/paper/model.ts";
import type { Layer, Mask, Slot } from "../ui/paper/model.ts";
import { brush, cream } from "../ui/paper/skin.ts";
import { skills } from "../ui/labels.ts";
import { hand, layers } from "./samples.ts";
import { button, shadow } from "./chrome.tsx";
import { inkSet } from "./ink.ts";

export function inspect(){
  const hero=signal(true),heroMask=signal<Mask>({team:false}),cardMask=signal<Mask>({});
  const chosen=signal<Slot|null>(null);
  return (width:number,height:number)=>{
    const isHero=hero(),flags=isHero?heroMask:cardMask,mask=flags();
    const labels:Partial<Record<Layer,string>>=isHero?heroLayers:faceLayers;
    const keys=Object.keys(labels) as Layer[];
    const vertical=width<551 && height>width,short=height<434;
    const tight=width<800||short,gap=tight?5:10,space=tight?10:21;
    const panel=Math.floor(Math.min(450,vertical?width-20:width*(tight?.54:.42)));
    const cols=panel>=320?4:3,rows=Math.ceil(keys.length/cols),btnH=short?28:tight?32:44;
    const total=btnH+(btnH+gap)*rows+space*2+(tight?44:78);
    const available=vertical?height-total-15:height-16;
    const w=Math.max(60,Math.floor(Math.min(412,vertical?width*.66:width*.40,
      (available-(isHero?10:0))*(isHero?.56:.68))));
    const p={id:"test",width:w,height:Math.round(w/.7)};
    function toggle(k:Layer){flags.set({...flags(),[k]:!show(flags(),k)})}
    function isolate(){
      const focus=isHero?"portrait":"art";
      const m:Partial<Record<Layer,boolean>>={};
      for(const k of keys)m[k]=k===focus;
      flags.set(m);
    }
    const slot=chosen();
    const accessory=slot&&show(mask,slot)?layers.items[slot]:null;
    const text=!isHero?hand[0].effect:slot&&accessory
      ?slotNames[slot]+" · "+accessory.card.title+"　"+accessory.card.effect
      :"刚烈　"+skills["刚烈"];
    function keyButton(key:Layer){
      const enabled=show(mask,key);
      return <View testID={"layer-"+key} role="button" onPress={()=>toggle(key)}
        accessibilityLabel={labels[key]+(enabled?"，已显示":"，已隐藏")}
        class="flex-row items-center justify-center active:opacity-65"
        style={{width:Math.floor((panel-gap*(cols-1))/cols),height:btnH,borderRadius:5,gap:tight?4:7,
          backgroundColor:enabled?"#344d5e":"#241d183d",borderWidth:1,borderColor:enabled?"#a8c5cb88":"#998b7560"}}>
        <View style={{width:tight?6:8,height:tight?6:8,borderRadius:6,
          backgroundColor:enabled?"#b5dbba":"#00000000",borderColor:enabled?"#d4ecba":"#b9ac92",borderWidth:1}}/>
        <Text style={{fontSize:tight?12:15,color:enabled?cream:"#c4b8a8"}}>{labels[key]}</Text>
      </View>;
    }
    const controls=<View class="justify-center" style={{width:panel,gap:space}}>
      <View class="flex-row items-center" style={{gap}}>
        {button("inspect-hero","武将",()=>hero.set(true),isHero,btnH,tight)}
        {button("inspect-card","手牌",()=>hero.set(false),!isHero,btnH,tight)}
        <View class="flex-1"/>
        {button("solo",isHero?"仅立绘":"仅插画",isolate,false,btnH,tight)}
        {button("reset","全开",()=>{flags.set({});chosen.set(null)},false,btnH,tight)}
      </View>
      <View style={{gap}}>
        {Array.from({length:rows},(_,i)=>
          <View class="flex-row" style={{gap}}>{keys.slice(i*cols,(i+1)*cols).map(keyButton)}</View>)}
      </View>
      <View class="items-center justify-center" style={{height:tight?44:78}}>
        {!tight&&show(mask,"effect")&&<Text style={{color:"#caaf89",fontFamily:brush,fontSize:21}}>效果说明</Text>}
        {show(mask,"effect")&&description("test",text,tight?12:16,cream)}
      </View>
    </View>;
    return <View class="flex-1 items-center justify-center"
      style={{flexDirection:vertical?"column":"row",gap:vertical?10:Math.min(width*.09,130)}}>
      <View class="items-center" style={{gap:6,width:w}}>
        <View style={show(mask,"paper")?shadow(w):{}}>
          {isHero?heroCard(p,inkSet,layers,mask):cardFace(p,inkSet.face,hand[0],mask)}
        </View>
        {isHero&&equipmentRack(p.id,w,layers.items,mask,k=>chosen.set(chosen()===k?null:k))}
      </View>
      {controls}
    </View>;
  };
}
