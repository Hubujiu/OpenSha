// Trusted host-only state. This module does not register a menu or alter legacy saves.
import type {Action,Game} from "../model.ts";
import {isBlack} from "../cards.ts";
import {declarations,legalActions,responses,shownGeneral} from "../rules.ts";
import {canGift} from "../ruleset/permissions.ts";
import {deck,discard,processCard,receive,table} from "../movement.ts";
import {detach,draw,emit,remove,settle,takeTop} from "../zones.ts";
import {heal,lose} from "../damage.ts";
import {commit} from "../use.ts";
import {answer} from "../responses.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";
import {exactSeat} from "./h109.ts";

const guan="msgs-3799-classic",xu="msgs-1270-classic",mi="msgs-2762-classic";
const skills={
  "sk-3800":[guan,"雪恨"],"sk-3801":[guan,"虎啸"],"sk-3802":[guan,"武继"],
  "sk-1273":[xu,"诛害"],"sk-1274":[xu,"潜心"],"sk-1275":[xu,"荐言"],
  "sk-2772":[mi,"资援"],"sk-2773":[mi,"巨贾"],
} as const;
type Skill=keyof typeof skills;
type Binding={owner:number;versionKey:string;matchId:string};
type State={
  binding:Binding;opened?:boolean;aid?:number;punish?:number;awake?:boolean;recommend?:number;
  pending?:{seq:number;turn:number;depth:number;shown:number[]};
  first?:number;marked:number[];using:number[];roar?:number;range?:number;
  inherit?:number;gains:number;
};
type Trial=Game & {h109b?:State};
function valid(g:Trial,b:Binding){
  return !g.draft && !g.result && !g.scenario.contest && (g.scenario.identity || g.scenario.training) &&
    [guan,xu,mi].includes(b.versionKey) && Number.isSafeInteger(b.owner) &&
    typeof b.matchId==="string" && !!b.matchId.trim() && exactSeat(g,b.owner,b.versionKey);
}
export function bindB(g:Trial,owner:number,versionKey:string,matchId:string){
  const binding={owner,versionKey,matchId};
  if(g.h109b || !valid(g,binding) || g.players[owner].life!=="alive" || g.players[owner].concealed)return;
  g.h109b={binding:{...binding},marked:[],using:[],gains:0};
  return binding;
}
export function bindingB(g:Trial){
  const b=g.h109b?.binding;
  if(b && valid(g,b))return {...b};
}
function state(g:Trial,b:Binding){
  const key=bindingB(g);
  if(key && key.matchId===b.matchId && key.owner===b.owner && key.versionKey===b.versionKey)return g.h109b;
}
function ready(g:Trial,b:Binding,id:Skill,seq:number){
  const s=state(g,b),p=g.players[b.owner];
  if(!s || s.pending || seq!==g.sequence || skills[id][0]!==b.versionKey || p.life!=="alive" ||
     muted(p) || p.concealed || p.withheld===skills[id][1] || p.pressure && id!=="sk-2773" && id!=="sk-1274")return;
  return s;
}
function announce(g:Trial,b:Binding,skillId:Skill){
  const event={type:"skill" as const,actor:b.owner,name:skills[skillId][1],
    origin:{versionKey:b.versionKey,skillId,sourceId:skillId==="sk-1275"?"derived":"printed",branchId:"base"}};
  emit(g,event);
}
function play(g:Game,b:Binding,actor:number){
  return actor===b.owner && g.turn.phase==="play" && g.turn.seat===actor &&
    !g.turn.skipped.includes("play") && g.prompt?.kind==="play" && g.prompt.actor===actor;
}
function resume(g:Game){
  g.prompt=null;
  g.stack.push({kind:"resume"});
}
export function saveB(g:Trial,b:Binding){
  const s=state(g,b);
  if(s && (!s.pending || choicesB(g,b,b.owner)))return JSON.stringify([g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn.number,g.turn.phase,g.turn.seat,g.stack.length,s,g.players[b.owner].hand]);
}
export function restoreB(g:Trial,b:Binding,raw:string){
  return typeof raw==="string" && raw===saveB(g,b);
}

// Mi Zhu. Immediately after the deal and before the first turn.
export function openingB(g:Trial,b:Binding,seq:number){
  const s=ready(g,b,"sk-2773",seq),p=g.players[b.owner];
  if(!s || s.opened || g.turn.number!==0 || g.prompt)return false;
  s.opened=true;
  announce(g,b,"sk-2773");
  draw(g,p,p.maxHp);
  return true;
}
export function limitB(g:Trial,b:Binding,base:number){
  return ready(g,b,"sk-2773",g.sequence)?base+g.players[b.owner].maxHp:base;
}
export function aidB(g:Trial,b:Binding,actor:number,seq:number,choice:{cards:number[];target:number}|null){
  const s=ready(g,b,"sk-2772",seq);
  if(!s || !play(g,b,actor) || s.aid===g.turn.number)return false;
  if(choice===null)return true;
  const {cards,target}=choice,p=g.players[actor],t=g.players[target];
  if(!Number.isSafeInteger(target) || t?.life!=="alive" || actor===target || !Array.isArray(cards) ||
    new Set(cards).size!==cards.length || !Array.from(cards).every(id=>owned(p).includes(id) && canGift(g,actor,id)) ||
    cards.reduce((sum,id)=>sum+g.scenario.cards[id].rank,0)!==13)return false;
  resume(g);
  s.aid=g.turn.number;
  announce(g,b,"sk-2772");
  for(const [i,id] of cards.entries())receive(g,t,id,detach(g,p,id,i===0));
  heal(g,t,1);
  return true;
}

function hit(g:Game){
  const e=g.stack[g.stack.length-1];
  if(!g.prompt && e?.kind==="afterDamage" && !e.reaction && e.amount>0 && g.events.some(x=>
    x.turn===g.turn.number && x.type==="damage" && x.actor===e.actor && x.source===e.source && x.amount===e.amount))return e;
}
// SP Xu Shu. The reactive slash consumes a real card but not the active
// player's quota. The normal use pipeline owns all replies and damage.
export function punishB(g:Trial,b:Binding,actor:number,seq:number,card:number|null){
  const s=ready(g,b,"sk-1273",seq),target=g.turn.seat,e=g.events[g.events.length-1];
  if(!s || actor!==b.owner || g.prompt || target===actor || s.punish===g.turn.number ||
    g.turn.phase!=="end" || g.turn.skipped.includes("end") || e?.type!=="phase" || e.actor!==target ||
    e.seq!==seq || e.turn!==g.turn.number || e.phase!=="end" ||
    !g.events.some(x=>x.turn===g.turn.number && x.type==="damage" && x.source===target && x.amount>0))return false;
  if(card===null){s.punish=g.turn.number;return true}
  const f=g.scenario.cards[card]?.effect;
  if(f?.kind!=="attack" || f.aim!=="other" || !g.players[actor].hand.includes(card) ||
    !legalActions({...g,turn:{...g.turn,attacks:0},prompt:{kind:"play",actor}})
      .some(a=>a.type==="play" && a.card===card && !a.as && !a.materials && a.target===target))return false;
  s.punish=g.turn.number;
  announce(g,b,"sk-1273");
  commit(g,{actor,card,target},false,actor,false);
  return true;
}
export function awakenB(g:Trial,b:Binding,seq:number){
  const s=ready(g,b,"sk-1274",seq),p=g.players[b.owner];
  if(!s || s.awake || hit(g)?.source!==b.owner || p.hp>=p.maxHp)return false;
  s.awake=true;
  announce(g,b,"sk-1274");
  lose(g,{kind:"loseMaxHp",target:b.owner,amount:1});
  return true;
}
const filters=["red","black","基本","锦囊","装备"] as const;
export function recommendB(g:Trial,b:Binding,actor:number,seq:number,filter:typeof filters[number]|null){
  const s=ready(g,b,"sk-1275",seq);
  if(!s?.awake || !play(g,b,actor) || s.recommend===g.turn.number)return false;
  if(filter===null)return true;
  if(!filters.includes(filter) || !(g.drawPile.length+g.discardPile.length))return false;
  s.recommend=g.turn.number;
  resume(g);
  announce(g,b,"sk-1275");
  const shown:number[]=[];
  // Hold misses on the table while revealing to avoid recycling them.
  for(;;){
    const card=takeTop(g);
    if(card===null)break;
    processCard(g,card,deck);
    shown.push(card);
    emit(g,{type:"reveal",actor,card});
    const c=g.scenario.cards[card];
    if(filter==="red"?!isBlack(c):filter==="black"?isBlack(c):filter===(c.family==="延时"?"锦囊":c.family)){
      s.pending={shown,turn:g.turn.number,seq:g.sequence,depth:g.stack.length};
      return true;
    }
  }
  for(const id of shown)settle(g,id);
  return true;
}
export function choicesB(g:Trial,b:Binding,viewer:number){
  const q=state(g,b)?.pending;
  if(!q || b.owner!==viewer || q.seq!==g.sequence || q.turn!==g.turn.number || q.depth!==g.stack.length ||
     g.prompt || g.turn.phase!=="play" || g.turn.seat!==viewer || !q.shown.every(id=>g.resolving.includes(id)))return;
  return g.players.filter(t=>t.life==="alive" && shownGeneral(t)?.gender==="男").map(t=>t.seat);
}
export function chooseB(g:Trial,b:Binding,actor:number,seq:number,target:number){
  const s=state(g,b);
  if(!s?.pending || seq!==g.sequence || !choicesB(g,b,actor)?.includes(target))return false;
  const ids=s.pending.shown,card=ids[ids.length-1];
  delete s.pending;
  remove(g.resolving,card);
  receive(g,g.players[target],card,table);
  for(const id of ids.slice(0,-1))settle(g,id);
  return true;
}

// Guan Yinping. Reveal once per turn on the first combined damage window.
export function snowB(g:Trial,b:Binding,actor:number,seq:number,ids:number[]|null){
  const s=ready(g,b,"sk-3800",seq),e=hit(g),p=g.players[b.owner];
  if(!s || actor!==b.owner || s.first===g.turn.number || !e ||
     (e.source!==actor && e.actor!==actor) || p.hp>=p.maxHp)return false;
  const hits=g.events.filter(x=>x.type==="damage" && x.turn===g.turn.number &&
    (x.source===actor || x.actor===actor) && x.amount>0);
  if(hits.length!==1)return false;
  if(ids===null){s.first=g.turn.number;return true}
  if(!Array.isArray(ids) || !ids.length || ids.length>p.maxHp-p.hp || new Set(ids).size!==ids.length ||
    !Array.from(ids).every(id=>p.hand.includes(id) && !s.marked.includes(id)))return false;
  s.first=g.turn.number;
  announce(g,b,"sk-3800");
  for(const card of ids)emit(g,{type:"reveal",actor,card});
  s.marked.push(...ids);
  return true;
}
export function markedB(g:Trial,b:Binding,card:number){
  return !!state(g,b)?.marked.includes(card) && g.players[b.owner].hand.includes(card);
}
export function rangeB(g:Trial,b:Binding){
  return state(g,b)?.range===g.turn.number && g.turn.seat===b.owner;
}
// Pure legality probe. Ignore printed distances for the granted turn, but
// retain prohibitions and payment permissions. Only snow ignores slash count.
function probe(g:Trial,b:Binding,snow:boolean):Game{
  const turn=snow?{...g.turn,attacks:0}:g.turn;
  if(!rangeB(g,b))return {...g,turn};
  const scenario={...g.scenario,cards:g.scenario.cards.map(c=>{
    const e=c.effect;
    if(e.kind==="attack")return {...c,effect:{...e,ranged:false}};
    if(e.kind==="remove" || e.kind==="delay")return {...c,effect:{...e,distance:undefined}};
    return c;
  })};
  return {...g,turn,scenario};
}
export function actionsB(g:Trial,b:Binding):Action[]{
  const s=state(g,b),q=g.prompt;
  if(!s || b.versionKey!==guan || !q || q.actor!==b.owner || g.players[b.owner].life!=="alive")return [];
  const ordinary=legalActions(probe(g,b,false)).filter(a=>
    !(a.type==="play" || a.type==="respond" || a.type==="recast") ||
    !(("materials" in a && a.materials)||[a.card]).some(card=>markedB(g,b,card)));
  for(const card of s.marked){
    if(!markedB(g,b,card))continue;
    if(q.kind==="play")ordinary.push(...declarations(probe(g,b,true),q,card).filter(a=>
      a.type==="play" && a.as==="杀" && !a.extra?.length));
    if(q.kind==="borrow" || q.kind==="duel" || q.kind==="assist")
      ordinary.push(...responses(g,q,[{card,as:"杀"}]));
  }
  return ordinary;
}
export function useSnowB(g:Trial,b:Binding,actor:number,seq:number,card:number,target:number|null){
  const s=ready(g,b,"sk-3800",seq),q=g.prompt;
  if(!s || !q || actor!==b.owner || !markedB(g,b,card))return false;
  const action=actionsB(g,b).find(a=>(a.type==="respond"?target===null:a.type==="play" && a.target===target) &&
    "as" in a && a.as==="杀" && a.card===card);
  if(!action || (action.type!=="play" && action.type!=="respond"))return false;
  s.marked=s.marked.filter(id=>id!==card);
  g.prompt=null;
  if(action.type==="play"){
    s.using.push(card);
    commit(g,{actor,card,target,as:"杀"},true,actor,false);
  }else if(q.kind==="borrow" || q.kind==="duel" || q.kind==="assist"){
    if(q.kind==="borrow")s.using.push(card);
    answer(g,q,action);
  }
  return true;
}
// Hook before afterDamage and the final use timing. Release only for
// damage attributed to an active physical snow card, never a nested skill.
export function finishB(g:Trial,b:Binding,seq:number){
  const s=state(g,b),e=g.stack[g.stack.length-1];
  if(!s || g.prompt || g.sequence!==seq)return false;
  if(e?.kind==="afterDamage" && e.source===b.owner && e.card!=null && e.amount>0 &&
    !e.reaction && s.using.includes(e.card) && s.marked.length){
    s.marked=[];
    return true;
  }
  if(e?.kind!=="time" || e.point!=="使用结算结束后" ||
     e.use.actor!==b.owner || e.use.as!=="杀" || !s.using.includes(e.use.card))return false;
  const card=e.use.card;
  s.using=s.using.filter(id=>id!==card);
  const p=g.players[b.owner];
  if((s.gains>=2 || s.inherit===g.turn.number && g.turn.phase==="play" && g.turn.seat===b.owner) &&
    p.life==="alive" && !muted(p) && p.withheld!=="雪恨"){
    const before=p.hand.length;
    draw(g,p,1);
    if(p.hand.length>before)s.gains++;
  }
  return true;
}
type Roar={kind:"range"}|{kind:"fire";target:number}|{kind:"both";target:number;card:number};
export function roarB(g:Trial,b:Binding,actor:number,seq:number,choice:Roar|null){
  const s=ready(g,b,"sk-3801",seq),p=g.players[b.owner];
  if(!s || !play(g,b,actor) || s.roar===g.turn.number)return false;
  if(choice===null)return true;
  if(choice.kind!=="fire" && choice.kind!=="both" && choice.kind!=="range")return false;
  if(choice.kind!=="range"){
    const t=g.players[choice.target];
    if(!Number.isSafeInteger(choice.target) || t?.life!=="alive" || t.hp<p.hp)return false;
  }
  if(choice.kind==="both" && (!owned(p).includes(choice.card) || isBlack(g.scenario.cards[choice.card])))return false;
  resume(g);
  s.roar=g.turn.number;
  announce(g,b,"sk-3801");
  if(choice.kind==="both"){
    discard(g,choice.card,detach(g,p,choice.card,true,"discard"));
    emit(g,{type:"discard",actor,card:choice.card});
  }
  if(choice.kind!=="fire")s.range=g.turn.number;
  if(choice.kind!=="range")g.stack.push({kind:"damage",source:actor,target:choice.target,nature:"fire",damage:1,spread:true});
  return true;
}
export function inheritB(g:Trial,b:Binding,actor:number,seq:number,accept:boolean){
  const s=ready(g,b,"sk-3802",seq);
  if(!s || !play(g,b,actor) || s.inherit!==undefined || typeof accept!=="boolean")return false;
  if(!accept)return true;
  resume(g);
  s.inherit=g.turn.number;
  announce(g,b,"sk-3802");
  return true;
}
