import type {Game,Action,Use,DamageEffect} from "../model.ts";
import {exactSeat} from "./h111.ts";
import {muted} from "./loadout.ts";
import {cost,payment} from "./payment.ts";
import {owned} from "./jobs.ts";
import {printed} from "./filters.ts";
import {isBlack} from "../cards.ts";
import {attached,move,discard,receive} from "../movement.ts";
import {def,detach,emit,draw,randomIndex} from "../zones.ts";
import {declarations,has,sameAction} from "../rules.ts";
import {canTake} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {lose} from "../damage.ts";
import {answer} from "../responses.ts";

const bao="msgs-3068-classic",liu="msgs-2590-classic";
const skills={姝勇:"sk-3069",许身:"sk-3070",镇南:"sk-3071",武圣:"sk-16263",当先:"sk-16264",制蛮:"sk-16265",陷嗣:"sk-2655"} as const;
type Grant={name:"武圣"|"当先"|"制蛮";seat:number};
type PickCard={seat:number;card:"hand"|number};
type State={owner:number;matchId:string;versionKey:string;grants:Grant[];
  rescue?:{start:number;last:number;healers:number[];closed:boolean};
  steals?:{round:number;targets:number[];seq:number};trick?:number;extra?:number;prepare?:number};
type Trial=Game & {h111c?:State};
export function bindC(g:Trial,owner:number,versionKey:string,matchId:string){
  if(g.h111c || g.result || g.draft || g.scenario.contest || (!g.scenario.identity && !g.scenario.training) ||
    !Number.isSafeInteger(owner) || typeof matchId!=="string" || !matchId.trim() ||
    ![bao,liu].includes(versionKey) || !exactSeat(g,owner,versionKey))return false;
  g.h111c={owner,versionKey,matchId,grants:[]};
  return true;
}
function gate(g:Trial,actor:number,name:keyof typeof skills,seq=g.sequence){
  const s=g.h111c,p=g.players[actor];
  if(!s || !p || s.versionKey!==(name==="陷嗣"?liu:bao) || seq!==g.sequence ||
    !exactSeat(g,s.owner,s.versionKey) || p.life==="dead" || p.concealed || muted(p) ||
    p.withheld===name || g.result || g.draft || g.scenario.contest)return;
  const derived=name==="武圣" || name==="当先" || name==="制蛮";
  if(derived?s.grants.some(a=>a.name===name && a.seat===actor):actor===s.owner)return s;
}
function announce(g:Trial,actor:number,name:keyof typeof skills){
  const origin={versionKey:g.h111c!.versionKey,skillId:skills[name],sourceId:["武圣","当先","制蛮"].includes(name)?"derived":"printed",branchId:"base"};
  const e={type:"skill" as const,actor,name,origin};
  emit(g,e);
}
// Only compare against an authoritative host snapshot. Never expose this
// envelope or the hidden hand identities in the public view.
export function saveC(g:Trial){
  const s=g.h111c;
  if(s && exactSeat(g,s.owner,s.versionKey))return JSON.stringify([s,g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn,g.prompt,g.stack,g.transfers,g.rng,g.players.map(p=>[p.life,p.hp,p.hand,p.equipment,p.delays,p.fields])]);
}
export function restoreC(g:Trial,raw:string){
  if(typeof raw==="string" && raw===saveC(g))return JSON.parse(raw)[0] as State;
}
function play(g:Game,actor:number){
  return g.turn.seat===actor && g.turn.phase==="play" && !g.turn.skipped.includes("play") &&
    g.prompt?.kind==="play" && g.prompt.actor===actor && g.players[actor].life==="alive";
}
function available(g:Game,owner:number,{seat,card}:PickCard,delays:boolean){
  const p=g.players[seat];
  return Number.isSafeInteger(seat) && p?.life==="alive" &&
    (card==="hand"?p.hand.length>0:Object.values(p.equipment).includes(card) ||
      delays && p.delays.some(d=>d.card===card)) && canTake(g,owner,seat,true,card==="hand"?null:card);
}
function take(g:Game,owner:number,seat:number,card:"hand"|number){
  const p=g.players[seat],id=card==="hand"?p.hand[randomIndex(g,p.hand.length)]:card;
  receive(g,g.players[owner],id,detach(g,p,id));
  emit(g,{type:"take",actor:owner,target:seat,card:card==="hand"?null:card,obtain:true});
}
export function shuyong(g:Trial,owner:number,target:number|null,card:"hand"|number="hand",seq=g.sequence){
  const s=gate(g,owner,"姝勇",seq),e=g.events.at(-1);
  if(!s || s.steals?.seq===seq || (e?.type!=="play" && e?.type!=="respond") ||
    e.actor!==owner || e.seq!==seq || e.turn!==g.turn.number || !g.scenario.cards[e.card])return false;
  const face=def(g,e).effect;
  if(face.kind!=="attack" || face.aim!=="other" || target===owner ||
    target!==null && !available(g,owner,{seat:target,card},true))return false;
  const round=g.turn.round,targets=s.steals?.round===round?s.steals.targets.slice():[];
  g.h111c={...s,steals:{round,targets,seq}};
  if(target===null)return false;
  announce(g,owner,"姝勇");
  take(g,owner,target,card);
  if(targets.includes(target))draw(g,g.players[target],1);
  else targets.push(target);
  return true;
}
export function xushen(g:Trial,owner:number,n:number,seq=g.sequence){
  const s=gate(g,owner,"许身",seq);
  if(!s || s.rescue || !play(g,owner) || !Number.isInteger(n) || n<1 || n>3 ||
    g.drawPile.length+g.discardPile.length<n)return false;
  announce(g,owner,"许身");
  draw(g,g.players[owner],n);
  lose(g,{kind:"loseHp",target:owner,amount:n});
  const e=g.events.at(-1);
  const dying=e?.type==="dying" && e.actor===owner;
  g.h111c={...s,rescue:{start:g.sequence,last:g.sequence,healers:[],closed:!dying}};
  return true;
}
// Called right after applyCard's actual rescue heal. Anchor credit to the
// corresponding committed rescue, not a client-supplied list of helpers.
export function xushenHeal(g:Trial,u:Use){
  const s=g.h111c,r=s?.rescue,e=g.events.at(-1);
  if(!s || !r || r.closed || !gate(g,s.owner,"许身") || !u.rescuing || u.target!==s.owner ||
    e?.type!=="heal" || e.amount<=0 || e.actor!==s.owner || e.seq<=r.last ||
    g.events.some(x=>x.seq>r.start && (x.type==="death" || x.type==="dying") && x.actor===s.owner))return false;
  const use=g.events.findLast(x=>x.type==="play");
  if(use?.type!=="play" || use.seq<=r.last || use.actor!==u.actor || use.target!==s.owner ||
    use.card!==u.card || use.as!==u.as || !g.resolving.includes(u.card))return false;
  const kind=def(g,u).effect.kind;
  if(kind!=="recover" && !(kind==="wine" && u.actor===s.owner))return false;
  g.h111c={...s,rescue:{...r,last:e.seq,healers:[...new Set([...r.healers,u.actor])]}};
  return true;
}
export function assign(g:Trial,owner:number,grants:Grant[]){
  const s=gate(g,owner,"许身"),r=s?.rescue;
  if(!s || !r || r.closed || g.players[owner].life!=="alive" || r.last!==g.sequence ||
    !r.healers.length || !Array.isArray(grants) || new Set(grants.map(a=>a.name)).size!==grants.length ||
    grants.some(a=>!["武圣","当先","制蛮"].includes(a.name) || !r.healers.includes(a.seat) ||
      g.players[a.seat]?.life!=="alive"))return false;
  const next:Grant[]=[];
  g.h111c={...s,rescue:{...r,closed:true},grants:next};
  for(const {name,seat} of grants){
    const p=g.players[seat];
    if(has(p,name) || p.general?.skills.includes(name))draw(g,p,3);
    else next.push({name,seat});
  }
  return true;
}
// At first 指定目标后, all target continuations are still on the stack.
export function zhennan(g:Trial,owner:number,u:Use,id:number|null,target:number){
  const s=gate(g,owner,"镇南"),e=g.trace.at(-1);
  if(!s || e?.point!=="指定目标后" || e.actor!==u.actor || e.target!==u.target ||
    e.card!==u.card || e.as!==u.as || def(g,u).family!=="锦囊")return false;
  const used=g.events.findLast(x=>x.type==="play" && x.actor===u.actor && x.card===u.card && x.as===u.as);
  if(!used || used.turn!==g.turn.number || s.trick===used.seq)return false;
  const seats:number[]=[];
  for(const x of g.stack)if(x.kind==="target" && x.use.actor===u.actor && x.use.card===u.card &&
    x.use.as===u.as && x.use.target!==null)seats.push(x.use.target);
  if(seats.at(-1)!==u.target || !seats.includes(owner) || new Set(seats).size<=Math.max(1,g.players[u.actor].hp) ||
    id!==null && (!owned(g.players[owner]).includes(id) || !Number.isSafeInteger(target) ||
      g.players[target]?.life!=="alive"))return false;
  g.h111c={...s,trick:used.seq};
  if(id===null)return false;
  announce(g,owner,"镇南");payment(g,cost(owner,"镇南",[id]));
  g.stack.push({kind:"damage",source:owner,target,damage:1,nature:"normal",spread:false});
  return true;
}

export function wushengActions(g:Trial,actor:number){
  const q=g.prompt,p=g.players[actor];
  if(!gate(g,actor,"武圣") || !q || q.actor!==actor || q.kind==="pick" || q.kind==="discard" || q.kind==="draft")return [];
  return owned(p).filter(id=>!isBlack(printed(g,p,id))).flatMap(id=>declarations(g,q,id))
    .filter(a=>(a.type==="respond" || a.type==="play") && a.as==="杀");
}
export function wusheng(g:Trial,actor:number,a:Action|null,raw:string){
  const q=g.prompt;
  if(!a || !restoreC(g,raw) || !q || q.kind==="pick" || q.kind==="discard" || q.kind==="draft")return false;
  const c=wushengActions(g,actor).find(x=>sameAction(x,a));
  if(!c || (c.type!=="play" && c.type!=="respond"))return false;
  announce(g,actor,"武圣");g.prompt=null;
  if(c.type==="play")commit(g,{actor,card:c.card,as:c.as,target:c.target,extra:c.extra});
  else if(q.kind!=="play")answer(g,q,c);
  return true;
}
export function dangxian(g:Trial,actor:number){
  const s=gate(g,actor,"当先"),e=g.events.at(-1),next=g.stack.at(-1);
  if(!s || s.extra===g.turn.number || g.turn.seat!==actor || e?.type!=="turn" ||
    e.actor!==actor || e.turn!==g.turn.number || next?.kind!=="phase" || next.phase!=="prepare")return false;
  g.h111c={...s,extra:g.turn.number};
  announce(g,actor,"当先");
  g.stack.push({kind:"phase",phase:"play"});
  return true;
}
// Host consumes the pending damage only on success. A target without
// equipment or delayed tricks can still be spared.
export function zhiman(g:Trial,actor:number,hit:DamageEffect,accept:boolean,card?:number){
  if(!gate(g,actor,"制蛮") || !accept || hit.source!==actor || hit.target===actor ||
    hit.damage<=0 || g.players[hit.target]?.life!=="alive")return false;
  const p=g.players[hit.target],pool=[...Object.values(p.equipment),...p.delays.map(d=>d.card)]
    .filter(id=>canTake(g,actor,p.seat,true,id));
  if(card===undefined?pool.length>0:!pool.includes(card))return false;
  announce(g,actor,"制蛮");
  if(card!==undefined)take(g,actor,p.seat,card);
  return true;
}

// Physical public attachments use the existing fields zone. The identity
// verifier must account for this zone before enabling these trial hooks.
export function xiansi(g:Trial,owner:number,picks:PickCard[],seq=g.sequence){
  const s=gate(g,owner,"陷嗣",seq),e=g.events.at(-1),p=g.players[owner];
  if(!s || s.prepare===seq || g.turn.seat!==owner || g.turn.phase!=="prepare" ||
    g.turn.skipped.includes("prepare") || e?.type!=="phase" || e.actor!==owner ||
    e.turn!==g.turn.number || e.seq!==seq || e.phase!=="prepare" || !Array.isArray(picks) ||
    picks.length>2 || new Set(picks.map(a=>a.seat)).size!==picks.length ||
    picks.some(a=>!available(g,owner,a,false)))return false;
  g.h111c={...s,prepare:seq};
  if(!picks.length)return false;
  announce(g,owner,"陷嗣");
  for(const {seat,card} of picks){
    const t=g.players[seat],id=card==="hand"?t.hand[randomIndex(g,t.hand.length)]:card;
    move(g,id,detach(g,t,id),attached(owner));
    p.fields=[...p.fields??[],id];
    emit(g,{type:"reveal",actor:owner,card:id});
  }
  return true;
}
export function xiansiSlash(g:Trial,actor:number,ids:number[]){
  const owner=g.h111c?.owner;
  if(owner===undefined || !gate(g,owner,"陷嗣") || actor===owner || !play(g,actor) ||
    !Array.isArray(ids) || ids.length!==2 || ids[0]===ids[1] ||
    ids.some(id=>!g.players[owner].fields?.includes(id)))return false;
  const card=ids[0];
  if(!g.prompt || !declarations(g,g.prompt,card).some(a=>a.type==="play" && a.as==="杀" &&
    a.target===owner && !a.extra))return false;
  announce(g,owner,"陷嗣");
  const p=g.players[owner];
  for(const id of ids)discard(g,id,detach(g,p,id));
  g.prompt=null;
  commit(g,{actor,target:owner,card,as:"杀",materials:[]});
  return true;
}
