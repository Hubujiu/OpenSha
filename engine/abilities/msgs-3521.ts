import { resolveEffect } from "../effects.ts";
import type { Game,Use } from "../model.ts";
import { zoneOptions } from "../use.ts";
import { def,draw,emit } from "../zones.ts";
import { muted } from "./loadout.ts";

// BWIKI 3521@38176, 3522@23556, 3523@43453. After target designation,
// not the earlier I timing. No legacy 铁骑 judgement on this version.
export const mouMachao={
  name:"谋马超",version:"经典",versionKey:"msgs-3521-classic",
  skills:{"sk-3522":"马术","sk-3523":"铁骑"},
} as const;
const printed={kind:"skill",versionKey:mouMachao.versionKey,sourceId:"printed"} as const;
const tieqi={...printed,skillId:"sk-3523"} as const;
export const cues={
  distance:{...printed,skillId:"sk-3522",branchId:"distance"},
  raid:{...tieqi,branchId:"raid"},draw:{...tieqi,branchId:"draw"},blocked:{...tieqi,branchId:"blocked"},
} as const;

type Plan="raid"|"draw";
// Private JSON continuation. Restore with the matching host Game. The
// host owns monotonic per-use IDs; a Slash may have several target hooks.
export type MaState={
  actor:number;versionKey:string;lastId:number;
  attacks:{id:number;seen:number[];noDodge:number[]}[];
  silence:{turn:number;targets:number[]};
  pending?:{id:number;target:number;attack?:Plan;defense?:Plan;loot?:true};
};
export function bindMa(key:string,actor:number):MaState{
  if(key!==mouMachao.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 谋马超");
  return {actor,versionKey:key,lastId:-1,attacks:[],silence:{turn:-1,targets:[]}};
}
function enabled(g:Game,s:MaState,name:string){
  const p=g.players[s.actor];
  return s.versionKey===mouMachao.versionKey&&p?.life==="alive"&&!p.concealed&&
    !muted(p)&&p.withheld!==name&&g.result===null;
}
// Pass distance before 马术, never an already discounted result. Queries are silent.
export function maDistance(g:Game,s:MaState,from:number,to:number,base:number){
  return from===s.actor&&from!==to&&g.players[to]?.life==="alive"&&enabled(g,s,"马术")
    ?Math.max(1,base-1):base;
}
// This is independent of 完杀 pressure. Suppress non-locked skills only,
// including outside this attack, until the current turn changes.
export function tieqiMuted(g:Game,s:MaState,seat:number,locked:boolean){
  return !locked&&s.versionKey===mouMachao.versionKey&&s.silence.turn===g.turn.number&&
    s.silence.targets.includes(seat);
}
export function tieqiNoDodge(g:Game,s:MaState,useId:number,target:number){
  return s.versionKey===mouMachao.versionKey&&g.result===null&&
    s.attacks.some(a=>a.id===useId&&a.noDodge.includes(target));
}
export function openTieqi(g:Game,s:MaState,at:number,useId:number,u:Use,accept:boolean){
  const p=g.players[s.actor],target=u.target;
  if(!enabled(g,s,"铁骑")||at!==g.revision||u.actor!==s.actor||p.pressure||s.pending||
    target===null||target===s.actor||g.players[target]?.life!=="alive"||
    !Number.isSafeInteger(useId)||useId<0||typeof accept!=="boolean")return false;
  const e=def(g,u)?.effect;
  if(e?.kind!=="attack"||e.aim!=="other")return false;
  let attack=s.attacks.find(a=>a.id===useId);
  if(!attack){
    if(useId<=s.lastId)return false;
    s.lastId=useId;
    attack={id:useId,seen:[],noDodge:[]};
    s.attacks.push(attack);
  }
  if(attack.seen.includes(target))return false;
  attack.seen.push(target);
  if(!accept)return false;
  attack.noDodge.push(target);
  if(s.silence.turn!==g.turn.number)s.silence={turn:g.turn.number,targets:[]};
  if(!s.silence.targets.includes(target))s.silence.targets.push(target);
  s.pending={id:useId,target};
  return true;
}
export function tieqiChoices(g:Game,s:MaState,viewer:number):Plan[]{
  const w=s.pending;
  if(!w||w.loot||!tieqiNoDodge(g,s,w.id,w.target))return [];
  return viewer===s.actor&&!w.attack||viewer===w.target&&!w.defense?["raid","draw"]:[];
}
export function tieqiLoot(g:Game,s:MaState,viewer:number):(number|null)[]{
  const w=s.pending;
  if(!w?.loot||viewer!==s.actor||!tieqiNoDodge(g,s,w.id,w.target))return [];
  // A random hand card is a single opaque option. Only equipment is named.
  return zoneOptions(g,s.actor,w.target,true,false).flatMap(o=>
    o.steps.flatMap(step=>step.kind==="take"?[step.card]:[]));
}
type Reveal={event?:{seq:number;visibility:"public";committed:true;
  address:typeof cues["raid"|"draw"|"blocked"]}};
// 3650@41393 谋弈: matching counter defeats the plan. The two attack
// restrictions precede the contest and remain even if the plan fails.
export function pickTieqi(g:Game,s:MaState,at:number,actor:number,plan:Plan):Reveal|undefined{
  const w=s.pending;
  if(!w||at!==g.revision||!tieqiChoices(g,s,actor).includes(plan))return;
  if(actor===s.actor)w.attack=plan;
  else w.defense=plan;
  if(!w.attack||!w.defense)return {};
  const branch=w.attack===w.defense?"blocked":w.attack;
  emit(g,{type:"skill",actor:s.actor,name:"铁骑",origin:{versionKey:s.versionKey,skillId:"sk-3523",sourceId:"printed",branchId:branch}});
  const event={seq:g.sequence,visibility:"public",committed:true,address:cues[branch]} as const;
  if(branch==="raid"){
    w.loot=true;
    if(tieqiLoot(g,s,s.actor).length)return {event};
  }
  delete s.pending;
  if(branch==="draw")draw(g,g.players[s.actor],2);
  return {event};
}
export function takeTieqi(g:Game,s:MaState,at:number,actor:number,card:number|null){
  const w=s.pending;
  if(!w||at!==g.revision||!tieqiLoot(g,s,actor).includes(card))return false;
  delete s.pending;
  resolveEffect(g,{kind:"take",actor,target:w.target,card,obtain:true});
  return true;
}
export function finishTieqi(g:Game,s:MaState,useId:number){
  const i=s.attacks.findIndex(a=>a.id===useId);
  if(s.versionKey!==mouMachao.versionKey||i<0||s.pending?.id===useId)return false;
  s.attacks.splice(i,1);
  return true;
}
