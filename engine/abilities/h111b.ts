// Trusted identity trial. No shared registration or legacy state changes.
import type {Game} from "../model.ts";
import {deck,hand,discard,receive} from "../movement.ts";
import {declarations,legalActions} from "../rules.ts";
import {canTake,permissions} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {def,detach,draw,emit,takeTop} from "../zones.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";
import {exactSeat} from "./h111.ts";

const yang="msgs-4073-classic",lv="msgs-4067-classic";
const skills={
  "sk-4074":[yang,"度断"],"sk-4075":[yang,"共损"],
  "sk-4068":[lv,"图南"],"sk-4069":[lv,"闭境"],
} as const;
type Skill=keyof typeof skills;
type Binding={owner:number;versionKey:string;matchId:string};
type Window={seq:number;turn:number;depth:number;actor:number};
type State={
  binding:Binding;measure?:number;decline?:string;pact?:number;
  ban?:{name:string;target:number;turn:number};
  penalty?:Window & {count:number};
  south?:Window & {card:number};southTurn?:number;
  mark?:{id:number;revision:number;index:number};lost?:number;border?:number;charged?:number;
};
type Trial=Game & {h111b?:State};
function valid(g:Trial,b:Binding){
  return !g.draft && !g.result && !g.scenario.contest && (g.scenario.identity || g.scenario.training) &&
    [yang,lv].includes(b.versionKey) && Number.isSafeInteger(b.owner) && g.players[b.owner]?.seat===b.owner &&
    typeof b.matchId==="string" && !!b.matchId.trim() && exactSeat(g,b.owner,b.versionKey);
}
export function bindB(g:Trial,owner:number,versionKey:string,matchId:string){
  const binding={owner,versionKey,matchId};
  if(g.h111b || !valid(g,binding) || g.players[owner].life!=="alive" || g.players[owner].concealed)return;
  g.h111b={binding:{...binding}};
  return binding;
}
export function bindingB(g:Trial){
  const b=g.h111b?.binding;
  if(b && valid(g,b))return {...b};
}
function state(g:Trial,b:Binding){
  const key=bindingB(g);
  if(key && key.matchId===b.matchId && key.owner===b.owner && key.versionKey===b.versionKey)return g.h111b;
}
function ready(g:Trial,b:Binding,id:Skill){
  const s=state(g,b),p=g.players[b.owner];
  if(!s || s.penalty || s.south || skills[id][0]!==b.versionKey || p.life!=="alive" ||
     muted(p) || p.concealed || p.withheld===skills[id][1] || p.pressure)return;
  return s;
}
function announce(g:Trial,b:Binding,skillId:Skill){
  const event={type:"skill" as const,actor:b.owner,name:skills[skillId][1],
    origin:{versionKey:b.versionKey,skillId,sourceId:"printed",branchId:"base"}};
  emit(g,event);
}
export function saveB(g:Trial,b:Binding){
  const s=state(g,b);
  if(s && (!s.south || southOptionsB(g,b,s.south.actor)) && (!s.penalty || penaltyOptionsB(g,b,s.penalty.actor)))return JSON.stringify([g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn.number,g.turn.phase,g.turn.seat,g.stack,s,g.prompt,g.resolving,g.players[b.owner].hand]);
}
export function restoreB(g:Trial,b:Binding,raw:string){
  return typeof raw==="string" && raw===saveB(g,b);
}

function phase(g:Game,name:string,actor:number){
  const e=g.events.at(-1);
  return e?.type==="phase" && e.phase===name && e.actor===actor && e.turn===g.turn.number &&
    e.seq===g.sequence && g.turn.seat===actor && g.turn.phase===name && !g.turn.skipped.includes(e.phase) && !g.prompt;
}
function live(g:Game,actor:number){
  return Number.isSafeInteger(actor) && g.players[actor]?.life==="alive";
}
function windowB(g:Game,actor:number):Window{
  return {seq:g.sequence,turn:g.turn.number,depth:g.stack.length,actor};
}
function fresh(g:Game,w:Window,actor:number){
  return !g.prompt && actor===w.actor && live(g,actor) && g.sequence===w.seq &&
    g.turn.number===w.turn && g.stack.length===w.depth;
}
const nameOf=(name:string)=>name==="火杀" || name==="雷杀"?"杀":name;
// Apply only at use/response/discard payment gates, including conversion
// materials. A gift, theft or recast is not a discard.
export function allowsB(g:Trial,actor:number,id:number){
  const b=bindingB(g),ban=g.h111b?.ban;
  if(!b || !ban || g.players[b.owner].life==="dead" || g.turn.seat===b.owner && ban.turn!==g.turn.number ||
    actor!==b.owner && actor!==ban.target || !g.players[actor]?.hand.includes(id))return true;
  return nameOf(g.scenario.cards[id].name)!==ban.name;
}
export function expireB(g:Trial,b:Binding){
  const s=state(g,b);
  if(!s?.ban || g.players[b.owner].life!=="dead" &&
    (g.turn.seat!==b.owner || g.turn.number<=s.ban.turn))return false;
  delete s.ban;
  return true;
}
function payable(g:Trial,actor:number){
  return owned(g.players[actor]).filter(id=>allowsB(g,actor,id) && canTake(g,actor,actor,false,id));
}
function pay(g:Game,actor:number,ids:number[]){
  for(const [i,card] of ids.entries()){
    discard(g,card,detach(g,g.players[actor],card,i===0));
    emit(g,{type:"discard",actor,card});
  }
}
function penalty(g:Trial,s:State,actor:number,count:number){
  const n=Math.min(count,payable(g,actor).length);
  if(n)s.penalty={...windowB(g,actor),count:n};
}
export function penaltyOptionsB(g:Trial,b:Binding,actor:number){
  const w=state(g,b)?.penalty;
  if(w && fresh(g,w,actor))return {cards:payable(g,actor),count:w.count};
}
export function penaltyB(g:Trial,b:Binding,actor:number,seq:number,ids:number[]){
  const s=state(g,b),q=penaltyOptionsB(g,b,actor);
  if(!s || !q || seq!==g.sequence || !Array.isArray(ids) || ids.length!==q.count ||
     new Set(ids).size!==ids.length || !Array.from(ids).every(id=>q.cards.includes(id)))return false;
  delete s.penalty;
  pay(g,actor,ids);
  return true;
}

type Pact={cards:number[];target:number;name:string};
export function pactB(g:Trial,b:Binding,actor:number,seq:number,choice:Pact|null){
  const s=ready(g,b,"sk-4075");
  if(!s || b.owner!==actor || seq!==g.sequence || !phase(g,"play",actor) || s.pact===g.turn.number)return false;
  if(choice===null){s.pact=g.turn.number;return true}
  const {target,cards,name}=choice;
  if(actor===target || !live(g,target) || !Array.isArray(cards) || cards.length!==2 || cards[0]===cards[1] ||
    !Array.from(cards).every(id=>payable(g,actor).includes(id)) ||
    !g.scenario.cards.some(c=>c.name===name && (c.family==="基本" || c.family==="锦囊")))return false;
  s.pact=g.turn.number;
  announce(g,b,"sk-4075");
  pay(g,actor,cards);
  s.ban={name:nameOf(name),target,turn:g.turn.number};
  return true;
}
export function banB(g:Trial,b:Binding){
  const ban=state(g,b)?.ban;
  if(ban && g.players[b.owner].life!=="dead" && !(g.turn.seat===b.owner && ban.turn!==g.turn.number))
    return {target:ban.target,name:ban.name};
}

export function measureB(g:Trial,b:Binding,actor:number,seq:number,choice:{card:number;mode:"draw"|"discard"}|null){
  const s=ready(g,b,"sk-4074"),e=g.stack.at(-1);
  if(!s || actor!==b.owner || g.prompt || g.sequence!==seq || s.measure===g.turn.number ||
     e?.kind!=="time" || e.point!=="成为目标后" || e.use.target!==actor || !live(g,e.use.actor))return false;
  const u=e.use,face=def(g,u).effect,user=u.actor;
  const ix=g.stack.findLastIndex(x=>x.kind==="target" && x.use.actor===user && x.use.target===actor && x.use.card===u.card);
  const tag=JSON.stringify([g.turn.number,seq,g.stack.length,user,u.card]);
  if(ix<0 || face.kind!=="attack" || face.aim!=="other" || s.decline===tag)return false;
  if(choice===null){s.decline=tag;return true}
  const {card,mode}=choice,p=g.players[actor];
  const permit=permissions(g,actor);
  if(!owned(p).includes(card) || mode!=="draw" && mode!=="discard" ||
    permit && !permit("recast",g.scenario.cards[card],{card}))return false;
  s.measure=g.turn.number;
  announce(g,b,"sk-4074");
  discard(g,card,detach(g,p,card));
  emit(g,{type:"recast",actor,card});
  draw(g,p,1);
  if(mode==="draw"){
    draw(g,g.players[user],2);
    g.stack.splice(ix,1);
    emit(g,{type:"immune",actor,card:u.card,as:u.as});
  }else{
    const step=g.stack[ix];
    if(step.kind==="target")step.use={...step.use,unanswerable:true};
    penalty(g,s,user,1);
  }
  return true;
}

// Lü Kai. The viewer inspects a private, virtual hand. The actual card
// remains on top until a legal use is selected, with no gain notification.
type South={mode:"printed"|"slash";target:number|null;extra?:number[]};
export function southB(g:Trial,b:Binding,actor:number,seq:number,target:number|null){
  const s=ready(g,b,"sk-4068");
  if(!s || actor!==b.owner || seq!==g.sequence || g.prompt?.kind!=="play" || g.prompt.actor!==actor ||
    g.turn.seat!==actor || g.turn.phase!=="play" || g.turn.skipped.includes("play") || s.southTurn===g.turn.number)return false;
  if(target===null)return true;
  if(!live(g,target) || actor===target || !g.drawPile.length && !g.discardPile.length)return false;
  const card=takeTop(g);
  if(card===null)return false;
  g.drawPile.push(card);
  g.prompt=null;
  g.stack.push({kind:"resume"});
  s.southTurn=g.turn.number;
  announce(g,b,"sk-4068");
  s.south={...windowB(g,target),card};
  return true;
}
export function southOptionsB(g:Trial,b:Binding,actor:number){
  const w=state(g,b)?.south;
  if(!w || !fresh(g,w,actor) || g.drawPile.at(-1)!==w.card || g.turn.phase!=="play" || g.turn.seat!==b.owner)return;
  const card=w.card,q={kind:"play" as const,actor};
  const probe:Game={...g,turn:{...g.turn,attacks:0,drank:false},prompt:q,drawPile:g.drawPile.slice(0,-1),
    players:g.players.map(p=>p.seat===actor?{...p,hand:[...p.hand,card]}:p)};
  const c=g.scenario.cards[card],e=c.effect;
  const cards=g.scenario.cards.slice();
  if(e.kind==="attack")cards[card]={...c,effect:{...e,ranged:false}};
  if(e.kind==="delay" || e.kind==="remove")cards[card]={...c,effect:{...e,distance:undefined}};
  const options:South[]=[];
  for(const a of legalActions({...probe,scenario:{...g.scenario,cards}})){
    if(a.type==="play" && a.card===card && !a.as && !a.materials)
      options.push({mode:"printed",target:a.target,extra:a.extra});
  }
  for(const a of declarations(probe,q,card)){
    if(a.type==="play" && a.as==="杀")options.push({mode:"slash",target:a.target,extra:a.extra});
  }
  return {card,options};
}
export function southUseB(g:Trial,b:Binding,actor:number,seq:number,option:South|null){
  const s=state(g,b),q=southOptionsB(g,b,actor);
  if(!s || !q || g.sequence!==seq)return false;
  if(option===null){
    if(q.options.length)return false;
    delete s.south;
    return true;
  }
  const chosen=q.options.find(x=>x.mode===option.mode && x.target===option.target &&
    JSON.stringify(x.extra)===JSON.stringify(option.extra));
  if(!chosen)return false;
  delete s.south;
  g.drawPile.pop();
  receive(g,g.players[actor],q.card,deck,false);
  commit(g,{actor,card:q.card,target:chosen.target,extra:chosen.extra,
    as:chosen.mode==="slash"?"杀":undefined},false,actor,false);
  return true;
}

export function borderB(g:Trial,b:Binding,actor:number,seq:number,id:number|null){
  const s=ready(g,b,"sk-4069");
  if(!s || b.owner!==actor || seq!==g.sequence || !phase(g,"end",actor) || s.border===g.turn.number ||
    !g.players[actor].hand.length || !g.players[actor].hand.includes(id??g.players[actor].hand[0]))return false;
  s.border=g.turn.number;
  if(id===null)return true;
  announce(g,b,"sk-4069");
  s.mark={id,revision:g.revision,index:g.transfers.length};
  return true;
}
// Observe after every completed transfer and before the next turn. Catch
// loss followed by return within a single action using the private ledger.
export function trackB(g:Trial,b:Binding){
  const s=state(g,b),m=s?.mark;
  if(!s || !m)return false;
  const start=m.revision===g.revision?m.index:0;
  if(g.players[b.owner].hand.includes(m.id) && !g.transfers.slice(start).some(x=>
    x.id===m.id && x.src===hand(b.owner) && x.dst!==x.src))return false;
  delete s.mark;
  s.lost=g.turn.number;
  return true;
}
export function borderPhaseB(g:Trial,b:Binding,seq:number){
  const s=ready(g,b,"sk-4069"),actor=g.turn.seat;
  if(!s || seq!==g.sequence || !live(g,actor))return false;
  if(actor===b.owner){
    if(!phase(g,"prepare",actor) || !s.mark)return false;
    const card=s.mark.id;
    if(!g.players[actor].hand.includes(card))return false;
    delete s.mark;
    pay(g,actor,[card]);
    return true;
  }
  if(!phase(g,"discard",actor) || s.charged===seq || s.lost!==g.turn.number)return false;
  s.charged=seq;
  penalty(g,s,actor,2);
  return true;
}
