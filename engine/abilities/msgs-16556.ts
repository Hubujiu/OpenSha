import type { Game,Player } from "../model.ts";
import { discard,receive } from "../movement.ts";
import { answer } from "../responses.ts";
import { canDuel,responses,extraSlash,slashBudget } from "../rules.ts";
import { canGift,permissions } from "../ruleset/permissions.ts";
import { commit } from "../use.ts";
import { detach,draw,emit } from "../zones.ts";
import { forbidden } from "./filters.ts";
import { muted } from "./loadout.ts";

// Activity encounter 16556@37397. Never install the ordinary red-card
// 武圣 alias or the unrelated 界关羽 active ability on this loadout.
export const yuanGuanyu={
  versionKey:"msgs-16556-classic",name:"缘关羽",version:"经典",
  skills:{"sk-16557":"武圣","sk-16559":"义绝"},
} as const;
const printed={kind:"skill",sourceId:"printed",versionKey:yuanGuanyu.versionKey} as const;
export const yuanAddresses={
  use:{...printed,skillId:"sk-16557",branchId:"use"},
  respond:{...printed,skillId:"sk-16557",branchId:"respond"},
  forbid:{...printed,skillId:"sk-16559",branchId:"forbid"},
  spare:{...printed,skillId:"sk-16559",branchId:"spare"},
} as const;

// Private JSON continuation, paired with the host's Game at the same
// revision. Replay trusted windows and choices against the same seeded
// Game. No new legacy save reader. Never send this object to spectators.
export type YuanState={
  actor:number;versionKey:string;
  turn:number;sizes:number[];
  slashes:{seq:number;cards:number[];first:boolean;charged:boolean}[];
  lastHit:number;
  hit?:{target:number;amount:number;turn:number;gift?:number[]};
  blocked:{turn:number;seats:number[]};
  pact:{round:number;seats:number[]};
};
export function bindYuan(key:string,actor:number):YuanState{
  if(key!==yuanGuanyu.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 缘关羽");
  return {actor,versionKey:key,turn:-1,sizes:[],slashes:[],lastHit:-1,
    blocked:{turn:-1,seats:[]},pact:{round:-1,seats:[]}};
}
function ready(g:Game,s:YuanState,at:number){
  const p=g.players[s.actor];
  return at===g.revision&&s.versionKey===yuanGuanyu.versionKey&&p?.life==="alive"&&
    !p.concealed&&!muted(p)&&g.result===null;
}
function owns(p:Player,id:number){
  return p.hand.includes(id)||Object.values(p.equipment).includes(id);
}
function publish(g:Game,s:YuanState,branch:keyof typeof yuanAddresses){
  const address=yuanAddresses[branch];
  emit(g,{type:"skill",actor:s.actor,name:yuanGuanyu.skills[address.skillId]});
  return {seq:g.sequence,visibility:"public",committed:true,address} as const;
}

// Both gates survive skill loss. The second runs on EACH confirmed target,
// not at declaration: a multi-target card keeps its costs and other targets.
export function yuanBlocked(g:Game,s:YuanState,actor:number){
  return s.versionKey===yuanGuanyu.versionKey&&s.blocked.turn===g.turn.number&&s.blocked.seats.includes(actor);
}
export function yuanCancelTarget(g:Game,s:YuanState,actor:number,target:number){
  return s.versionKey===yuanGuanyu.versionKey&&s.pact.round===g.turn.round&&
    ((actor===s.actor&&s.pact.seats.includes(target))||(target===s.actor&&s.pact.seats.includes(actor)));
}

// 16557@38944. Host calls on a proposed revision; null declines only the
// conversion, leaving the original play/response window available.
export function yuanSlash(g:Game,s:YuanState,at:number,ids:readonly number[]|null,target:number|null){
  const actor=s.actor,p=g.players[actor],q=g.prompt,face=g.scenario.cards.find(c=>c.name==="杀");
  if(!ready(g,s,at)||!face||!q||q.actor!==actor||s.hit||p.pressure||p.withheld==="武圣"||
    yuanBlocked(g,s,actor)||!ids?.length||new Set(ids).size!==ids.length||ids.some(id=>!owns(p,id)))return;
  const reply={card:ids[0],materials:[...ids],as:"杀"};
  const branch=q.kind==="play"||q.kind==="borrow"?"use":"respond";
  if(permissions(g,actor)?.(branch,face,reply)===false)return;
  const before=g.turn.attacks;
  if(q.kind==="play"){
    const t=target===null?undefined:g.players[target];
    if(g.turn.seat!==actor||g.turn.phase!=="play"||g.turn.skipped.includes("play")||g.turn.flags.includes("天义败")||
        !t||t===p||!canDuel(t)||forbidden(g,p,t,face,ids))return;
    const budget=slashBudget(g,p,reply.materials);
    if(!budget.unlimited&&before>=budget.limit&&!extraSlash(g,p,face,t.seat,reply.materials))return;
    g.prompt=null;
    commit(g,{actor,target,...reply});
  }else{
    if(target!==null||(q.kind!=="duel"&&q.kind!=="borrow"&&q.kind!=="assist")||
        !responses(g,q,[reply]).length)return;
    g.prompt=null;
    answer(g,q,{...reply,type:"respond",actor,at});
  }
  if(s.turn!==g.turn.number){s.turn=g.turn.number;s.sizes=[];}
  const first=!s.sizes.includes(ids.length);
  if(first)s.sizes.push(ids.length);
  const event=publish(g,s,branch);
  s.slashes.push({seq:event.seq,cards:reply.materials,first,charged:q.kind==="play"&&g.turn.attacks>before});
  return event;
}

// After the corresponding Slash has fully settled, including on a miss.
// A quota refund requires a native usage transition before kernel wiring.
export function finishYuanSlash(g:Game,s:YuanState,seq:number){
  const w=s.slashes.at(-1);
  if(s.versionKey!==yuanGuanyu.versionKey||!w||w.seq!==seq||s.hit||
    w.cards.some(id=>g.resolving.includes(id)))return false;
  s.slashes.pop();
  if(w.first){
    if(w.charged&&s.turn===g.turn.number&&g.turn.attacks>0)g.turn.attacks--;
    if(g.players[s.actor].life==="alive")draw(g,g.players[s.actor],2);
  }
  return true;
}

// 16559@37309. Trusted hook AFTER mitigation, before HP change. Suspend
// the host hit until chooseYijue returns its remaining amount, including 0.
export function openYijue(g:Game,s:YuanState,at:number,seq:number,source:number,target:number,amount:number){
  const t=g.players[target];
  if(!ready(g,s,at)||source!==s.actor||g.players[source].withheld==="义绝"||s.hit||
    !Number.isSafeInteger(seq)||seq<=s.lastHit||!Number.isSafeInteger(amount)||amount<=0||
    t?.life!=="alive"||t.hp<=0||amount<t.hp)return false;
  s.lastHit=seq;
  s.hit={target,amount,turn:g.turn.number};
  return true;
}
export function yijueChoice(g:Game,s:YuanState,viewer:number){
  const w=s.hit;
  if(!w||s.versionKey!==yuanGuanyu.versionKey||w.turn!==g.turn.number)return;
  if(w.gift===undefined){
    if(viewer!==w.target)return;
    const p=g.players[viewer];
    return {kind:"gift",cards:[...p.hand,...Object.values(p.equipment)].filter(c=>canGift(g,viewer,c))} as const;
  }
  if(viewer===s.actor)return {kind:"decide",gift:w.gift.slice()} as const;
}

// Empty is a valid refusal. It never cancels the locked second decision.
export function giftYijue(g:Game,s:YuanState,at:number,actor:number,ids:readonly number[]){
  const w=s.hit,q=yijueChoice(g,s,actor);
  if(!w||q?.kind!=="gift"||at!==g.revision||new Set(ids).size!==ids.length||
    ids.some(id=>!q.cards.includes(id)))return false;
  w.gift=[...ids];
  for(const id of ids)receive(g,g.players[s.actor],id,detach(g,g.players[actor],id,id===ids[0]));
  return true;
}
export function chooseYijue(g:Game,s:YuanState,at:number,actor:number,branch:"forbid"|"spare"){
  const w=s.hit,p=g.players[actor];
  if(!w?.gift||at!==g.revision||yijueChoice(g,s,actor)?.kind!=="decide"||
    (branch!=="forbid"&&branch!=="spare"))return;
  delete s.hit;
  if(branch==="forbid"){
    if(s.blocked.turn!==g.turn.number)s.blocked={turn:g.turn.number,seats:[]};
    if(!s.blocked.seats.includes(w.target))s.blocked.seats.push(w.target);
    const suits=new Set(w.gift.map(id=>g.scenario.cards[id].suit));
    for(const id of p.hand.filter(id=>suits.has(g.scenario.cards[id].suit))){
      discard(g,id,detach(g,p,id,true,"discard"));
      emit(g,{type:"discard",actor,card:id});
    }
  }else{
    if(s.pact.round!==g.turn.round)s.pact={round:g.turn.round,seats:[]};
    if(!s.pact.seats.includes(w.target))s.pact.seats.push(w.target);
  }
  return {amount:branch==="forbid"?w.amount:0,event:publish(g,s,branch)};
}
