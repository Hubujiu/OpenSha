import { displaySkills } from "./skill-order.ts";
import { Scroll, Text, View } from "nsh";
import { isBlack, pip } from "../engine/cards.ts";
import { publicSkills } from "../engine/abilities/loadout.ts";
import type { Action } from "../engine/model.ts";
import { phases, phaseName } from "../engine/model.ts";
import type { Perspective, VisiblePlayer } from "../engine/view.ts";
import { def } from "../engine/zones.ts";
import { describe, instruction, message, objective, responseLabel, skills, skillCaption, skillTitle, who } from "./labels.ts";
import { brush, button, face, gold, hp, ivory, line, panel, portrait, soft } from "./pieces.tsx";
import { flourish } from "./fx.tsx";
import { cardCue, heroCue, shownFace, shownPlay } from "./feedback.ts";
import type { Media } from "./media.ts";
import { empty, selection } from "./selection.ts";
import type { Selection } from "./selection.ts";
import { crest,counter,mission,outcome } from "./contest.ts";
import { forms } from "../standard/contest.ts";
import { battlefield } from "./battlefield.tsx";
import { liveHero } from "./live-paper.tsx";
import { toSeat } from "./paper/project.ts";

export type Panel = "log" | "pile" | "menu" | "variant" | "map" | number | null;
interface Controls {
  media: Media;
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

export function board(v: Perspective, width: number, height: number, s: Selection, sheet: Panel, ctl: Controls) {
  const narrow = width < 710;
  const short = height < 535;
  const compact = narrow || short;
  const self = v.players[0];
  const c=v.contest;
  const goal=c?mission(v):self.role+" · "+objective[self.role!];
  const q = v.prompt;
  const human = q?.actor === 0 && !ctl.fast;
  const { variants, actions, confirm, available, toggle, skills:filters, source, usable, selectCard } = selection(v, s);
  function usage(a: Action) {
    const steps=source(a)?.steps;
    const label=variantLabel(v,a,s.card);
    return steps ? steps.map(step=>skillTitle(step.key)).join(" → ")+" · "+label : label;
  }
  const me = q?.kind === "play" || q?.kind === "discard";
  const fallback = v.actions.find(a => a.type === "end" || a.type === "pass");
  const abilities = v.actions.filter(a => a.type === "activate");
  const name = (id: number) => v.scenario.cards[id].name;
  const selected = s.card == null ? null : v.scenario.cards[s.card];
  const small = width < 480;
  const compactBar = width < 990;
  const bar = compactBar ? short ? 39 : 72 : 55;
  const dock = Math.floor(Math.min(316,height * (small?.31:short?.316:.304)));
  const cardH = Math.min(286,dock-(short?14:23));
  const cardW = Math.round(cardH*.7);
  const rivals=v.players.slice(1);
  const count = Math.max(1,rivals.length);
  const headsUp=v.players.length===2 && width>=640;
  const cols = narrow && count>4 && !short ? Math.ceil(count/2) : count;
  const rows = Math.ceil(count/cols);
  const gap = narrow ? 5 : short ? 10 : Math.min(26,Math.round(width*.016));
  const arc = width>=760 && count>=3;
  const reserve = short?48:narrow?114:80;
  const field = height - bar - dock - reserve;
  const maxWide = (width-(cols+1)*gap)/cols;
  const artH = headsUp ? Math.floor(Math.min(396,field*.89,width*.283)) : Math.max(53,Math.floor(Math.min(310,maxWide*1.384,height*(short?.316:.302),
    (field-(short?46:small?76:98))/rows-gap/2)));
  const artW = Math.floor(artH*.728);
  const sideDrop = arc ? Math.min(Math.floor(artH*.54),Math.max(0,field-artH-6)) : 0;
  const playerWidth = Math.floor(Math.min(width*(small?.246:.21),(dock-10)*.742,220));
  const playerH = Math.floor(Math.min(dock-10,playerWidth*1.465));
  const qLabel = instruction(v);
  const logs = v.events.filter(e => e.type !== "phase" && e.type !== "selected" && e.turn === v.turn.number);
  const recent = logs.filter(e => !["turn","draw"].includes(e.type)).slice(-1)[0] ?? logs.at(-1);
  const useAction = actions[0];
  const form = useAction && source(useAction);
  const intent = s.skill && v.conversions?.flatMap(c=>c.steps).find(step=>step.kind==="skill" && step.key===s.skill);
  const requiresTarget = useAction?.type === "play" && useAction.target !== null;
  const effective = useAction?.type === "play" || useAction?.type === "respond" ? def(v,useAction) : selected;
  const needsSecond = requiresTarget && effective?.effect.kind === "borrow" && s.targets.length === 1;
  const choice = !selected ? (intent ? skillTitle(intent.key)+(v.response?" · 选牌":" · 请选择一张牌当"+intent.as) : qLabel)
    : actions.length === 0 ? selected.name + " · 当前不可使用"
    : needsSecond ? "再选择" + who(v,s.targets[0]) + "出杀的目标"
    : (requiresTarget ? (s.targets.length ? s.targets.map(t => who(v,t)).join("、") : "请选择目标") + "  ·  " : "") + usage(useAction);
  const demand = useAction?.type==="play" && v.responseRequirements?.find(r=>r.face===effective?.name);
  const title = v.response && (selected || intent) ? choice+" · "+responseLabel(v)
    : demand ? choice+" · "+skillTitle(demand.key)+(short?"需 "+demand.total+" 张"+demand.card:"") : choice;
  const help = demand ? "对方每次需连续打出 "+demand.total+" 张"+demand.card+"。"
    : s.skill && !selected ? (me ? skills[s.skill] : qLabel) : effective ? describe(effective)
    : q?.kind === "play" && human ? "手牌上限 " + self.limit + "   ·   攻击范围 " + self.range + "   ·   本阶段已用杀 " + v.turn.attacks
    : human ? "手牌 " + self.handSize + "   ·   体力 " + self.hp + "/" + self.maxHp
    : ctl.fast ? "正在托管，点击接管恢复操作" : self.life === "dead" ? "你已阵亡，正在观战" : "点击武将可查看技能与装备";

  function player(p: VisiblePlayer, local = false) {
    const active = q?.actor === p.seat, chosen = s.targets.includes(p.seat);
    const can = human && available(p.seat);
    const size = local ? playerWidth : artW, tall = local ? playerH : artH;
    const slim = size < 86;
    const sigil = crest(v,p);
    const label = p.general?.name ?? (p.seat+1)+"号暗将";
    const extra=counter(v,p);
    const badge = status(v,p);
    const color = chosen ? "#ffdf6f" : active ? "#8bffb2" : can ? "#7deade" : "#c59458";
    const aura = chosen ? "#ffb332bc" : active ? "#43ec80bd" : can ? "#4fd8d494" : "#060000ba";
    const band = Math.round(Math.min(27,Math.max(15,size*.175)));
    const edge = active||chosen||can ? 2 : 1;
    const play = ctl.media.cue();
    const hit = play?.hit===p.seat;
    const entry = play?.seat===p.seat;
    const mid = !local && !!active && !slim && !badge;
    const act = q?.kind==="play" ? "出牌" : q?.kind==="discard" ? "弃牌" : q?.kind==="pick" ? "选择" : "响应";
    const outOfRange = human && !can && form?.outOfRange.includes(p.seat);
    const note = chosen ? "已选中" : outOfRange ? "距离不够" : badge || (mid ? act+"中" : "");
    const paper=toSeat(v.scenario,p,describe,()=>undefined);
    const headerH = Math.min(size*.211,tall*.155,48)*(label.length===3?3.75:2.94);
    const gem = Math.max(6,Math.min(22,Math.round(size*.133),(tall-band-4-headerH)/p.maxHp));
    return <View testID={"seat-" + p.seat} role="button"
      accessibilityLabel={label+"，"+(c?sigil:p.role??"身份未公开")+"，体力 "+p.hp+"/"+p.maxHp+"，手牌 "+p.handSize+(outOfRange?"，距离不够":"")}
      onPress={() => {
        if(can) ctl.select(toggle(p.seat));
        else { if(p.general)ctl.media.show({...heroCue(p.general),seat:p.seat},1150); ctl.open(p.seat); }
      }}
      class="active:opacity-80"
      style={{ width:size, height:tall, borderRadius:6, opacity:p.life==="dead"?.52:1,
        boxShadow: "0 3px "+(active||chosen?17:can?11:7)+"px "+aura,
        transform:hit ? [{ translateX:ctl.media.pulse.interpolate({inputRange:[0,.05,.12,.19,.25,1],outputRange:[0,-5,4,-2,0,0]}) }]:[] }}>
      {paper ? liveHero({id:"seat-"+p.seat,width:size,height:tall},paper,!c) :
        <View class="items-center justify-center" style={{width:size,height:tall,borderRadius:5,
          backgroundImage:"linear-gradient(145deg,#534738,#191f22)"}}>
          <Text style={{fontFamily:brush,fontSize:Math.max(18,size*.34),color:"#d0bd96"}}>隐</Text>
        </View>}
      <View class="absolute" style={{left:paper?size*.18:0,right:0,bottom:0,height:tall*.35,borderRadius:6,
        backgroundImage:"linear-gradient(180deg,#10040500,#0e070815 50%,#160a08d9 100%)",pointerEvents:"none"}}/>
      {(entry||hit)&&play&&flourish(ctl.media,hit?"fire":play.accent)}
      {(!paper||c)&&<View class="absolute" style={{ right:3,top:4,borderRadius:4,paddingHorizontal:slim?2:4,paddingVertical:1,
        borderColor:p.role?"#f4ce8c":"#b79966b0",borderWidth:1,
        backgroundColor:p.role==="主公"?"#a52b1aec":c && p.team>=0 ?
          ["#9a381fee","#284964f0","#49643cef","#5a416aef","#524524ee","#59322dee"][p.team] :
          p.role?"#4e2618ef":"#191212c7" }}>
        <Text style={{color:ivory,fontSize:slim?10:size<121?12:14,fontWeight:600}}>{sigil}</Text>
      </View>}
      {extra!=="" && <View class="absolute" style={{right:3,top:paper?Math.max(30,size*.26):slim?22:29,paddingHorizontal:3,
        borderRadius:3,backgroundColor:"#170f0ce6"}}>
        <Text style={{color:"#ffe1a0",fontSize:slim?10:13}}>{extra}</Text>
      </View>}
      {!paper&&<View class="absolute" style={{bottom:band+1,left:3,padding:1,borderRadius:8,backgroundColor:"#130d0b86"}}>
        {p.maxHp>6 ? <Text style={{color:ivory,fontSize:slim?11:14}}>{p.hp+"/"+p.maxHp}</Text>:hp(p.hp,p.maxHp,true,true,gem)}
      </View>}
      <View class="absolute flex-row items-center" style={{bottom:1,left:paper?Math.round(size*.18):2,right:2,height:band,gap:2}}>
        <View class="items-center justify-center" style={{height:band-2,minWidth:band+3,paddingHorizontal:3,
          backgroundImage:"linear-gradient(120deg,#d6a565,#fff1c1 55%,#c2965b)",borderRadius:3,
          borderColor:"#60370f",borderWidth:1}}>
          <Text style={{fontWeight:800,color:"#291a0f",fontSize:Math.max(11,band*.77)}}>{p.handSize}</Text>
        </View>
        <View class="flex-1 items-center justify-center" style={{borderRadius:2,
          backgroundColor:chosen?"#a35d13da":mid?"#165634e3":note?"#160e0cbd":"#00000000"}}>
          <Text style={{color:mid?"#baffb2":note?"#ffe9a6":ivory,numberOfLines:1,fontSize:slim?10:size<116?12:14,fontWeight:600}}>
            {note || (local?"你":can?"可选":"")}
          </Text>
        </View>
      </View>
      <View class="absolute inset-0" style={{borderWidth:edge,borderRadius:6,borderColor:color}}/>
    </View>;
  }

  function cardRow() {
    const extras = Object.values(self.equipment).filter(id => v.actions.some(a => "card" in a && a.card === id));
    const hand = [...v.hand,...v.storage,...extras];
    const availableWidth = width - playerWidth - (small?16:32);
    const stacked = width < 590 && !short && hand.length > 3;
    const spacing = compact ? 4 : 7;
    const target = stacked ? Math.min(cardW,Math.floor((dock - 21)*.35)) : cardW;
    const columns = stacked ? Math.max(3, Math.floor((availableWidth+spacing)/(target+spacing))) : Math.max(1,hand.length);
    const perCard = Math.floor((availableWidth - 6 + spacing) / columns - spacing);
    const cw = Math.max(stacked?47:Math.max(56,Math.round(target*.79)),Math.min(target,perCard));
    const ch = Math.round(cw/.7);
    const span = columns * (cw + spacing) - spacing;
    return <Scroll testID="hand" horizontal={!stacked} scrollbar={stacked?hand.length>columns*2:span>availableWidth}
      style={{ flex:1,height:dock }}>
      <View class="flex-row items-center" style={{ height: stacked ? undefined : dock, gap: spacing,
        width: stacked ? availableWidth : undefined, flexWrap: stacked ? "wrap" : "nowrap",
        paddingVertical: stacked ? 7 : 0, justifyContent: "center",
        paddingHorizontal: stacked ? 0 : Math.max(2,(availableWidth - span)/2) }}>
        {hand.map((id,i) => {
          const enabled = usable(id);
          const isSelected = s.card === id;
          const c = v.scenario.cards[id];
          return <View role="button" testID={"card-" + id} accessibilityLabel={pip(c) + c.name}
            disabled={!!s.skill && !enabled}
            accessibilityState={{ selected: isSelected, disabled: !!s.skill && !enabled }}
            class="active:opacity-80"
            style={{ zIndex:isSelected?1000:i,
              transform:isSelected?[{translateY:ctl.media.lift.mul(stacked?-4:short?-6:-10)}]:[] }}
            onPress={() => ctl.select(selectCard(id))}>
            {face(c,cw,ch,isSelected,enabled || !human)}
            {i >= v.hand.length && <Text class="absolute" style={{right:3,bottom:5,color:ivory,backgroundColor:"#871f0e",fontSize:12}}>
              {v.storage.includes(id) ? "宝" : "装"}
            </Text>}
          </View>;
        })}
        {!hand.length && <Text style={{ color: soft }}>暂无手牌</Text>}
      </View>
    </Scroll>;
  }

  function controls() {
    const list = [
      ...(variants.length > 1 ? [button("variant","用法",() => ctl.open("variant"),false,true,true)] : []),
      ...(s.skill ? [button("cancel-conversion","取消"+skillTitle(s.skill),() => ctl.select(empty),false,true,compact)] : [
        ...filters.map(key => button("skill-"+key,skillTitle(key),() => ctl.select({...empty,skill:key}),false,true,compact)),
        ...abilities.map(a => button("skill-" + a.name,v.abilityTitles[a.name] ?? skillTitle(a.name),() => ctl.send(a),false,true,compact)),
      ]),
      button("confirm",q?.kind === "discard" ? "弃置" : me ? "出牌" : "响应",
        () => { if (confirm) ctl.send(confirm); },true,!!confirm,compact),
      ...(fallback && !s.skill ? [button("pass", fallback.type === "end" ? "结束出牌" : "放弃",
        () => ctl.send(fallback),false,true,compact)] : []),
    ];
    const vertical = (narrow && !short) || (narrow && list.length >= 4) || (!compact && list.length >= 4 && width < 900);
    return <View class="items-center justify-center" style={{ flexDirection: vertical ? "column" : "row",
      gap: compact ? 5 : 20, paddingHorizontal: 6, paddingVertical: short ? 3 : compact?5:9,
      backgroundImage:"linear-gradient(90deg,#1b0e0644,#22120be3 20%,#22120be3 80%,#1b0e0644)",
      borderTopWidth:1,borderBottomWidth:1,borderColor:"#bc8c4e64" }}>
      <View style={{ width: vertical ? width-25 : width * .45, gap: 4 }}>
        <Text testID="instruction" style={{ fontSize: compact ? 14 : 19, color: ivory, textAlign: "center", numberOfLines: 1 }}>{title}</Text>
        {!short && <Text style={{ fontSize: small ? 12 : 14, color: soft, textAlign: "center", numberOfLines: 2 }}>{help}</Text>}
      </View>
      {human && q?.kind !== "pick" && <View class="flex-row items-center justify-center" style={{ maxWidth: width - 18, flexWrap:"wrap", gap: compact ? 4 : 10 }}>{list}</View>}
    </View>;
  }

  function overlay() {
    const pick = q?.kind === "pick" && human;
    if (sheet === null && !pick && v.result === null) return null;
    const chosen = pick && sheet===null ? q.selected : undefined;
    const summary = chosen && [
      chosen.cards.length ? "材料  "+chosen.cards.map(id=>{
        const card=v.scenario.cards[id];
        return pip(card)+" "+card.name;
      }).join("、") : "",
      chosen.targets.length ? "目标  "+chosen.targets.map(t=>who(v,t)).join("、") : "",
    ].filter(Boolean).join("    ·    ");
    const close = () => ctl.open(null);
    const inspect = typeof sheet === "number" ? v.players[sheet] : null;
    const heading = sheet === "menu" ? (c?forms[c.key][0]:"本地身份局") : sheet === "log" ? "对局记录" : sheet === "pile" ? "弃牌堆" : sheet === "variant" ? "选择用法"
      : sheet==="map" ? "战场阵图" : inspect ? (inspect.general?.name??"暗将") + " · " + (c?crest(v,inspect):inspect.role ?? "身份未知")
      : pick ? qLabel : v.result==="draw"?"平局":(v.winners.includes(0) ? "胜利" : "败北") + "  ·  " + outcome(v);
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
        <Scroll testID="dialog-scroll" style={{ flexShrink: 1, maxHeight: height - 126 }}>
          <View style={{ gap: 9, padding: 3 }}>
            {!!summary && <Text testID="picked-summary" style={{ color: ivory, fontSize: 15 }}>{summary}</Text>}
            {log ? [...v.events].reverse().filter(e => e.turn > 0).map(e =>
              <Text style={{ color: e.type === "turn" ? gold : ivory, fontSize: 15 }}>{"第" + e.turn + "回合  ·  " + message(v,e)}</Text>)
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
              {button("exit",ctl.notice?"返回大厅":"保存并返回",ctl.exit,true)}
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
              {inspect.partner && <Text style={{color:gold,fontSize:15}}>{"副将 · "+inspect.partner.name}</Text>}
              {c && <Text style={{color:gold,fontSize:14}}>{[counter(v,inspect),c.intel[inspect.seat]].filter(Boolean).join("  ·  ")}</Text>}
              <Text style={{ color: ivory, fontSize: 15 }}>{"体力 " + inspect.hp + "/" + inspect.maxHp + "   手牌 " + inspect.handSize + "   距离 " + inspect.distance + "   范围 " + inspect.range}</Text>
              {displaySkills(inspect.general, publicSkills(inspect)).map(k => <Text style={{ color: soft, fontSize: 15 }}>{skillTitle(k) + " · " + (skills[k]??"")}</Text>)}
              {Object.values(inspect.equipment).map(id => <View class="flex-row items-center" style={{gap:10}}>
                {face(v.scenario.cards[id],49,70,false,true)}
                <Text style={{ color: gold, fontSize: 15,flex:1 }}>{name(id) + " · " + describe(v.scenario.cards[id])}</Text>
              </View>)}
              {inspect.delays.map(d => <Text style={{ color: "#f09d6c" }}>{"判定区 · " + def(v,d).name}</Text>)}
            </> : sheet === "variant" ? variants.map((group,i) =>
              button("variant-"+i,usage(group[0]),() => { ctl.select({ ...s, variant: i, targets: [] }); close(); },s.variant === i))
            : pick && q.options.some(o=>o.cell!==undefined) ? battlefield(v,Math.min(width-72,462),height-138,ctl.send)
            : pick ? q.options.map((o,i) => {
              const rank = o.card == null ? "" : pip(v.scenario.cards[o.card]);
              const text = skillCaption(o.label);
              const label = !rank || text.startsWith(rank) ? text : rank + "  " + text;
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
              {button("finish","返回大厅",ctl.exit,true)}
            </>}
          </View>
        </Scroll>
      </View>
    </View>;
  }

  function tableCenter() {
    const space = headsUp?field:Math.min(field,field-rows*artH-(rows-1)*gap-5);
    const midW = headsUp?width-artW-gap*3:width-(arc?(artW+gap*2+16)*2:14);
    const displays = logs.map(e=>shownPlay(v,e)).filter(play=>play!=null).slice(-2);
    const last = displays.at(-1);
    const pending = selected && human;
    const show = space >= 67 && midW>=235;
    const played = pending ? [] : displays;
    const h = Math.max(48,Math.floor(Math.min(space-9,cardH*(headsUp?1.17:.92),midW*(small?.38:.273))));
    const w = Math.round(h*.7);
    const note = pending ? (s.targets.length? self.general!.name+"  →  "+s.targets.map(t=>who(v,t)).join("、")
      : form ? selected.name+" → "+form.as : selected.name+(actions.length?"":" · 暂不能使用")) : recent ? message(v,recent) : qLabel;
    const hasImage = show && (pending || last);
    const sub = pending ? pip(selected)+"  ·  "+(effective?.family??selected.family)+"牌"
      : ctl.notice || (recent && last && recent.type!=="play" && recent.type!=="respond" ?
         who(v,last.actor)+(last.target==null?"":" 对 "+who(v,last.target))+" · "+last.printed.name
        : goal);
    const c = ctl.media.cue();
    return <View class="flex-1 items-center justify-center overflow-hidden"
      style={{gap:compact?6:18,flexDirection:"row",marginHorizontal:headsUp?gap:Math.max(4,(width-midW)/2),
        marginRight:headsUp?Math.round(width*.075):undefined}}>
      {show && pending && <View testID="preview-card">
        {face(form ? shownFace(v,form.card,form.as) : selected,w,h,false,true)}
      </View>}
      {show && !pending && played.length>0 && <View class="flex-row" style={{gap:3}}>
        {played.map((p,i)=>{
          const end=i===played.length-1;
          const live=end&&c?.seat===p.actor;
          return <View testID={end?"last-card":"previous-card"} style={{opacity:end?1:.76}}>
            {face(p.printed,w,h,false,true)}
            {live&&flourish(ctl.media,cardCue(p.printed).accent)}
          </View>;
        })}
      </View>}
      <View class="items-center justify-center" style={{ gap:6,flexShrink:1,maxWidth:Math.max(110,midW-(hasImage?(pending?1:played.length)*w+25:0)) }}>
        <Text style={{color:"#ffe6b4",fontFamily:brush,fontSize:short?19:small?20:Math.min(34,Math.floor(width*.025)),
          textAlign:"center",numberOfLines:2}}>{note}</Text>
        {space>76 && (!pending||small||headsUp) && <Text style={{color:ivory,fontSize:compact?12:15,textAlign:"center",numberOfLines:2}}>{sub}</Text>}
      </View>
    </View>;
  }
  const opponents = rivals.reverse();
  function steps(){
    return <View class="flex-row items-center justify-center" style={{gap:small?8:compact?10:18,height:compactBar?27:42}}>
      {phases.map(k => <View style={{paddingHorizontal:2,paddingVertical:3,
        borderBottomWidth:1.5,borderColor:k===v.turn.phase?gold:"#00000000"}}>
        <Text style={{fontSize:small?13:compact?14:16,color:k===v.turn.phase?"#ffe298":"#d0bc9f",fontWeight:k===v.turn.phase?700:400}}>
          {(k===v.turn.phase?"◆ ":"")+phaseName[k]}
        </Text>
      </View>)}
    </View>;
  }
  return <View testID="board" class="flex-1" style={{backgroundColor:"#1109061c"}}>
    <View style={{height:bar,backgroundImage:"linear-gradient(180deg,#100907ec,#190e09a3 75%,#180c0400)"}}>
      <View class="flex-row items-center justify-between" style={{height:compactBar?39:49,paddingHorizontal:compact?5:17}}>
        <View class="flex-row items-center" style={{gap:compact?8:16}}>
          {button("menu","菜单",()=>ctl.open("menu"),false,true,true)}
          <Text style={{color:gold,fontSize:compact?13:17,numberOfLines:1}}>
            {(c && width>=1180?forms[c.key][0]+" · ":"")+
              (v.turn.number===0?"准备开局":"第 "+v.turn.round+" 轮 · "+who(v,v.turn.seat)+(short?" · "+phaseName[v.turn.phase]:"的回合"))}
          </Text>
        </View>
        {!compactBar&&steps()}
        <View class="flex-row items-center" style={{gap:compact?6:12}}>
          {!narrow&&<Text style={{color:ivory,fontSize:14}}>{"牌堆 "+v.remaining+"   弃牌 "+v.discarded}</Text>}
          {!!c?.cells.length && button("map","阵图",()=>ctl.open("map"),false,true,true)}
          {button("log","记录",()=>ctl.open("log"),false,true,true)}
          {(!small||ctl.fast)&&button("auto",ctl.fast?"接管":"托管",ctl.auto,ctl.fast,true,true)}
        </View>
      </View>
      {compactBar&&!short&&steps()}
    </View>
    {headsUp ? <View class="flex-1 flex-row items-center" style={{paddingLeft:Math.round(width*.047)}}>
      {opponents.map(p=>player(p))}
      {tableCenter()}
    </View> : <>
    <View style={{gap}}>
      {Array.from({length:rows},(_,i)=><View class="flex-row justify-center" style={{gap,height:artH}}>
        {opponents.slice(i*cols,(i+1)*cols).map((p,j)=>{
          const side=arc && (j===0 || j===cols-1);
          return <View style={{position:side?"absolute":"relative", top:side?sideDrop:0,
            left:side&&j===0?gap:undefined, right:side&&j!==0?gap:undefined}}>
            {player(p)}
          </View>;
        })}
      </View>)}
    </View>
    {tableCenter()}
    </>}
    {controls()}
    <View class="flex-row items-center" style={{height:dock,paddingHorizontal:small?5:12,gap:small?3:8,
      backgroundImage:"linear-gradient(180deg,#22150b33,#170d0acc)"}}>
      {cardRow()}
      {player(self,true)}
    </View>
    {overlay()}
  </View>;
}
