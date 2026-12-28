import { AnimatedValue, Image, Text, View, batch, platform, signal } from "nsh";
import type { Perspective } from "../engine/view.ts";
import { initialHp } from "../engine/codes.ts";
import { contestHp } from "../engine/contest/opening.ts";
import { forms } from "../standard/contest.ts";
import { portraits, smallPortraits } from "../art/assets.ts";
import { crest } from "./contest.ts";
import { objective, skills } from "./labels.ts";
import { brush, gold, hp, ivory } from "./pieces.tsx";
import { heroCue } from "./feedback.ts";
import { flourish } from "./fx.tsx";
import { corners, heading } from "./lobby.tsx";
import type { Media } from "./media.ts";

const shadow="0 2px 5px #030203";
const dim="#100d0ef5";
const press={transform:[{translateY:2},{scale:.967}]};

function instructions(v:Perspective) {
  const c=v.contest,actor=v.players[0],lord=v.players[v.first].general;
  if(!c)return (lord?"主公 "+lord.name+"  ·  ":"")+objective[actor.role!];
  if(c.offers.length)return "叫阵 "+c.offers.map(n=>n||"过").join(" · ")+"    "+(v.first+1)+" 号位坐庄";
  if(c.bidding)return "争选明将  ·  "+(7-v.candidates.length)+"/6";
  if(actor.general)return "已选 "+actor.general.name+"  ·  "+(c.paired?"选择副将":"选择第 "+(c.bench.length+1)+" 位后备");
  return c.key==="court"&&lord?"明忠 "+lord.name+" 先手":forms[c.key][1];
}

export function draftStage(media:Media) {
  const focus=signal(0),detail=signal(false),picking=signal(false);
  const enter=new AnimatedValue(1),flash=new AnimatedValue(0);
  function reset(){
    batch(()=>{focus.set(0);detail.set(false);picking.set(false)});
    enter.set(1);flash.set(0);
  }
  function preview(i:number){
    if(picking())return;
    if(focus()!==i && media.motion()){
      enter.set(0);void enter.timing(1,{duration:165});
    }
    batch(()=>{focus.set(i);detail.set(true)});
  }
  return function draft(v:Perspective,w:number,h:number,select:(i:number)=>void,back:()=>void,fault:string,nominee?:string){
    const c=v.contest,actor=v.players[0],list=v.candidates;
    // Read focus only inside reactive bindings, keeping hover targets mounted.
    const index=()=>Math.min(focus(),list.length-1),hero=()=>list[index()];
    const narrow=w<540,short=h<480,compact=h<620;
    const gap=Math.max(4,Math.min(16,Math.round(h*.014))),margin=narrow?9:18;
    const titleSize=Math.min(39,Math.max(20,Math.min(w*.061,h*.054)));
    const status= instructions(v);
    const headerHeight=Math.max(32,titleSize*1.3);
    const statusSize=short||narrow?13:16;
    const statusHeight=(statusSize+4)*Math.max(1,Math.ceil(status.length*statusSize/(w-margin*2)));
    const noteHeight=(c?.bidding?20+gap:0)+(fault?30+gap:0);
    const foot=short?17:22,info=short?24:32;
    const tw=Math.floor(Math.min(131,Math.max(58,h*.153),(w-margin*2-(list.length-1)*gap)/list.length));
    const th=Math.min(Math.round(tw*1.27),Math.round(h*.205));
    const stageH=Math.floor(h-headerHeight-statusHeight-noteHeight-foot-info-th-gap*8);
    const ph=Math.min(550,stageH,Math.round(w*1.075)),pw=Math.round(ph*.735);
    const side=(w-pw)/2,aside=side>=(short?175:218);
    const health=()=>c?contestHp(c.key,c.paired&&actor.general?Math.floor((hero().hp+actor.general.hp)/2):hero().hp,
      c.leaders.includes(0),v.first===0):initialHp(hero().hp,actor.role!,v.players.length);
    const prompt=c?forms[c.key][0]+" · "+crest(v,actor):"你的身份 · "+actor.role;
    const descWidth=aside?Math.min(334,side-32):Math.min(390,w-22);
    const font=short||narrow?13:16;
    async function choose(i:number){
      if(picking())return;
      batch(()=>{picking.set(true);focus.set(i);detail.set(false)});
      const pick=list[i];
      media.show({...heroCue(pick),seat:0},950);
      if(media.motion())await flash.timing(1,{duration:245});
      batch(()=>{reset();select(i)});
    }
    function dismiss(){
      if(!picking()){reset();back()}
    }
    return <View testID="draft-pool" class="flex-1 items-center justify-center"
      style={{gap,backgroundImage:"linear-gradient(180deg,#0a080bbb,#1013213b 48%,#0b090ce0)"}}>
      <View testID="role" class="flex-row items-center justify-center" style={{height:headerHeight,width:w}}>
        {heading(prompt,titleSize,narrow?6:Math.min(w*.135,155))}
        <View class="absolute justify-center" role="button" testID="draft-back" accessibilityLabel="返回" onPress={dismiss}
          activeStyle={press} style={{left:margin,height:34,width:narrow?48:70}}>
          <Text style={{color:ivory,textShadow:shadow,fontSize:narrow?14:17}}>‹ 返回</Text>
        </View>
      </View>
      <Text testID="draft-status" style={{color:ivory,fontSize:statusSize,lineHeight:statusSize+4,textAlign:"center",
        maxWidth:w-2*margin,textShadow:shadow}}>{status}</Text>
      {fault!=="" && <Text style={{color:"#ffc7a1",maxWidth:w-20,fontSize:13}}>{fault}</Text>}
      {c?.bidding && <Text testID="draft-owned" style={{color:gold,fontSize:narrow?12:14,textShadow:shadow}}>
        {(nominee?"主将 "+nominee+"  ·  ":"")+"我方候选 · "+c.recruits.map(h=>h.name).join("、")}</Text>}
      <View class="items-center justify-center" style={{width:w,height:ph}}>
        <View testID="draft-portrait" role="button" accessibilityLabel={"确认选择"+hero().name}
          onPress={()=>void choose(index())} onLongPress={()=>preview(index())}
          onMouseEnter={()=>preview(index())} onMouseLeave={()=>detail.set(false)}
          class="overflow-hidden" style={{width:pw,height:ph,backgroundColor:dim,borderRadius:6,borderWidth:2,
            borderColor:"#f1cf86",boxShadow:"0 8px 28px #160907e8",opacity:enter.mul(.3).add(.7),
            transform:[{translateY:enter.mul(-6).add(6)},{scale:flash.interpolate({inputRange:[0,.28,1],outputRange:[1,.973,1.033]})}]}}>
          <Image src={portraits[hero().name]} class="absolute inset-0 w-full h-full object-cover" style={{objectPosition:"center 16%"}}/>
          <View class="absolute inset-0 justify-end items-center" style={{paddingBottom:Math.min(15,ph*.046),
            backgroundImage:"linear-gradient(180deg,#0a060300 52%,#190f0b29 66%,#0d0806fa)"}}>
            <Text testID="draft-name" style={{color:"#ffebbb",fontFamily:brush,textShadow:shadow,fontSize:Math.min(44,ph*.134)}}>{hero().name}</Text>
            {health()>6?<Text style={{fontSize:13,color:ivory}}>体力 {health()}</Text>:hp(health(),health(),true,false,Math.min(20,ph*.067))}
          </View>
          <View class="absolute items-center justify-center" style={{left:9,top:0,width:Math.min(36,pw*.2),height:Math.min(48,ph*.182),
            backgroundColor:"#802114ef",borderWidth:1,borderColor:gold,borderBottomLeftRadius:5,borderBottomRightRadius:5}}>
            <Text style={{fontFamily:brush,color:ivory,fontSize:Math.min(25,ph*.104)}}>{hero().faction}</Text>
          </View>
          {corners(true)}
          {picking() && flourish(media,heroCue(hero()).accent,true)}
        </View>
        {detail() && !picking() && <View testID="skill-preview" class="absolute" style={{
          ...(aside?{left:(w+pw)/2+14}:{bottom:0,left:(w-descWidth)/2}),width:descWidth,
          backgroundColor:"#151419f5",padding:short?9:14,gap:short?6:10,borderRadius:6,
          borderColor:"#b58c55",borderWidth:1,pointerEvents:"none",boxShadow:"0 5px 16px #09070690"}}>
          {!aside && <View class="flex-row items-center" style={{gap:8}}>
            <Text style={{fontFamily:brush,color:ivory,fontSize:20}}>{hero().name}</Text>
            {health()>6?<Text style={{color:ivory,fontSize:13}}>体力 {health()}</Text>:hp(health(),health(),true)}
          </View>}
          {hero().skills.map(s=><View style={{gap:2}}>
            <Text style={{fontFamily:brush,fontSize:font+5,color:gold}}>{s}</Text>
            <Text style={{color:ivory,fontSize:font,lineHeight:font+5}}>{skills[s]}</Text>
          </View>)}
        </View>}
      </View>
      <View testID="draft-skills" role="button" accessibilityLabel="查看技能" class="justify-center"
        activeStyle={press} onPress={()=>detail.set(!detail())} style={{height:info,paddingHorizontal:15,
          backgroundColor:"#191315d9",borderColor:"#b08b56",borderWidth:1,borderRadius:4}}>
        <Text style={{color:gold,fontSize:compact?13:16}}>{hero().skills.join("  ·  ") + (detail()?"  ▴":"  ▾")}</Text>
      </View>
      <View testID="draft-row" class="flex-row justify-center items-center" style={{gap}}>
        {list.map((person,i)=>{
          const current=()=>i===index();
          return <View testID={"general-"+i} role="button" accessibilityLabel={"选择"+person.name}
            class="overflow-hidden" activeStyle={press} onMouseEnter={()=>preview(i)}
            onMouseLeave={()=>{if(focus()===i)detail.set(false)}} onLongPress={()=>preview(i)} onPress={()=>void choose(i)}
            style={{width:tw,height:th,borderRadius:4,borderWidth:current()?2:1,borderColor:current()?"#ffdb88":"#ad8657",
              backgroundColor:dim,boxShadow:current()?"0 0 14px #eebb579a":"0 3px 8px #070507af"}}>
            <Image src={smallPortraits[person.name]} class="absolute inset-0 w-full h-full object-cover"
              style={{objectPosition:"center 12%",opacity:current()?1:.79}}/>
            <View class="absolute inset-0 items-center justify-end" style={{paddingBottom:th*.04,
              backgroundImage:"linear-gradient(180deg,#00000000 38%,"+(current()?"#8e2812":"#0c0808")+")"}}>
              <Text style={{fontFamily:brush,color:ivory,fontSize:Math.min(23,tw*.264),textShadow:shadow}}>{person.name}</Text>
            </View>
            {corners(current())}
          </View>
        })}
      </View>
      <Text style={{color:ivory,textShadow:shadow,fontSize:compact?12:14,lineHeight:foot}}>
        {picking()?"已选 · "+hero().name:(platform.desktop?"悬停查看技能":"长按查看技能")+"   ·   "+(c?.bidding?"点击招募":actor.general?"点击确认人选":"点击武将出战")}
      </Text>
    </View>;
  };
}
