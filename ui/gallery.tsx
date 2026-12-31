import { displaySkills } from "./skill-order.ts";
import { Scroll, Text, View, signal } from "nsh";
import { productCards as pack } from "../standard/product-table.ts";
import { productHeroes } from "../standard/product-heroes.ts";
import { pip } from "../engine/cards.ts";
import type { Card } from "../engine/cards.ts";
import { brush, button, face, gold, hp, ivory, line, portrait, soft } from "./pieces.tsx";
import { describe, skills, skillTitle } from "./labels.ts";
import { cardCue, heroCue } from "./feedback.ts";
import { flourish } from "./fx.tsx";
import type { Media } from "./media.ts";
import type { studioGallery } from "./studio.tsx";

const first = new Set<string>();
const generals = productHeroes.map(hero => hero.general);
const prints = pack.filter(c=>!first.has(c.name) && !!first.add(c.name));
const copies = new Map<string,Card[]>();
for(const c of pack) {
  const group=copies.get(c.name) ?? [];
  group.push(c);copies.set(c.name,group);
}
export function gallery(media:Media, studio?:ReturnType<typeof studioGallery>) {
  const topic = signal(0), index=signal(0);
  const topics = ["牌面","武将","全牌堆"];
  if(studio)topics.push("立绘");
  function select(i:number,section=topic()){
    topic.set(section);index.set(i);
    if(section===3&&studio){studio.open();return;}
    media.show(section===1?heroCue(generals[i]):cardCue((section===2?pack:prints)[i]),1200);
  }
  function page(width:number,height:number,back:()=>void) {
    if(topic()===3&&studio)return studio.page(width,height,()=>select(0,1));
    const kind=topic(),current=index(),hero=kind===1,physical=kind===2;
    const list=physical?pack:prints, count=hero?generals.length:list.length;
    const person=hero?generals[current]:null,card=hero?null:list[current];
    const linked=card ? copies.get(card.name)! : [];
    const small=width<660 && height>width, tight=height<500, tiny=width<390;
    const pad=tight||small?9:20;
    const inner=height-2*pad-(tight?83:105);
    const area=small ? height*.385:inner;
    const h=Math.min(540,Math.max(122,Math.floor(Math.min(area-12,width*(small?.64:.37)))));
    const w=Math.round(h*(hero?2/3:.7));
    const cols=small ? 4 : tight||width<1030?5:6;
    const rows=small && height>=752 ? 3:2;
    const capacity=cols*rows,begin=Math.floor(current/capacity)*capacity;
    const previewWidth=small?width-2*pad:width*.35;
    const rightWidth=small?width-2*pad:width-2*pad-previewWidth-10;
    const gap=small||tight?5:10;
    const notes=small?0:tight?65:125;
    const th=Math.max(54,Math.min(209,Math.floor(((small?inner-area:inner)-notes-3*gap)/rows),
      Math.floor((rightWidth-(cols-1)*gap)/cols/.7)));
    const tw=Math.floor(th*(hero?2/3:.7));
    const label=person?.name ?? card!.name;
    const accent=person ? heroCue(person).accent : cardCue(card!).accent;
    const details=<View class="justify-center" style={{flexShrink:1, gap:tight||small?4:8}}>
      <View class="flex-row items-center" style={{gap:10,flexWrap:"wrap"}}>
        <Text testID="gallery-name" style={{fontFamily:brush,fontSize:tight||small?24:36,color:ivory}}>{label}</Text>
        {person && hp(person.hp,person.hp,true)}
        {!small && <Text style={{color:gold,fontSize:tight?13:16}}>{person?person.faction+"   "+displaySkills(person).map(skillTitle).join(" · "):
          pip(card!)+"   "+card!.family+"牌   ·   "+(physical?"编号 "+(current+1):"牌堆中 "+linked.length+" 张")}</Text>}
      </View>
      {person ? displaySkills(person).map(k=>
        <Text style={{fontSize:small||tight?12:15,color:ivory,numberOfLines:small?3:tight?1:2}}>{skillTitle(k)+" · "+(skills[k]??"")}</Text>)
        : <Text style={{fontSize:small||tight?13:17,color:ivory,numberOfLines:small?5:2}}>{describe(card!)}</Text>}
      {card && small && <Text style={{color:gold,fontSize:13}}>{pip(card)+"   ·   "+(physical?"编号 "+(current+1):"共 "+linked.length+" 张")}</Text>}
      {!small&&!tight&&card && <Text style={{color:soft,fontSize:14,numberOfLines:1}}>
        {linked.slice(0,14).map(c=>pip(c)).join("   ") + (linked.length>14?"   …":"")}
      </Text>}
    </View>;
    function tile(i:number) {
      return <View testID={"tile-"+i} role="button" accessibilityLabel={(hero?generals[i].name:pip(list[i])+list[i].name)}
        onPress={()=>select(i)} class="active:opacity-80" style={{width:tw,height:th,
          boxShadow:current===i?"0 0 12px #ffcf58da":"0 2px 5px #0d070760"}}>
        {hero?portrait(generals[i],tw,th,true):face(list[i],tw,th,current===i,true)}
        {hero&&<View class="absolute inset-0" style={{borderRadius:4,borderColor:current===i?"#ffdc86":line,borderWidth:current===i?2:1}}/>}
      </View>;
    }
    return <View testID="gallery" class="flex-1" style={{padding:pad,backgroundColor:"#170f0aca"}}>
      <View class="flex-row items-center justify-between" style={{height:tight?36:45}}>
        {!small && width>830 && <Text style={{fontFamily:brush,color:gold,fontSize:31}}>藏珍阁</Text>}
        <View class="flex-row" style={{gap:tiny?3:7}}>
          {topics.map((t,i)=>button("tab-"+i,t,()=>select(0,i),kind===i,true,true))}
        </View>
        {button("gallery-exit","返回",back,false,true,true)}
      </View>
      <View class="flex-1 items-center" style={{flexDirection:small?"column":"row", gap:small?0:10}}>
        <View class="items-center justify-center" style={{height:area,width:previewWidth,
          flexDirection:small?"row":"column",gap:small?13:0}}>
          <View testID="replay" role="button" accessibilityLabel="重播效果" onPress={()=>select(current)}
            class="active:opacity-90" style={{width:w,height:h,overflow:"hidden",borderRadius:8,
              boxShadow:"0 10px 26px #080503c8"}}>
            {person?portrait(person,w,h,true):face(card!,w,h,false,true)}
            {flourish(media,accent,true)}
            {person&&<View class="absolute inset-0" style={{borderWidth:1.5,borderRadius:8,borderColor:gold}}/>}
          </View>
          {small&&<Scroll style={{width:previewWidth-w-17,maxHeight:area-4}}>
            <View style={{gap:10}}>{details}{button("play-preview","重播",()=>select(current),false,true,true)}</View>
          </Scroll>}
        </View>
        <View class="flex-1 justify-center" style={{gap,width:rightWidth}}>
          {!small&&<View class="flex-row items-center justify-between" style={{minHeight:notes,gap:10}}>
            {details}{!tight&&button("play-preview","重播",()=>select(current),false,true,true)}
          </View>}
          <View class="flex-row" style={{width:rightWidth,flexWrap:"wrap",gap}}>
            {Array.from({length:Math.min(capacity,count-begin)},(_,n)=>tile(n+begin))}
          </View>
        </View>
      </View>
      <View class="flex-row justify-between items-center" style={{height:tight?39:52,borderTopWidth:1,borderColor:line,paddingTop:5}}>
        <View class="flex-row" style={{gap:tiny?3:6}}>
          {button("mute",media.sound()?"声音开":"静音",media.toggleSound,false,true,true)}
          {width>=540&&button("music",media.music()?"配乐开":"配乐关",media.toggleMusic,false,media.sound(),true)}
          {width>=540&&button("voice",media.voice()?"报牌开":"报牌关",media.toggleVoice,false,media.sound(),true)}
          {button("motion",media.motion()?"动效开":"动效关",media.toggleMotion,false,true,true)}
        </View>
        {!small&&!tight&&<Text style={{fontSize:14,color:soft}}>点击大图可重播效果</Text>}
        <View class="flex-row items-center" style={{gap:tiny?6:12}}>
          {button("prev-page",small?"‹":"上一页",()=>select(Math.max(0,begin-capacity)),false,begin>0,true)}
          <Text testID="art-position" style={{color:ivory,fontSize:tiny?12:15}}>{(current+1)+" / "+count}</Text>
          {button("next-page",small?"›":"下一页",()=>select(begin+capacity),false,begin+capacity<count,true)}
        </View>
      </View>
    </View>;
  }
  return {page,open:()=>select(0,0)};
}
