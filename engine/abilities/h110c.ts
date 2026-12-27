// Classic H1 trial hooks. The trusted identity host owns the snapshot,
// authenticates each seat and advances the action cursor.
import type {Game,Action,Use,Response,Reply} from "../model.ts";
import {exactSeat} from "./h110.ts";
import {muted} from "./loadout.ts";
import {cost,payment} from "./payment.ts";
import {hand,receive,table} from "../movement.ts";
import {def,emit,remove} from "../zones.ts";
import {attackRange,declarations,distance,legalActions,responses,sameAction} from "../rules.ts";
import {canTake} from "../ruleset/permissions.ts";
import {commit,validateTarget} from "../use.ts";
import {answer} from "../responses.ts";

const wu="msgs-3345-classic",zhou="msgs-2938-classic",zhang="msgs-3369-classic";
const skills={
  奔袭:[wu,"sk-3346"],忠勇:[zhou,"sk-2971"],怃戎:[zhang,"sk-3370"],矢志:[zhang,"sk-3371"],
} as const;
type Name=keyof typeof skills;
type State={owner:number;matchId:string;versionKey:string;miss?:number;
  raid?:{turn:number;seq:number;count:number}};
type Trial=Game & {h110c?:State};
export function bindC(g:Trial,owner:number,versionKey:string,matchId:string){
  if(g.h110c || g.result || g.draft || g.scenario.contest || (!g.scenario.identity && !g.scenario.training) ||
    !Number.isSafeInteger(owner) || typeof matchId!=="string" || !matchId.trim() ||
    ![wu,zhou,zhang].includes(versionKey) || !exactSeat(g,owner,versionKey))return false;
  g.h110c={owner,versionKey,matchId};
  return true;
}
function gate(g:Trial,actor:number,name:Name,seq=g.sequence){
  const s=g.h110c,p=g.players[actor];
  if(!s || s.owner!==actor || s.versionKey!==skills[name][0] || seq!==g.sequence ||
    !exactSeat(g,actor,s.versionKey) || p.life==="dead" || p.concealed || muted(p) ||
    p.withheld===name || g.result || g.draft || g.scenario.contest)return;
  return s;
}
function announce(g:Trial,name:Name){
  const [versionKey,skillId]=skills[name];
  const event={type:"skill" as const,actor:g.h110c!.owner,name,origin:{versionKey,skillId,sourceId:"printed",branchId:"base"}};
  emit(g,event);
}
// Host-only comparison with the authoritative private Game. Never project
// this envelope, or trust arbitrary client snapshots.
export function saveC(g:Trial){
  const s=g.h110c;
  if(s && exactSeat(g,s.owner,s.versionKey))return JSON.stringify([s,g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn,g.prompt,g.stack,g.transfers,g.rng,g.players.map(p=>[p.life,p.hp,p.hand,p.equipment,p.delays])]);
}
export function restoreC(g:Trial,raw:string){
  if(typeof raw==="string" && raw===saveC(g))return JSON.parse(raw)[0] as State;
}
function play(g:Game,actor:number){
  return g.turn.seat===actor && g.turn.phase==="play" && !g.turn.skipped.includes("play") &&
    g.players[actor].life==="alive";
}
function slash(g:Game,id:number){
  const e=g.scenario.cards[id]?.effect;
  return e?.kind==="attack" && e.aim==="other";
}

// Unlike the boundary-break version, each card used on this turn contributes
// one step. Target legality for the current card precedes its own increment.
export function benxi(g:Trial,owner:number,seq=g.sequence){
  const s=gate(g,owner,"奔袭",seq),e=g.events.at(-1);
  if(!s || g.turn.seat!==owner || e?.type!=="play" || e.actor!==owner || e.seq!==seq ||
    e.turn!==g.turn.number || s.raid?.seq===seq || !g.scenario.cards[e.card])return false;
  const count=s.raid?.turn===g.turn.number?s.raid.count+1:1;
  g.h110c={...s,raid:{turn:g.turn.number,seq,count}};
  announce(g,"奔袭");
  return true;
}
function reduction(g:Trial,owner:number){
  const r=gate(g,owner,"奔袭")?.raid;
  return r && r.turn===g.turn.number && g.turn.seat===owner?r.count:0;
}
export function benxiDistance(g:Trial,owner:number,to:number){
  return owner===to?0:Math.max(1,distance(g,owner,to)-reduction(g,owner));
}
export function benxiArmor(g:Trial,owner:number,to:number){
  return !!gate(g,owner,"奔袭") && g.turn.seat===owner && owner!==to && g.players[to]?.life==="alive" &&
    g.players.every(p=>p.seat===owner || p.life==="dead" || benxiDistance(g,owner,p.seat)===1);
}
// Run the native target checks without the victim's armor in the scoped
// validation view. Do not move or detach equipment, even transiently.
export function benxiValidate(g:Trial,u:Use){
  if(u.target==null || !benxiArmor(g,u.actor,u.target))return false;
  const players=g.players.slice(),t=players[u.target],equipment={...t.equipment};
  delete equipment.armor;
  players[u.target]={...t,equipment};
  validateTarget({...g,players},u);
  return true;
}
export function benxiChoices(g:Trial,owner:number):Action[]{
  if(!gate(g,owner,"奔袭") || !play(g,owner) || g.prompt?.kind!=="play" || g.prompt.actor!==owner)return [];
  const n=reduction(g,owner);
  const cards=g.scenario.cards.map(c=>{
    const e=c.effect;
    if(e.kind==="attack" && e.aim==="other")return {...c,effect:{...e,ranged:false}};
    if((e.kind==="remove" || e.kind==="delay") && e.distance)return {...c,effect:{...e,distance:e.distance+n}};
    return c;
  });
  const list=legalActions({...g,scenario:{...g.scenario,cards}}).filter(a=>
    a.type!=="play" || a.target===null || !slash(g,a.card) ||
    benxiDistance(g,owner,a.target)<=attackRange(g,g.players[owner],a.card));
  const out=list.slice();
  for(const a of list){
    if(a.type!=="play" || a.target===null || a.extra || a.as || !slash(g,a.card) || !benxiArmor(g,owner,a.target))continue;
    for(const b of list)if(b.type==="play" && b.card===a.card && !b.as && !b.extra &&
      b.target!==null && b.target>a.target)out.push({...a,extra:[b.target]});
  }
  return out;
}
export function benxiPlay(g:Trial,owner:number,a:Action,raw:string){
  if(!restoreC(g,raw))return false;
  const choice=benxiChoices(g,owner).find(x=>sameAction(x,a));
  if(choice?.type!=="play")return false;
  const {actor,target,card,extra,as,materials}=choice;
  g.prompt=null;
  const previous=g.sequence;
  commit(g,{actor,target,card,extra,as,materials});
  // The integrated host may already have subscribed at the commit boundary.
  return (g.h110c?.raid?.seq??0)>previous || benxi(g,owner);
}

// Called immediately after the last real dodge has resolved, before miss.
// Only a physical, unconverted dodge is covered by this trial.
export function zhongyong(g:Trial,owner:number,recipient:number|null,slashId:number|null=null,seq=g.sequence){
  const s=gate(g,owner,"忠勇",seq),e=g.events.at(-1),top=g.stack.at(-1);
  if(!s || !play(g,owner) || s.miss===seq || top?.kind!=="miss" || e?.type!=="respond" ||
    e.seq!==seq || e.turn!==g.turn.number || e.actor===owner || e.actor!==top.attack.target ||
    top.attack.source!==owner || e.as || g.scenario.cards[e.card]?.effect.kind!=="evade" ||
    !g.resolving.includes(e.card))return false;
  const a=top.attack,face=def(g,a).effect;
  const used=g.events.findLast(x=>x.type==="play" && x.actor===owner && x.card===a.card && x.as===a.as);
  const moved=g.transfers.filter(x=>x.id===e.card);
  if(face.kind!=="attack" || face.aim!=="other" || used?.turn!==g.turn.number ||
    used.seq>=e.seq || !g.resolving.includes(a.card) ||
    moved.at(-1)?.src!==hand(e.actor) || moved.at(-1)?.dst!==table)return false;
  if(recipient===null){
    if(slashId===null)g.h110c={...s,miss:seq};
    return false;
  }
  if(!Number.isSafeInteger(recipient) || recipient===e.actor || g.players[recipient]?.life!=="alive")return false;
  if(slashId!==null){
    // The classic text refers to the recipient. Never invent a free slash.
    if(recipient===owner || !g.players[owner].hand.includes(slashId) || !slash(g,slashId) ||
      !responses(g,{kind:"borrow",actor:owner,source:owner,target:recipient})
        .some(x=>x.type==="respond" && x.card===slashId && !x.as))return false;
  }
  g.h110c={...s,miss:seq};
  announce(g,"忠勇");
  remove(g.resolving,e.card);
  receive(g,g.players[recipient],e.card,table);
  if(slashId!==null)g.stack.push({kind:"launch",use:{actor:owner,target:recipient,card:slashId}});
  return true;
}
// Preferred host entry at the end of resolveReply, before settle.
export function zhongyongReply(g:Trial,q:Response,reply:Reply|null,recipient:number|null,slashId:number|null=null){
  const e=g.events.at(-1),top=g.stack.at(-1);
  if(q.kind!=="evade" || !reply || reply.actor!==q.actor || reply.as || reply.materials ||
    reply.type!=="respond" || q.attack.target!==q.actor || q.source!==q.attack.source ||
    q.attack.card!==q.card || (q.attack.needed??1)!==1 || top?.kind!=="miss" || top.attack!==q.attack ||
    e?.type!=="respond" || e.card!==reply.card || e.actor!==reply.actor)return false;
  return zhongyong(g,q.source,recipient,slashId);
}

// Sealed private choices are collected by the host. Only the simultaneous
// reveal is public. Hidden hand selection uses the engine RNG, never an ID.
export function wurong(g:Trial,owner:number,target:number|null,id:number,otherId:number,
  take:"hand"|number="hand",seq=g.sequence){
  if(!gate(g,owner,"怃戎",seq) || !play(g,owner) || g.prompt?.kind!=="play" ||
    g.prompt.actor!==owner || g.turn.flags.includes("怃戎") || target===null || target===owner ||
    !Number.isSafeInteger(target) || g.players[target]?.life!=="alive" ||
    !g.players[owner].hand.includes(id) || !g.players[target].hand.includes(otherId))return false;
  // 矢志 affects use and response only. A revealed dodge remains a dodge.
  const attack=slash(g,id),evade=g.scenario.cards[otherId].effect.kind==="evade";
  const t=g.players[target],card=take==="hand"?null:take;
  if(!attack && evade && ((card!==null && !Object.values(t.equipment).includes(card)) ||
    !canTake(g,owner,target,true,card)))return false;
  g.turn.flags.push("怃戎");
  announce(g,"怃戎");
  emit(g,{type:"reveal",actor:owner,card:id});
  emit(g,{type:"reveal",actor:target,card:otherId});
  if(attack===evade)return "none";
  payment(g,cost(owner,"怃戎",[id]));
  if(attack){
    g.stack.push({kind:"damage",source:owner,target,damage:1,nature:"normal",spread:false});
    return "damage";
  }
  g.stack.push({kind:"take",actor:owner,target,card,obtain:true});
  return "take";
}

export function forcedShizhi(g:Trial,owner:number,id:number){
  return !!gate(g,owner,"矢志") && g.players[owner].hp===1 && g.scenario.cards[id].name==="闪";
}
export function shizhiActions(g:Trial,owner:number):Action[]{
  const q=g.prompt;
  if(!q || q.actor!==owner || g.result)return [];
  const list=legalActions(g),p=g.players[owner];
  if(!gate(g,owner,"矢志") || p.hp!==1 || q.kind==="discard" || q.kind==="pick" || q.kind==="draft")return list;
  const ids=[...p.hand,...p.storage].filter(id=>g.scenario.cards[id].effect.kind==="evade");
  const out=list.filter(a=>(a.type!=="play" && a.type!=="respond") || !!a.materials || !ids.includes(a.card));
  for(const id of ids)for(const a of declarations(g,q,id)){
    if((a.type==="play" || a.type==="respond") && a.as==="杀")out.push(a);
  }
  return out;
}
export function shizhi(g:Trial,owner:number,raw:string,a:Action|null){
  const q=g.prompt;
  if(!a || !q || !gate(g,owner,"矢志") || !restoreC(g,raw) || g.players[owner].hp!==1 ||
    q.kind==="pick" || q.kind==="discard" || q.kind==="draft")return false;
  const c=shizhiActions(g,owner).find(x=>sameAction(x,a));
  if(!c || (c.type!=="play" && c.type!=="respond") || c.as!=="杀" || c.materials ||
    g.scenario.cards[c.card].effect.kind!=="evade")return false;
  g.prompt=null;
  announce(g,"矢志");
  if(c.type==="play")commit(g,{actor:owner,target:c.target,card:c.card,extra:c.extra,as:c.as});
  else if(q.kind!=="play")answer(g,q,c);
  return true;
}
