// Batch 10. One exact classic binding, selected by the trusted test host.
import type {Game,Judge,Use} from "../model.ts";
import {isBlack} from "../cards.ts";
import {discard,processCard,receive,table} from "../movement.ts";
import {distance,has} from "../rules.ts";
import {canTake} from "../ruleset/permissions.ts";
import {startJudge} from "../judge.ts";
import {rule} from "../vm.ts";
import {def,detach,draw,emit,remove,settle} from "../zones.ts";
import {printed} from "./filters.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";
import {wonClash} from "./seizure.ts";
import {exactSeat} from "./h110.ts";

const ma="msgs-1541-classic",guan="msgs-3307-classic",jian="msgs-1493-classic";
const skills={
  "sk-1539":[ma,"马术"],"sk-1540":[ma,"潜袭"],"sk-3308":[guan,"龙吟"],
  "sk-1494":[jian,"巧说"],"sk-1495":[jian,"纵适"],
} as const;
type Skill=keyof typeof skills;
type Binding={owner:number;versionKey:string;matchId:string};
type State={
  binding:Binding;
  ambush?:{depth:number;hit:string;turn:number;token:number;prevent?:boolean};
  declined?:string;chant?:number;
  phase?:{turn:number;entry:number;mode:"win"|"loss"|"spent"};
  comparison?:{seq:number;turn:number;depth:number;own:number;other:number;win:boolean};
  last?:number;
};
type Trial=Game & {h110b?:State};
function valid(g:Trial,b:Binding){
  return !g.draft && !g.result && !g.scenario.contest && (g.scenario.identity || g.scenario.training) &&
    [ma,guan,jian].includes(b.versionKey) && Number.isSafeInteger(b.owner) && g.players[b.owner]?.seat===b.owner &&
    typeof b.matchId==="string" && !!b.matchId.trim() && exactSeat(g,b.owner,b.versionKey);
}
export function bindB(g:Trial,owner:number,versionKey:string,matchId:string){
  const binding={owner,versionKey,matchId};
  if(g.h110b || !valid(g,binding) || g.players[owner].life!=="alive" || g.players[owner].concealed)return;
  g.h110b={binding:{...binding}};
  return binding;
}
export function bindingB(g:Trial){
  const b=g.h110b?.binding;
  if(b && valid(g,b))return {...b};
}
function state(g:Trial,b:Binding){
  const key=bindingB(g);
  if(key && key.matchId===b.matchId && key.owner===b.owner && key.versionKey===b.versionKey)return g.h110b;
}
function ready(g:Trial,b:Binding,id:Skill){
  const s=state(g,b),p=g.players[b.owner];
  if(!s || s.comparison || skills[id][0]!==b.versionKey || p.life!=="alive" ||
     muted(p) || p.concealed || p.withheld===skills[id][1] || p.pressure && id!=="sk-1539")return;
  return s;
}
function announce(g:Trial,b:Binding,skillId:Skill){
  const event={type:"skill" as const,actor:b.owner,name:skills[skillId][1],
    origin:{versionKey:b.versionKey,skillId,sourceId:"printed",branchId:"base"}};
  emit(g,event);
}
export function saveB(g:Trial,b:Binding){
  const s=state(g,b);
  if(s && (!s.comparison || choicesB(g,b,b.owner)))return JSON.stringify([g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn.number,g.turn.phase,g.turn.seat,g.stack,s,g.prompt,g.resolving,g.players[b.owner].hand]);
}
export function restoreB(g:Trial,b:Binding,raw:string){
  return typeof raw==="string" && raw===saveB(g,b);
}

// Apply after other distance modifiers, before caching. Queries never speak.
export function distanceB(g:Trial,from:number,to:number,base:number){
  const b=g.h110b?.binding;
  return b && from===b.owner && to!==from && g.players[to] && g.players[to].life!=="dead" &&
    ready(g,b,"sk-1539")?Math.max(1,base-1):base;
}
// Called immediately before the next stack step. Keep the original hit on
// the stack until the native replacement / judgement / settlement completes.
export function ambushB(g:Trial,b:Binding,seq:number,accept:boolean){
  const s=state(g,b),e=g.stack.at(-1);
  if(!s || b.versionKey!==ma || g.prompt || g.sequence!==seq || typeof accept!=="boolean")return false;
  const w=s.ambush;
  if(w){
    if(w.turn!==g.turn.number)return false;
    if(e?.kind==="judgeResult" && e.judge.actor===b.owner && String(e.judge.reason)==="潜袭" &&
       "ambushToken" in e.judge && e.judge.ambushToken===w.token && g.resolving.includes(e.revealed)){
      w.prevent=printed(g,g.players[b.owner],e.revealed).suit!=="♥";
      return true;
    }
    if(e?.kind!=="applyDamage" || w.depth!==g.stack.length || JSON.stringify(e.hit)!==w.hit)return false;
    delete s.ambush;
    s.declined=JSON.stringify([seq,g.stack.length,e.hit]);
    if(w.prevent)g.stack[g.stack.length-1]={kind:"loseMaxHp",target:e.hit.target,amount:1};
    return true;
  }
  if(!ready(g,b,"sk-1540") || e?.kind!=="applyDamage")return false;
  const h=e.hit,actor=b.owner,raw:Trial={...g,h110b:undefined};
  if(h.source!==actor || h.target===actor || g.players[h.target]?.life!=="alive" || !h.slash ||
     h.card===undefined || !g.stack.some(x=>x.kind==="time" && x.use.actor===actor &&
       x.use.card===h.card && x.point==="使用结算结束后") ||
     h.propagated || h.damage<=0 || distanceB(g,actor,h.target,distance(raw,actor,h.target))!==1)return false;
  const tag=JSON.stringify([seq,g.stack.length,h]);
  if(s.declined===tag)return false;
  if(!accept){s.declined=tag;return true}
  if(!g.drawPile.length && !g.discardPile.length)return false;
  announce(g,b,"sk-1540");
  const token=g.sequence;
  s.ambush={depth:g.stack.length,hit:JSON.stringify(h),turn:g.turn.number,token};
  // Local extension to the closed reason union. The existing generic judge
  // pipeline handles replacement and public logging without a borrowed skill.
  const judge={actor,reason:"潜袭" as Judge["reason"],ambushToken:token};
  startJudge(g,judge);
  return true;
}

// Before the single 使用时 frame of the active player's slash. Mode 3 has
// the same wine transition as 1/2, without an increment (OpenSha.Usage).
export function chantB(g:Trial,b:Binding,actor:number,seq:number,cost:number|null){
  const s=ready(g,b,"sk-3308"),last=g.events.at(-1);
  const e=last?.type==="play" && last.seq===seq?
    g.stack.findLast(x=>x.kind==="time" && x.point==="使用时" && x.use.actor===last.actor && x.use.card===last.card):
    g.stack.at(-1);
  if(!s || actor!==b.owner || g.prompt || seq!==g.sequence || e?.kind!=="time" || e.point!=="使用时" ||
    g.turn.phase!=="play" || g.turn.skipped.includes("play") || e.use.actor!==g.turn.seat)return false;
  const u=e.use,face=def(g,u),p=g.players[actor],m=g.modes.at(-1);
  const play=g.events.findLast(x=>x.type==="play" && x.card===u.card && x.actor===u.actor);
  const ids=u.materials??[u.card];
  if(!play || play.turn!==g.turn.number || s.chant===play.seq || face.effect.kind!=="attack" ||
    face.effect.aim!=="other" || !face.effect.limited || !ids.every(id=>g.resolving.includes(id)) ||
    m===undefined || ![1,2,3].includes(m) || m!==3 && !g.turn.attacks)return false;
  if(cost===null){s.chant=play.seq;return true}
  if(!owned(p).includes(cost) || ids.includes(cost) || !canTake(g,actor,actor,false,cost))return false;
  s.chant=play.seq;
  announce(g,b,"sk-3308");
  if(m!==3){
    g.turn.attacks--;
    g.modes[g.modes.length-1]=3;
  }
  discard(g,cost,detach(g,p,cost,true,"discard"));
  emit(g,{type:"discard",actor,card:cost});
  if(ids.length && ids.every(id=>!isBlack(printed(g,g.players[u.actor],id))))draw(g,p,1);
  return true;
}

// Classic Jian Yong. The two hands are authenticated separately by the host.
// Never reveal one card before the other selection has been validated.
type Pair={target:number;own:number;other:number};
function current(g:Trial){
  const p=g.h110b?.phase;
  if(p && p.turn===g.turn.number && g.turn.phase==="play" && g.turn.seat===g.h110b?.binding.owner &&
    !g.turn.skipped.includes("play") &&
    !g.events.some(x=>x.type==="phase" && x.phase==="play" && x.seq>p.entry))return p;
}
// Also accepts a trusted external comparison with Jian Yong as defender.
// Both public reveals must be the last events, both cards still on the table.
export function compareB(g:Trial,b:Binding,seq:number,pair:Pair){
  const s=ready(g,b,"sk-1495"),{target,own,other}=pair;
  if(!s || g.prompt || seq!==g.sequence || seq<=(s.last??-1) || own===other || b.owner===target ||
    !g.players[target] || !g.resolving.includes(own) || !g.resolving.includes(other))return false;
  const reveals=g.events.slice(-2);
  if(!reveals.some(e=>e.type==="reveal" && e.actor===b.owner && e.card===own && e.turn===g.turn.number) ||
    !reveals.some(e=>e.type==="reveal" && e.actor===target && e.card===other && e.turn===g.turn.number))return false;
  const win=!!rule("rankWin",printed(g,g.players[b.owner],own).rank,printed(g,g.players[target],other).rank);
  s.last=seq;
  s.comparison={own,other,win,seq,turn:g.turn.number,depth:g.stack.length};
  return true;
}
export function debateB(g:Trial,b:Binding,actor:number,seq:number,pair:Pair|null){
  const s=ready(g,b,"sk-1494"),e=g.events.at(-1);
  if(!s || actor!==b.owner || g.prompt || g.turn.seat!==actor || g.turn.phase!=="play" ||
    g.turn.skipped.includes("play") || seq!==g.sequence || e?.type!=="phase" || e.phase!=="play" ||
    e.actor!==actor || e.turn!==g.turn.number || e.seq!==seq || current(g))return false;
  const turn=g.turn.number;
  if(pair===null){s.phase={entry:seq,turn,mode:"spent"};return true}
  const {target,own,other}=pair,p=g.players[actor],t=g.players[target];
  if(!Number.isSafeInteger(target) || t?.life!=="alive" || target===actor || has(t,"谦节") ||
    own===other || !p.hand.includes(own) || !t.hand.includes(other))return false;
  const left=printed(g,p,own).rank,right=printed(g,t,other).rank,win=!!rule("rankWin",left,right);
  s.phase={entry:seq,turn,mode:win?"win":"loss"};
  announce(g,b,"sk-1494");
  processCard(g,own,detach(g,p,own));
  processCard(g,other,detach(g,t,other));
  emit(g,{type:"reveal",actor,card:own});
  emit(g,{type:"reveal",actor:target,card:other});
  if(win)wonClash(g,actor,target,[own,other]);
  else if(right>left)wonClash(g,target,actor,[other,own]);
  if(!compareB(g,b,g.sequence,pair)){
    settle(g,own);
    settle(g,other);
  }
  return true;
}
export function choicesB(g:Trial,b:Binding,actor:number){
  const w=state(g,b)?.comparison;
  if(!w || actor!==b.owner || w.seq!==g.sequence || w.turn!==g.turn.number || w.depth!==g.stack.length ||
    g.prompt || !g.resolving.includes(w.own) || !g.resolving.includes(w.other))return;
  return {card:w.win?w.other:w.own,seq:w.seq};
}
export function reclaimB(g:Trial,b:Binding,actor:number,seq:number,accept:boolean){
  const s=state(g,b),choice=choicesB(g,b,actor);
  if(!s?.comparison || !choice || seq!==choice.seq || typeof accept!=="boolean")return false;
  const {own,other}=s.comparison;
  if(accept){
    const p=g.players[actor];
    if(p.life!=="alive" || muted(p) || p.concealed || p.pressure || p.withheld==="纵适")return false;
    announce(g,b,"sk-1495");
    remove(g.resolving,choice.card);
    receive(g,p,choice.card,table);
  }
  delete s.comparison;
  settle(g,own);
  settle(g,other);
  return true;
}
// Applies to uses (including a counter), not ordinary responses or recasts.
export function allowsB(g:Trial,actor:number,card:number,as?:string){
  const b=bindingB(g);
  if(!b || b.versionKey!==jian || b.owner!==actor)return true;
  if(g.h110b?.comparison)return false;
  if(current(g)?.mode!=="loss")return true;
  const c=as?g.scenario.cards.find(x=>x.name===as):g.scenario.cards[card];
  return !!c && c.family!=="锦囊" && c.family!=="延时";
}
// After target expansion but before the native target stack is built.
// Host supplies candidates satisfying every non-count target condition.
export function targetsB(g:Trial,b:Binding,seq:number,u:Use,targets:readonly number[],legal:readonly number[],
  change:{op:"add"|"remove";seat:number}|null){
  if(!state(g,b) || b.versionKey!==jian || seq!==g.sequence || !allowsB(g,u.actor,u.card,u.as))return;
  const p=current(g),family=def(g,u).family;
  if(!p || p.mode!=="win" || u.actor!==b.owner || family!=="基本" && family!=="锦囊")
    return change?undefined:targets.slice();
  const selected=targets.slice();
  if(change){
    const {op,seat}=change;
    if(op==="add" && !selected.includes(seat) && legal.includes(seat) && g.players[seat]?.life==="alive")
      selected.push(seat);
    else if(op==="remove" && selected.includes(seat))remove(selected,seat);
    else return;
  }
  p.mode="spent";
  return selected;
}
