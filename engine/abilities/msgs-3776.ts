import type {Game,Player,DamageEffect} from "../model.ts";
import {attached,move,receive,table} from "../movement.ts";
import {detach,emit} from "../zones.ts";
import {has} from "./loadout.ts";

export const du="msgs-3776-classic";
export const duJi={versionKey:du,name:"杜畿",hp:3,gender:"男",faction:"魏",
  skills:[du+"/sk-3777",du+"/sk-3778"]} as const;
type Rewards=Game & {duReward?:{owner:number;holder:number;cards:readonly number[]}};
function ready(g:Game,p:Player,i:0|1){
  const h=p?.general;
  return !!g.scenario.identity && !g.draft && !g.result && p?.life==="alive" && !!h &&
    "versionKey" in h && h.versionKey===du && has(p,duJi.skills[i]);
}
function announce(g:Game,actor:number,i:0|1,branchId:string){
  const origin={versionKey:du,skillId:i?"sk-3778":"sk-3777",sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:i?"应势":"安东",...{origin}});
}
function hearts(g:Game,ids:number[]){return ids.filter(i=>g.scenario.cards[i].suit==="♥")}
export function canAndong(g:Game,e:DamageEffect){
  return e.source!=null && e.source!==e.target && e.damage>0 &&
    g.players[e.source]?.life==="alive" && ready(g,g.players[e.target],0);
}
// The attacker chooses the branch. Only Du Ji sees the private preview.
// A declined offer is handled by resuming the original hit unchanged.
export function preview3776(g:Game,e:DamageEffect,viewer:number){
  return viewer===e.target && canAndong(g,e)?g.players[e.source!].hand.slice():[];
}
export function andong(g:Game,e:DamageEffect,actor:number,seq:number,choice:"prevent"|"inspect"|null){
  if(actor!==e.source || seq!==g.sequence || !canAndong(g,e) || (choice!=="prevent" && choice!=="inspect"))return false;
  const p=g.players[actor],t=g.players[e.target];
  announce(g,t.seat,0,choice);
  if(choice==="prevent"){
    const key="andong/"+actor;
    if(!g.turn.flags.includes(key))g.turn.flags.push(key);
  }else{
    for(const id of hearts(g,p.hand))receive(g,t,id,detach(g,p,id));
  }
  return true;
}
export function heartExempt(g:Game,actor:number,id:number){
  return g.turn.flags.includes("andong/"+actor) && g.players[actor]?.hand.includes(id) && g.scenario.cards[id].suit==="♥";
}
export function bountyCards(g:Rewards,actor:number){
  const p=g.players[actor];
  if(!ready(g,p,1) || actor!==g.turn.seat || g.turn.phase!=="play" || g.duReward ||
    g.turn.flags.includes(duJi.skills[1]))return [];
  return hearts(g,[...p.hand,...Object.values(p.equipment)]);
}
// The host offers this once at the start of the play phase. Store each
// physical card through the table, never as a playable hand/treasure card.
export function post3776(g:Rewards,actor:number,seq:number,target:number|null){
  if(seq!==g.sequence || target==null || target===actor || g.players[target]?.life!=="alive")return false;
  const cards=bountyCards(g,actor),p=g.players[actor],t=g.players[target];
  if(!cards.length)return false;
  g.turn.flags.push(duJi.skills[1]);
  g.duReward={owner:actor,holder:target,cards};
  announce(g,actor,1,"post");
  for(const id of cards){
    move(g,id,detach(g,p,id,id===cards[0]),table);
    move(g,id,table,attached(target));
    t.escrow=[...t.escrow??[],id];
    emit(g,{type:"reveal",actor:target,card:id});
  }
  return true;
}
export function claimable(g:Rewards,e:DamageEffect){
  const b=g.duReward;
  if(!b || !e.slash || e.damage<=0 || e.source==null || g.players[e.source]?.life!=="alive" ||
    e.target!==b.holder || g.players[b.holder].life!=="alive" || !ready(g,g.players[b.owner],1))return [];
  return b.cards.filter(i=>g.players[b.holder].escrow?.includes(i));
}
function collect(g:Rewards,t:Player,p:Player,id:number){
  if(!t.escrow?.includes(id))throw Error("Missing escrow deposit");
  t.escrow=t.escrow.filter(c=>c!==id);
  move(g,id,attached(t.seat),table);
  receive(g,p,id,table);
}
export function claim3776(g:Rewards,e:DamageEffect,seq:number,actor:number,id:number|null){
  if(seq!==g.sequence || actor!==e.source || id==null || !claimable(g,e).includes(id))return false;
  const b=g.duReward!,cards=b.cards.filter(i=>i!==id);
  if(cards.length)g.duReward={...b,cards};
  else delete g.duReward;
  announce(g,b.owner,1,"claim");
  collect(g,g.players[b.holder],g.players[actor],id);
  return true;
}
export function recover3776(g:Rewards,t:Player){
  const b=g.duReward;
  if(!b || t.life!=="dead" || b.holder!==t.seat)return false;
  if(!ready(g,g.players[b.owner],1)){delete g.duReward;return false}
  const cards=b.cards.filter(i=>t.escrow?.includes(i));
  delete g.duReward;
  if(!cards.length)return false;
  announce(g,b.owner,1,"recover");
  for(const i of cards)collect(g,t,g.players[b.owner],i);
  return true;
}
