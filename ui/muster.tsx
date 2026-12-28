import { Image, Scroll, Text, View, batch, computed, signal } from "nsh";
import { Input, Tooltip } from "nsh/base";
import type { General } from "../engine/cards.ts";
import { generals } from "../standard/identity.ts";
import { smallPortraits } from "../art/assets.ts";
import { brush, button, gold, ivory, soft } from "./pieces.tsx";
import { heroCue } from "./feedback.ts";
import { flourish } from "./fx.tsx";
import { skills } from "./labels.ts";
import type { Media } from "./media.ts";

const groups=["全部","魏","蜀","吴","群","神"];
const shadow="0 2px 4px #080403";
const press={transform:[{translateY:2},{scale:.965}]};

export function muster(media:Media) {
  const visible=signal(false),chosen=signal<General|null>(null),pending=signal<General|null>(null);
  const group=signal("全部"),query=signal("");
  // Limit search updates to the roster so typing never remounts the IME.
  const list=computed(()=>{
    const key=query().trim(),faction=group();
    return generals.filter(hero=>(faction==="全部"||hero.faction===faction) &&
      (!key||hero.name.includes(key)||hero.skills.some(skill=>skill.includes(key))));
  });
  const click=()=>media.listen("latch",1.1,.43);
  function open(){
    click();
    batch(()=>{group.set("全部");query.set("");pending.set(chosen());visible.set(true)});
  }
  function close(){click();visible.set(false)}
  function finish(hero:General|null){
    if(hero)media.listen("seal",1,.58);
    else click();
    batch(()=>{chosen.set(hero);visible.set(false)});
  }
  function entry(id:string,width:number,height:number){
    const hero=chosen(), size=Math.min(height-6,width*.24);
    return <View testID={id} role="button" accessibilityLabel={hero?"已点将"+hero.name:"点将"}
      onPress={open} activeStyle={press} class="flex-row items-center justify-center"
      style={{width,height,gap:width<104?3:7,borderWidth:1,borderColor:hero?"#ffde8c":"#c59f64",
        borderRadius:4,boxShadow:"0 3px 5px #10080a9c",
        backgroundImage:hero?"linear-gradient(180deg,#983b1f,#51190e)":"linear-gradient(180deg,#3e3229,#120f10)"}}>
      <Image src={smallPortraits[hero?.name??"关羽"]} class="object-cover"
        style={{width:size,height:size,borderRadius:size/2,objectPosition:"center 12%"}}/>
      <Text style={{fontFamily:brush,color:hero?"#ffe19a":ivory,fontSize:Math.min(22,width*.17,height*.5)}}>
        {hero?.name??"点将"}
      </Text>
    </View>;
  }
  function dialog(width:number,height:number){
    const narrow=width<560,tight=height<475;
    const w=Math.min(830,width-(narrow?14:34)),h=Math.min(748,height-(tight?12:32));
    const pad=narrow||tight?10:20,gap=tight?5:narrow?7:11,inner=w-2*pad-4;
    const cols=narrow?4:w<686?6:7;
    const tw=Math.floor((inner-(cols-1)*gap)/cols);
    const th=cols===7 && !tight?Math.round(Math.max(tw*.95,Math.min(tw*1.22,(h-284)/4))):Math.round(tw*(tight?1.04:1.22));
    const faction=group();
    return <View class="absolute inset-0 items-center justify-center" style={{backgroundColor:"#07070bc7"}}>
      <View class="absolute inset-0" onPress={close} accessibilityLabel="关闭点将弹窗"/>
      <View testID="muster" style={{width:w,height:h,padding:pad,gap,borderColor:"#dfb673",borderWidth:1,borderRadius:8,
        backgroundImage:"linear-gradient(160deg,#38281e,#19171a 38%,#101722 85%,#271910)",boxShadow:"0 12px 48px #000000d0"}}>
        <View class="flex-row items-center justify-between" style={{gap:8}}>
          <Text style={{fontFamily:brush,fontSize:tight||narrow?24:32,color:gold}}>点将</Text>
          {!narrow && <Text style={{color:soft,fontSize:tight?13:15}}>下一局直接使用指定主将</Text>}
          {button("muster-close","返回",close,false,true,true)}
        </View>
        <View class="flex-row items-center" style={{gap:6}}>
          <Input testID="muster-search" accessibilityLabel="搜索武将或技能" placeholder="搜索武将或技能"
            value={query()} onChange={e=>query.set(e.value)} maxLength={24} autoCorrect={false}
            style={{flex:1,height:tight?34:40,fontSize:15,paddingHorizontal:12,color:ivory,placeholderColor:"#bcac96",
              backgroundColor:"#0d0f13",borderRadius:4,borderWidth:1,borderColor:"#8c6b44"}}/>
          {query()!=="" && button("muster-reset","清空",()=>query.set(""),false,true,true)}
        </View>
        <View class="flex-row" style={{height:tight?31:38,borderBottomWidth:1,borderColor:"#856a46"}}>
          {groups.map(name=><View role="button" testID={"faction-"+name} accessibilityLabel={name}
            accessibilityState={{selected:faction===name}} class="flex-1 items-center justify-center" activeStyle={press}
            onPress={()=>{media.listen("flick",1.1,.22);group.set(name)}}
            style={{backgroundColor:faction===name?"#862c1b":"#100e1044",borderBottomWidth:faction===name?2:0,borderColor:gold}}>
            <Text style={{fontFamily:brush,color:faction===name?ivory:gold,fontSize:narrow?17:20}}>{name}</Text>
          </View>)}
        </View>
        {list().length?<Scroll class="flex-1" testID="muster-roster">
          <View class="flex-row" style={{width:inner,gap,flexWrap:"wrap",paddingBottom:4}}>
            {list().map(hero=>{
              const marked=()=>pending()===hero;
              return <View testID={"nominate-"+hero.name} role="button" accessibilityLabel={"点选"+hero.name}
                accessibilityState={{selected:marked()}} activeStyle={press} hoverStyle={{borderColor:ivory}}
                tooltip={<Tooltip delay={300} offset={6} style={{width:250,padding:12,gap:5,borderWidth:1,
                  borderColor:gold,backgroundColor:"#151419fa",borderRadius:5}}>
                  <Text style={{color:gold,fontSize:20,fontFamily:brush}}>{hero.faction+" · "+hero.name}</Text>
                  {hero.skills.map(k=><Text style={{color:ivory,fontSize:14,lineHeight:20}}>{k+" · "+skills[k]}</Text>)}
                </Tooltip>}
                onPress={()=>{pending.set(hero);media.show(heroCue(hero),650)}}
                class="overflow-hidden" style={{width:tw,height:th,borderRadius:4,borderWidth:marked()?2:1,
                  backgroundColor:"#110e0a",borderColor:marked()?"#ffdf89":"#755837"}}>
                <Image src={smallPortraits[hero.name]} class="absolute inset-0 w-full h-full object-cover" style={{objectPosition:"center 12%"}}/>
                <View class="absolute inset-0 justify-end items-center" style={{paddingBottom:3,
                  backgroundImage:"linear-gradient(180deg,#00000000 40%,"+(marked()?"#932610":"#120d0b")+")"}}>
                  <Text style={{fontFamily:brush,color:ivory,textShadow:shadow,fontSize:Math.min(20,tw*.235)}}>{hero.name}</Text>
                </View>
                <Text class="absolute" style={{left:2,top:2,paddingHorizontal:3,fontSize:12,color:ivory,backgroundColor:"#24130ccc"}}>{hero.faction}</Text>
                {marked() && <>
                  {flourish(media,heroCue(hero).accent)}
                  <Text class="absolute" style={{right:1,top:1,fontSize:14,paddingHorizontal:3,color:ivory,backgroundColor:"#a23619"}}>✓</Text>
                </>}
              </View>
            })}
          </View>
        </Scroll>:<View class="flex-1 items-center justify-center">
          <Text style={{color:soft,fontSize:15}}>{faction==="神"?"当前标准将池暂无可用神将":"没有符合条件的武将"}</Text>
        </View>}
        <View style={{borderTopWidth:1,borderColor:"#856a46",paddingTop:gap,gap,alignItems:"center",
          flexDirection:narrow?"column":"row",justifyContent:"space-between"}}>
          <Text testID="muster-selected" style={{fontSize:narrow||tight?13:16,color:ivory}}>
            {pending()?"下局主将 · "+pending()!.name+"   "+pending()!.skills.join(" / "):"选择下一局的主将"}
          </Text>
          <View class="flex-row" style={{gap:8}}>
            {chosen() && button("muster-clear","取消点将",()=>finish(null),false,true,true)}
            {button("muster-confirm","确认点将",()=>finish(pending()),true,!!pending(),true)}
          </View>
        </View>
      </View>
    </View>;
  }
  return {visible,chosen,entry,dialog,consume:()=>chosen.set(null)};
}
