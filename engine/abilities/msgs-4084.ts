import type {Game,GameEvent,Use} from "../model.ts";
import {def,draw,emit} from "../zones.ts";
import {has} from "./loadout.ts";

export const yang="msgs-4084-classic";
export const yangSkills=[{id:"sk-4085",title:"啖酪"},{id:"sk-4086",title:"鸡肋"}]
  .map(s=>({...s,key:yang+"/"+s.id}));
export const yangXiu={versionKey:yang,skillIds:yangSkills.map(s=>s.id)};
export type BanFamily="基本"|"锦囊"|"装备";
const branches={"基本":"basic","锦囊":"trick","装备":"equipment"} as const;
export function yangOwner(g:Game,actor:number,index:0|1){
  const p=g.players[actor];
  return !!g.scenario.identity && !g.draft && g.result===null && p?.life==="alive" &&
    !!p.general && "versionKey" in p.general && p.general.versionKey===yang && has(p,yangSkills[index].key);
}
function publish(g:Game,actor:number,index:0|1,branchId:string){
  const s=yangSkills[index],origin={versionKey:yang,skillId:s.id,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:s.title,...{origin}});
}

// Dispatch at 成为目标后. The original target list survives earlier cancellations.
// Match by physical payment and target, not object identity lost in JSON.
function own(u:Use,v:Use){
  return v.actor===u.actor && v.card===u.card && v.target===u.target && v.as===u.as;
}
export function mayDanlao(g:Game,actor:number,u:Use){
  return yangOwner(g,actor,0) && u.target===actor && !u.judging && def(g,u).family==="锦囊" &&
    !!u.chosen?.includes(actor) && new Set(u.chosen).size>1 &&
    g.stack.some(e=>e.kind==="target" && own(u,e.use));
}
export function danlao(g:Game,actor:number,u:Use,accept:boolean){
  if(!accept || !mayDanlao(g,actor,u))return false;
  const i=g.stack.findLastIndex(e=>e.kind==="target" && own(u,e.use));
  g.stack.splice(i,1);
  publish(g,actor,0,"base");
  draw(g,g.players[actor],1);
  return true;
}

function ban(turn:number,actor:number,family:BanFamily){
  return yangSkills[1].key+"/"+turn+"/"+actor+"/"+branches[family];
}
export function jilei(g:Game,actor:number,event:GameEvent,family:BanFamily|null){
  const mark=yangSkills[1].key+"/event/"+event.seq;
  if(!yangOwner(g,actor,1) || event.type!=="damage" || event.turn!==g.turn.number ||
    event.source==null || event.actor!==actor || g.players[event.source]?.life!=="alive" ||
    g.turn.flags.includes(mark) || !g.events.some(e=>e.type==="damage" && e.seq===event.seq &&
      e.actor===actor && e.turn===event.turn && e.source===event.source && e.amount===event.amount) ||
    (family!==null && !Object.hasOwn(branches,family)))return false;
  g.turn.flags.push(mark);
  if(family!==null){
    const key=ban(event.turn,event.source,family);
    if(!g.turn.flags.includes(key))g.turn.flags.push(key);
    publish(g,actor,1,branches[family]);
  }
  return true;
}

// Test each physical material for use, response and own discard. Taking a card
// from another seat, a virtual card without materials or equipped gear is exempt.
export function jileiBlocked(g:Game,actor:number,card:number){
  if(!g.players[actor]?.hand.includes(card))return false;
  const f=g.scenario.cards[card]?.family;
  return !!f && g.turn.flags.includes(ban(g.turn.number,actor,f==="延时"?"锦囊":f));
}
