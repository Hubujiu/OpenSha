import { Scroll, Text, View } from "nsh";
import { isBlack, pip } from "../engine/cards.ts";
import type { Action } from "../engine/model.ts";
import { phaseName } from "../engine/model.ts";
import type { Perspective, VisiblePlayer } from "../engine/view.ts";
import { def } from "../engine/zones.ts";
import { describe, instruction, message, objective, skills, who } from "./labels.ts";
import { brush, button, face, gold, hp, ivory, line, panel, portrait, soft } from "./pieces.tsx";
import { flourish } from "./fx.tsx";
import { cardCue, heroCue, shownPlay } from "./feedback.ts";
import type { Media } from "./media.ts";
import { empty, selection } from "./selection.ts";
import type { Selection } from "./selection.ts";
import { crest,counter,mission,outcome } from "./contest.ts";
import { forms } from "../standard/contest.ts";
import type { TableView } from "../engine/table-view.ts";
import type { TurnClock } from "./turn-clock.ts";
import { tableLayout, type SeatBox } from "./table-layout.ts";
import { bindPortrait, connect, floatText, wine } from "./table-effects.tsx";
import { hand } from "./hand.tsx";
import { battlefield } from "./battlefield.tsx";

export type Panel = "log" | "pile" | "menu" | "variant" | "map" | "ally" | "skills" | {card:number} | number | null;
export interface Controls {
  media: Media;
  clock: TurnClock;
  practice: boolean;
  restart(): void;
  send(a: Action): void;
  select(s: Selection): void;
  open(panel: Panel): void;
  exit(): void;
  auto(): void;
  fast: boolean;
  notice: string;
}

function status(v: Perspective, p: VisiblePlayer) {
  const list = [];
  if(v.contest?.entering[p.seat]) return "待接阵";
  if (p.life === "dead") return "阵亡";
  if (p.life === "dying") return "濒死";
  if (p.linked) list.push("横置");
  if (p.faceDown) list.push("翻面");
  if (v.turn.seat === p.seat && v.turn.wine) list.push("酒");
  for (const d of p.delays) list.push(def(v,d).name[0]);
  if (p.equipment.weapon != null) list.push("武" + p.range);
  if (p.equipment.armor != null) list.push(v.scenario.cards[p.equipment.armor].name.slice(0,2));
  if (p.equipment.defensive != null) list.push("+马");
  if (p.equipment.offensive != null) list.push("−马");
  if (p.equipment.treasure != null) list.push("宝");
  return list.join(" ");
}

function variantLabel(v: Perspective, a: Action, selected: number | null) {
  if (a.type === "recast") return "重铸";
  if (a.type === "discard") return "弃置";
  if (a.type !== "play" && a.type !== "respond") return "";
  const more = a.materials?.filter(id => id !== selected).map(id => pip(v.scenario.cards[id]) + v.scenario.cards[id].name);
  return (more ? "搭配 " + more.join("、") + " " : "") + (a.as ? "当" + a.as : def(v,a).name);
}

export function board(v: TableView, width: number, height: number, s: Selection, sheet: Panel, ctl: Controls) {
  const {media,clock}=ctl;
  const opponents = v.players.slice(1).filter(p=>!ctl.practice || p.life!=="dead").reverse();
  const layout = tableLayout(width,height,opponents.length);
  const {self:local,pad,strip,tight:compact,phone,short,dock,band,middleWidth,controlsY,controlsH,ceiling,centerY}=layout;
  const boxes = new Map(opponents.map((p,i)=>[p.seat,layout.seats[i]]));
  boxes.set(0,local);
  const self = v.players[0], c=v.contest;
  const goal=c?mission(v):self.role+" · "+objective[self.role!];
  const q=v.prompt;
  const human=q?.actor===0 && !ctl.fast;
  const {variants,actions,confirm,available,toggle}=selection(v,s);
  const fallback=v.actions.find(a=>a.type==="end" || a.type==="pass");
  const abilities=v.actions.filter(a=>a.type==="activate");
  const name=(id:number)=>v.scenario.cards[id].name;
  const selected=s.card===null?null:v.scenario.cards[s.card];
  const use=actions[0];
  const targeted=use?.type==="play" && use.target!==null;
  const effective=use?.type==="play" || use?.type==="respond" ? def(v,use) : selected;
  const borrow=targeted && effective?.effect.kind==="borrow" && s.targets.length===1;
  const title=!selected ? instruction(v) : !human ? selected.name : !actions.length ? selected.name+" · 暂不可用"
    : borrow ? "再选择"+who(v,s.targets[0])+"出杀的目标"
    : variantLabel(v,use,s.card)+(targeted ? "  ·  "+(s.targets.length?s.targets.map(t=>who(v,t)).join("、"):"请选择目标"):"");
  const play=media.cue();
  const playing=v.events.filter(e=>e.turn===v.turn.number && e.type!=="phase" && e.type!=="selected");
  const lastChange=playing.filter(e=>!["turn","draw"].includes(e.type)).at(-1);
  const phase=q?.kind==="play" || q?.kind==="discard" ? phaseName[v.turn.phase] : q?.kind==="pick" ? "选择" : "响应";

  function timer(p:VisiblePlayer, w:number) {
    const active=q?.actor===p.seat;
    if(!active && (p.seat!==v.turn.seat || v.result!==null))return null;
    return <View testID={"phase-"+p.seat} class="items-center justify-center" style={{height:strip,width:w,
      borderBottomLeftRadius:5,borderBottomRightRadius:5,backgroundColor:"#100d0ce6"}}>
      {active && <View class="absolute" style={{top:0,height:3,left:0,right:0,backgroundColor:"#726247"}}>
        <View testID="time-left" style={{height:3,width:Math.max(0,Math.round(w*clock.fraction())),
          backgroundColor:human && clock.seconds()<=5?"#ff7052":"#8bedac"}}/>
      </View>}
      <Text style={{fontSize:Math.min(strip*.69,Math.max(10,w*.165)),color:active?"#c1ffc1":gold,marginTop:2,numberOfLines:1}}>
        {active ? phase+(human ? " "+clock.seconds()+"秒":ctl.fast?" · 托管":"中") : phaseName[v.turn.phase]+"阶段"}
      </Text>
    </View>;
  }

  function ally(p:VisiblePlayer,b:SeatBox) {
    const team=v.ally;
    if(!team || team.seat!==p.seat || !team.cards.length)return null;
    const right=b.x<width*.5;
    const w=Math.min(phone?36:56,Math.floor(b.w*.58));
    const names=team.cards.map(name);
    const n=Math.min(3,Math.max(1,Math.floor(b.h/25)-1));
    return <View testID="ally-hand" class="absolute items-center justify-center" role="button"
      accessibilityLabel={"查看队友的"+names.length+"张手牌"} onPress={()=>ctl.open("ally")}
      activeStyle={{opacity:.7}} style={{top:b.y+b.h*.155,left:b.x+(right?b.w+3:-w-3),width:w,
        backgroundColor:"#110f11df",borderColor:"#b7965d",borderWidth:1,borderRadius:4,paddingVertical:4,gap:3}}>
      {names.slice(0,n).map((label,i)=><Text style={{fontSize:w<43?10:12,color:ivory,numberOfLines:1}}>
        {label.length>3 && w<51?label.slice(0,2)+"…":label}
      </Text>)}
      <Text style={{color:gold,fontSize:w<43?10:12}}>{names.length+"张 ›"}</Text>
    </View>;
  }

  function player(p:VisiblePlayer) {
    const b=boxes.get(p.seat)!;
    const {w,h}=b,slim=w<88;
    const active=q?.actor===p.seat, chosen=s.targets.includes(p.seat);
    const can=human && available(p.seat);
    const sigil=crest(v,p),label=p.general?.name??(p.seat+1)+"号暗将";
    const extra=counter(v,p);
    const drinking=v.turn.seat===p.seat && v.turn.wine;
    const color=chosen?"#ffe073":active?"#97efae":can?"#6bdada":"#c79d61";
    const aura=chosen?"#ffb332bd":active?"#4ce492ac":can?"#4fd8d494":"#060000bb";
    const bottom=Math.max(15,Math.min(28,Math.round(w*.19)));
    const hit=play?.hit===p.seat, entry=play?.seat===p.seat;
    const delta=play?.changes?.filter(d=>d.seat===p.seat).reduce((n,d)=>n+d.amount,0)??0;
    const info=()=>ctl.open(p.seat);
    const mark=chosen?"选中"+(s.targets.length>1?s.targets.indexOf(p.seat)+1:"")
      : p.life==="dead" || p.life==="dying" ? status(v,p)
      : [drinking?"酒":"",p.faceDown?"翻":"",...p.delays.map(d=>def(v,d).name[0])].join("");
    const gem=Math.max(6,Math.min(22,Math.round(w*.133),(h-bottom-3-Math.min(w*.211,h*.155,48)*(label.length===3?3.75:2.94))/p.maxHp));
    const equips=Object.values(p.equipment);
    return <View class="absolute" style={{left:b.x,top:b.y,width:w}}>
      <View testID={"seat-"+p.seat} role="button" accessibilityLabel={label}
        accessibilityState={{selected:chosen}} onLongPress={info}
        onPress={()=>{if(can)ctl.select(toggle(p.seat));else info()}}
        activeStyle={{transform:[{scale:.968}]}}
        style={{width:w,height:h,borderRadius:6,opacity:p.life==="dead"?.5:1,
          boxShadow:"0 3px "+(active||chosen?17:can?11:7)+"px "+aura,
          transform:hit ? [{translateX:media.pulse.interpolate({inputRange:[0,.05,.12,.19,.25,1],outputRange:[0,-5,4,-2,0,0]})}]:[]}}>
        {p.general ? portrait(p.general,w,h,true) :
          <View class="items-center justify-center" style={{width:w,height:h,borderRadius:5,
            backgroundImage:"linear-gradient(145deg,#534738,#191f22)"}}>
            <Text style={{fontFamily:brush,fontSize:Math.max(18,w*.34),color:"#d0bd96"}}>隐</Text>
          </View>}
        <View class="absolute inset-0" style={{borderRadius:5,
          backgroundImage:"linear-gradient(180deg,#10040500 55%,#0e070815 69%,#160a08eb 100%)"}}/>
        {drinking && wine(p.seat,media)}
        {p.linked && bindPortrait(p.seat,w,h,media)}
        {(entry||hit)&&play&&flourish(media,hit?"fire":play.accent)}
        <View class="absolute" style={{right:3,top:3,borderRadius:4,paddingHorizontal:slim?2:4,paddingVertical:1,
          borderColor:"#efd19d",borderWidth:1,
          backgroundColor:p.role==="主公"?"#a52b1af5":c && p.team>=0 ?
            ["#9a381ff0","#254868f0","#49643cef","#5a416aef","#524524ee","#59322dee"][p.team] :
            p.role?"#4e2618ef":"#191212d9"}}>
          <Text style={{color:ivory,fontSize:slim?10:w<121?12:14,fontWeight:600}}>{sigil}</Text>
        </View>
        {extra!=="" && <View class="absolute" style={{right:3,top:slim?21:28,paddingHorizontal:3,
          borderRadius:3,backgroundColor:"#170f0ce6"}}>
          <Text style={{color:"#ffe1a0",fontSize:slim?10:13}}>{extra}</Text>
        </View>}
        <View class="absolute" style={{bottom:bottom+1,left:3,padding:1,borderRadius:8,backgroundColor:"#130d0b86"}}>
          {p.maxHp>6 ? <Text style={{color:ivory,fontSize:slim?11:14}}>{p.hp+"/"+p.maxHp}</Text>:hp(p.hp,p.maxHp,true,true,gem)}
        </View>
        {!!equips.length && <View class="absolute" style={{right:3,bottom:bottom+1,paddingHorizontal:3,borderRadius:3,backgroundColor:"#170f0cd9"}}>
          <Text style={{color:gold,fontSize:slim?10:12}}>{"装 "+equips.length}</Text>
        </View>}
        <View class="absolute flex-row items-center" style={{bottom:2,left:3,right:3,height:bottom,gap:2}}>
          <View class="items-center justify-center" style={{height:bottom-1,minWidth:bottom+4,paddingHorizontal:3,
            backgroundImage:"linear-gradient(120deg,#d6a565,#fff1c1 55%,#c2965b)",borderRadius:3,
            borderColor:"#60370f",borderWidth:1}}>
            <Text style={{fontWeight:800,color:"#291a0f",fontSize:Math.max(11,bottom*.76)}}>{p.handSize}</Text>
          </View>
          <Text style={{flex:1,color:chosen?"#ffe078":drinking?"#ffdb9a":ivory,numberOfLines:1,
            textAlign:"right",fontSize:slim?10:14,fontWeight:600,textShadow:"0 1px 2px #150704"}}>
            {mark || (can?"可选":p.seat===0?"你":"")}
          </Text>
        </View>
        <View class="absolute inset-0" style={{borderWidth:active||chosen||can?2:1,borderRadius:6,borderColor:color}}/>
        {!!delta && floatText(media,(delta>0?"+":"")+delta,w*.46,delta>0?"#a6ffbc":"#ff9878")}
        {entry && play?.call?.endsWith("杀") && floatText(media,"杀",w*.53,"#ffdeb1")}
      </View>
      {timer(p,w)}
    </View>;
  }
  const railW=phone?0:short?86:compact?103:Math.min(171,Math.round(width*.119));
  function skillsRack() {
    const own=self.general?.skills??[];
    const small=phone || short;
    const skillSize=small?13:compact?15:18;
    const rows=abilities.length+1;
    const rowH=Math.min(small?30:40,Math.floor((dock-10)/rows)-4);
    const room=phone ? width-pad*2 : railW;
    const activate=(a:typeof abilities[number])=>{
      if(!human)return;
      media.listen("latch",1.2,.32);
      ctl.send(a);
    };
    return <Scroll horizontal={phone} scrollbar={false} class="absolute" style={{width:room,height:phone?band:dock-4,
      left:phone?pad:local.x-railW-5,top:height-dock}}>
      <View class="items-center justify-center" style={{flexDirection:phone?"row":"column",minHeight:phone?band:dock-5,
        minWidth:room,gap:small?4:7}}>
        <View testID="my-skills" role="button" accessibilityLabel="查看我的技能" onPress={()=>ctl.open("skills")}
          activeStyle={{opacity:.65}} class="items-center justify-center"
          style={{minHeight:rowH,paddingHorizontal:phone?9:2,width:phone?undefined:room,
            backgroundImage:"linear-gradient(90deg,#140e0b00,#281914c9 20%,#281914c9 80%,#140e0b00)"}}>
          <Text style={{fontFamily:brush,fontSize:skillSize+1,textAlign:"center",color:"#ffe39b",textShadow:"0 2px 3px #140c07",
            numberOfLines:phone?1:2}}>{(own.length ? own.slice(0,small?2:4).join("  ") : "技能")+" ›"}</Text>
        </View>
        {abilities.map(a=>
          <View role="button" testID={"skill-"+a.name} accessibilityLabel={v.abilityTitles[a.name]??a.name}
            onPress={()=>activate(a)} onLongPress={()=>ctl.open("skills")} activeStyle={{transform:[{scale:.96}]}}
            class="items-center justify-center" style={{width:phone?undefined:room-6,paddingHorizontal:phone?10:2,
              borderColor:gold,borderWidth:1,borderRadius:4,minHeight:Math.max(27,rowH),
              backgroundImage:"linear-gradient(180deg,#7d4023,#421e13)"}}>
            <Text style={{fontSize:skillSize,color:ivory,numberOfLines:1}}>{v.abilityTitles[a.name]??a.name}</Text>
          </View>)}
      </View>
    </Scroll>;
  }

  function controls() {
    const reveal=human && q?.kind!=="pick";
    const narrow=phone || width<660;
    const row=short ? !narrow : !phone && width>=780;
    const action=confirm?.type==="recast" ? "重铸" : q?.kind==="discard" ? "弃置" : q?.kind==="play" ? "出牌" : "响应";
    const note=ctl.notice || (ctl.fast ? "托管中" : self.life==="dead" ? "观战中" : title);
    return <View class="absolute items-center justify-center"
      style={{top:controlsY,height:controlsH,width,left:0,flexDirection:row?"row":"column",gap:row?14:5}}>
      {(!short || row || !reveal) &&
        <Text testID="instruction" style={{fontSize:compact?14:18,color:ivory,textShadow:"0 2px 3px #1b0c06",
          textAlign:"center",numberOfLines:2,maxWidth:row && reveal?Math.min(width*.39,middleWidth*.54):middleWidth}}>
          {note}
        </Text>}
      {short && !row && reveal && <Text testID="instruction" style={{fontSize:11,color:ivory,numberOfLines:1}}>{note}</Text>}
      {reveal && <View class="flex-row items-center justify-center" style={{gap:compact?5:10}}>
        {variants.length>1 && button("variant","用法",()=>ctl.open("variant"),false,true,compact)}
        {selected && button("cancel-play","取消",()=>ctl.select(empty),false,true,compact)}
        {button("confirm",action,()=>{if(confirm)ctl.send(confirm)},true,!!confirm,compact)}
        {fallback && button("pass",fallback.type==="end"?"结束出牌":"放弃",()=>ctl.send(fallback),false,true,compact)}
      </View>}
    </View>;
  }

  function tableCenter() {
    const displays=playing.flatMap(e=>{
      const item=shownPlay(v,e);
      return item ? [{...item,event:e}] : [];
    }).slice(-2);
    const gap=compact?4:8;
    const slot=controlsY-ceiling;
    const h=Math.floor(Math.min(slot-(short?6:22),height*.213,middleWidth*.56));
    const w=Math.round(h*.7);
    const top=centerY-Math.floor((h+(short?0:18))/2);
    if(h<35)return null;
    if(selected) {
      const info=effective??selected;
      const room=middleWidth-w-2*gap;
      const showHelp=room>160 && slot>85;
      return <View class="absolute flex-row items-center justify-center"
        style={{left:(width-middleWidth)/2,top:ceiling,height:slot,width:middleWidth,gap:gap*2}}>
        <View role="button" testID="preview-card" accessibilityLabel="查看卡牌详情" onPress={()=>ctl.open({card:s.card!})}>
          {face(selected,w,h,false,true)}
        </View>
        {showHelp && <View style={{maxWidth:Math.min(room,compact?235:300),gap:6}}>
          <Text style={{fontFamily:brush,color:"#ffe19f",fontSize:compact?19:26}}>{info.name}</Text>
          <Text style={{color:ivory,fontSize:compact?12:15,numberOfLines:short?2:4}}>{describe(info)}</Text>
        </View>}
      </View>;
    }
    if(!displays.length) return <View class="absolute items-center justify-center" style={{top:ceiling,width,height:slot}}>
      <Text style={{fontFamily:brush,fontSize:compact?20:28,color:"#f8d399b5",numberOfLines:1,maxWidth:middleWidth}}>
        {lastChange ? message(v,lastChange) : (v.turn.seat===0?"你的回合":who(v,v.turn.seat)+"的回合")}
      </Text>
    </View>;
    return <>
      {displays.map(({actor,printed,event},i)=>{
        const last=i===displays.length-1;
        const live=last && play?.seq===event.seq;
        const box=boxes.get(actor);
        const x=(width-w)/2+(i-(displays.length-1)/2)*(w+gap);
        const dx=box ? box.x+box.w/2-x-w/2 : 0;
        const dy=box ? box.y+box.h/2-top-h/2 : 0;
        const p=media.pulse;
        return <View testID={last?"last-card":"previous-card"} class="absolute" style={{top,left:x,
          opacity:live?p.interpolate({inputRange:[0,.1,.28,1],outputRange:[0,.85,1,1]}):last?1:.8,
          transform:live?[
            {translateX:p.interpolate({inputRange:[0,.07,.34,1],outputRange:[dx,dx*.83,0,0]})},
            {translateY:p.interpolate({inputRange:[0,.19,.34,1],outputRange:[dy,dy*.35-h*.17,0,0]})},
            {scale:p.interpolate({inputRange:[0,.21,.32,.39,1],outputRange:[.47,1.09,.97,1,1]})}]:[]}}>
          {face(printed,w,h,false,true)}
          {live && flourish(media,cardCue(printed).accent)}
          <View class="absolute items-center" style={{bottom:3,left:2,right:2,backgroundColor:"#261911d6",borderRadius:3}}>
            <Text style={{color:"#ffe5ae",fontSize:compact?11:14,numberOfLines:1}}>{who(v,actor)}</Text>
          </View>
        </View>;
      })}
      {!short && lastChange && <View class="absolute items-center" style={{top:top+h+4,width}}>
        <Text style={{color:ivory,fontSize:compact?12:15,numberOfLines:1,maxWidth:middleWidth}}>{message(v,lastChange)}</Text>
      </View>}
    </>;
  }

  function overlay() {
    const pick = q?.kind === "pick" && human;
    if (sheet === null && !pick && v.result === null) return null;
    const close = () => ctl.open(null);
    const inspect = typeof sheet === "number" ? v.players[sheet] : null;
    const detail = sheet && typeof sheet==="object" ? v.scenario.cards[sheet.card] : null;
    const heading = detail ? pip(detail)+" · "+detail.name : sheet==="skills" ? "我的技能"
      : sheet==="ally" && v.ally ? who(v,v.ally.seat)+" · 手牌 "+v.ally.cards.length : sheet === "menu" ? (ctl.practice?"双人残局":c?forms[c.key][0]:"本地身份局") : sheet === "log" ? "对局记录" : sheet === "pile" ? "弃牌堆" : sheet === "variant" ? "选择用法"
      : sheet==="map" ? "战场阵图" : inspect ? (inspect.general?.name??"暗将") + " · " + (c?crest(v,inspect):inspect.role ?? "身份未知")
      : pick ? q.title : v.result==="draw"?"平局":(v.winners.includes(0) ? "胜利" : "败北") + "  ·  " + outcome(v);
    const log = sheet === "log";
    return <View class="absolute inset-0 items-center justify-center" style={{ backgroundColor: "#050808ba", zIndex: 1010 }}>
      <View style={{ ...panel, padding: compact ? 14 : 24, gap: 12, width: Math.min(width - 24, 520),
        maxHeight: height - 24, backgroundImage: "linear-gradient(180deg,#322920,#141817)" }}>
        <View class="flex-row items-center justify-between">
          <Text style={{ color: gold, fontFamily: brush, fontSize: compact ? 23 : 30, flexShrink: 1 }}>{heading}</Text>
          {log && button("pile","弃牌 " + v.discarded,() => ctl.open("pile"),false,true,true)}
          {sheet === "pile" && button("history","记录",() => ctl.open("log"),false,true,true)}
          {pick && sheet===null && button("prompt-menu","菜单",()=>ctl.open("menu"),false,true,true)}
          {sheet !== null && button("close","关闭",close,false,true,true)}
        </View>
        {pick && sheet===null && <Text testID="pick-clock" style={{color:gold,fontSize:14}}>选择剩余 {clock.seconds()} 秒</Text>}
        <Scroll testID="dialog-scroll" style={{ flexShrink: 1, maxHeight: height - 126 }}>
          <View style={{ gap: 9, padding: 3 }}>
            {log ? [...v.events].reverse().filter(e => e.turn > 0).map(e =>
              <Text style={{ color: e.type === "turn" ? gold : ivory, fontSize: 15 }}>{"第" + e.turn + "回合  ·  " + message(v,e)}</Text>)
            : detail ? <View class="items-center" style={{gap:12}}>
              {face(detail,short?90:140,short?129:200,false,true)}
              <Text style={{fontSize:16,lineHeight:24,color:ivory}}>{describe(detail)}</Text>
            </View>
            : sheet==="ally" && v.ally ? <View testID="ally-cards" class="flex-row justify-center" style={{flexWrap:"wrap",gap:8}}>
              {v.ally.cards.map(id=><View testID={"ally-card-"+id}>
                {face(v.scenario.cards[id],phone?76:98,phone?109:140,false,true)}
              </View>)}
            </View>
            : sheet==="skills" ? <>
              {self.general?.skills.map(k=><View style={{gap:5,paddingBottom:8}}>
                <Text style={{fontSize:21,fontFamily:brush,color:gold}}>{k}</Text>
                <Text style={{fontSize:16,lineHeight:23,color:ivory}}>{skills[k]??v.abilityTitles[k]??k}</Text>
              </View>)}
              {abilities.map(a=>button("activate-"+a.name,"发动 "+(v.abilityTitles[a.name]??a.name),()=>ctl.send(a),false,human))}
              <Text style={{color:soft,fontSize:14}}>{"手牌上限 "+self.limit+"   攻击范围 "+self.range+"   本阶段已用杀 "+v.turn.attacks}</Text>
              {button("inspect-self","武将与装备",()=>ctl.open(0),false,true,true)}
            </>
            : sheet==="map" ? battlefield(v,Math.min(width-72,462),height-138)
            : sheet === "pile" ? <>
              {!v.discarded && <Text style={{color:soft}}>还没有弃牌</Text>}
              {[...v.discardPile].reverse().map((id,i) => {
                const c = v.scenario.cards[id];
                return <View testID={"discard-" + id} class="flex-row items-center" style={{ gap:14 }}>
                  <Text style={{ color:soft, width:34, fontSize:13 }}>{v.discarded-i}</Text>
                  <Text style={{ color:isBlack(c) ? ivory : "#ff917e", width:46, fontSize:16 }}>{pip(c)}</Text>
                  <Text style={{ color:ivory, fontSize:17 }}>{c.name}</Text>
                  <Text style={{ color:soft, fontSize:13 }}>{c.family}</Text>
                </View>;
              })}
            </> : sheet === "menu" ? <>
              <Text style={{ color: ivory, fontSize: 16,lineHeight:23 }}>{goal}</Text>
              <Text style={{color:soft,fontSize:14}}>每次出牌 30 秒，响应、弃牌和选择 15 秒。超时结束出牌或放弃响应，必选项由系统代选。查看详情时暂停。</Text>
              {!!c?.bench.length && <Text style={{color:gold,fontSize:15}}>{"我的后备 · "+c.bench.map(h=>h.name).join("、")}</Text>}
              {c?.key==="surge" && <Text style={{color:gold,fontSize:15}}>{"累计伤害 "+c.damage+"   已完成 "+c.stage+"/2"}</Text>}
              <Text style={{ color: soft, fontSize: 14 }}>{"牌堆 " + v.remaining + "  ·  弃牌 " + v.discarded + "  ·  第 " + v.turn.round + " 轮"}</Text>
              <View class="flex-row items-center" style={{gap:9}}>
                <View class="flex-1">{button("mute",ctl.media.sound()?"声音开":"静音",ctl.media.toggleSound,false,true,true)}</View>
                <View class="flex-1">{button("motion",ctl.media.motion()?"动效开":"动效关",ctl.media.toggleMotion,false,true,true)}</View>
              </View>
              <View class="flex-row items-center" style={{gap:9}}>
                <View class="flex-1">{button("music",ctl.media.music()?"配乐开":"配乐关",ctl.media.toggleMusic,false,ctl.media.sound(),true)}</View>
                <View class="flex-1">{button("voice",ctl.media.voice()?"报牌开":"报牌关",ctl.media.toggleVoice,false,ctl.media.sound(),true)}</View>
              </View>
              {button("log-menu","对局记录",() => ctl.open("log"))}
              {button("toggle-auto",ctl.fast ? "接管对局" : "开启托管",ctl.auto)}
              {ctl.practice&&<Text style={{color:soft,fontSize:14}}>此局用于试玩，退出后保留原来的对局存档。</Text>}
              {ctl.practice&&button("restart","重开残局",ctl.restart)}
              {button("exit",ctl.practice?"退出残局":ctl.notice?"返回人数选择":"保存并返回",ctl.exit,true)}
              {ctl.notice !== "" && <Text style={{ color: "#ff9271" }}>{ctl.notice}</Text>}
            </> : inspect ? <>
              {inspect.general && <View class="items-center">
                <View role="button" accessibilityLabel="武将动效" testID="replay-hero"
                  onPress={()=>ctl.media.show({...heroCue(inspect.general!),seat:inspect.seat},1150)}
                  style={{borderWidth:1,borderColor:gold,borderRadius:6,overflow:"hidden"}}>
                  {portrait(inspect.general!,compact?112:164,compact?168:246,true)}
                  {flourish(ctl.media,heroCue(inspect.general!).accent,true)}
                </View>
              </View>}
              {status(v,inspect)!=="" && <Text style={{color:gold,fontSize:15}}>{status(v,inspect)}</Text>}
              {inspect.partner && <Text style={{color:gold,fontSize:15}}>{"副将 · "+inspect.partner.name}</Text>}
              {c && <Text style={{color:gold,fontSize:14}}>{[counter(v,inspect),c.intel[inspect.seat]].filter(Boolean).join("  ·  ")}</Text>}
              <Text style={{ color: ivory, fontSize: 15 }}>{"体力 " + inspect.hp + "/" + inspect.maxHp + "   手牌 " + inspect.handSize + "   距离 " + inspect.distance + "   范围 " + inspect.range}</Text>
              {inspect.general?.skills.map(k => <Text style={{ color: soft, fontSize: 15 }}>{k + " · " + (skills[k]??"")}</Text>)}
              {Object.values(inspect.equipment).map(id => <View class="flex-row items-center" style={{gap:10}}>
                {face(v.scenario.cards[id],49,70,false,true)}
                <Text style={{ color: gold, fontSize: 15,flex:1 }}>{name(id) + " · " + describe(v.scenario.cards[id])}</Text>
              </View>)}
              {inspect.delays.map(d => <Text style={{ color: "#f09d6c" }}>{"判定区 · " + def(v,d).name}</Text>)}
            </> : sheet === "variant" ? variants.map((group,i) =>
              button("variant-"+i,variantLabel(v,group[0],s.card),() => { ctl.select({ ...s, variant: i, targets: [] }); close(); },s.variant === i))
            : pick && q.options.some(o=>o.cell!==undefined) ? battlefield(v,Math.min(width-72,462),height-138,ctl.send)
            : pick ? q.options.map((o,i) => {
              const rank = o.card == null ? "" : pip(v.scenario.cards[o.card]);
              const label = !rank || o.label.startsWith(rank) ? o.label : rank + "  " + o.label;
              if(o.card!=null) return <View role="button" testID={"choice-"+i} accessibilityLabel={label}
                onPress={()=>ctl.send(v.actions[i])} class="flex-row items-center active:opacity-80"
                style={{gap:10,padding:5,borderRadius:5,borderWidth:1,borderColor:line,backgroundColor:"#35251d"}}>
                {face(v.scenario.cards[o.card],42,60,false,true)}
                <Text style={{flex:1,color:ivory,fontSize:15}}>{label}</Text>
              </View>;
              return button("choice-"+i,label,() => ctl.send(v.actions[i]),i===0,true,compact);
            })
            : <>
              {v.players.map(p => <Text style={{ fontSize: 16, color: v.winners.includes(p.seat) ? gold : soft }}>
                {(p.general?.name??"暗将") + (p.seat===0 ? "（你）" : "") + "   ·   " + crest(v,p) + "   ·   " + (p.life === "dead" ? "阵亡" : "存活")}
              </Text>)}
              {button("review","查看记录",() => ctl.open("log"))}
              {ctl.practice&&button("retry","再战一次",ctl.restart)}
              {button("finish","返回人数选择",ctl.exit,true)}
            </>}
          </View>
        </Scroll>
      </View>
    </View>;
  }

  function tools() {
    const tiny=width<520;
    return <View class="absolute flex-row justify-between items-center" style={{top:short?4:7,left:pad,right:pad}}>
      <View style={{gap:2}}>
        <Text style={{fontFamily:brush,fontSize:compact?17:23,color:"#ffe2a6",textShadow:"0 2px 3px #100803"}}>
          {"第"+v.turn.round+"轮" + (tiny ? "" : " · "+(ctl.practice?"残局":c?forms[c.key][0]:v.players.length+"人身份"))}
        </Text>
        <Text style={{color:"#e8c997",fontSize:compact?11:14}}>
          {"牌堆 "+v.remaining+(tiny?"":"    弃 "+v.discarded)}
        </Text>
      </View>
      <View class="flex-row items-center" style={{gap:compact?4:9}}>
        {!!c?.cells.length && button("map","阵图",()=>ctl.open("map"),false,true,true)}
        {button("log","记录",()=>ctl.open("log"),false,true,true)}
        {(!tiny||ctl.fast)&&button("auto",ctl.fast?"接管":"托管",ctl.auto,ctl.fast,true,true)}
        {button("menu","菜单",()=>ctl.open("menu"),false,true,true)}
      </View>
    </View>;
  }

  const joined=play?.links?.flatMap(i=>boxes.has(i)?[boxes.get(i)!]:[])??[];
  return <View testID="board" class="flex-1" style={{backgroundColor:"#17111224"}}>
    <View class="absolute inset-0" style={{pointerEvents:"none",
      backgroundImage:"linear-gradient(180deg,#140b0a8f,#240e0700 19%,#e6a54c0d 52%,#14111536 72%,#0b0b0ef5)"}}/>
    <View class="absolute" style={{bottom:0,left:0,width,height:dock,
      backgroundImage:"linear-gradient(180deg,#0a0d0f00,#1111156e 42%,#0c1014d9)"}}/>
    {tools()}
    {opponents.map(player)}
    <View class="absolute" style={{left:pad,top:height-dock+band}}>
      {hand(v,s,ctl,local.x-railW-pad-9,dock-band)}
    </View>
    {skillsRack()}
    {player(self)}
    {tableCenter()}
    {controls()}
    {v.ally && ally(v.players[v.ally.seat],boxes.get(v.ally.seat)!)}
    {joined.length>=2 && connect(joined[0],joined[1],media)}
    {overlay()}
  </View>;
}
