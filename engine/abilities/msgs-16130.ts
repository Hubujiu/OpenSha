import type {Game,Player,Use} from "../model.ts";
import {discard,receive,trash} from "../movement.ts";
import {detach,draw,emit,randomIndex,remove} from "../zones.ts";
import {has} from "./loadout.ts";
import {pickPile} from "./msgs-14393.ts";
import {canTake} from "../ruleset/permissions.ts";
const v="msgs-16130-classic";
export const dengAi={versionKey:v,name:"势邓艾",hp:4,faction:"魏",gender:"男",
  skills:[v+"/sk-16132",v+"/sk-16134",v+"/sk-16133"]} as const;
function ready(g:Game,p:Player,i:0|1|2){
  const h=p?.general;
  return !!(g.scenario.identity || g.scenario.contest==="pairs") && !g.draft && !g.result &&
    p?.life==="alive" && !!h && "versionKey" in h && h.versionKey===v && has(p,dengAi.skills[i]);
}
function cue(g:Game,actor:number,i:0|1|2,branchId:string){
  const origin={versionKey:v,skillId:["sk-16132","sk-16134","sk-16133"][i],sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:["屯田","凿险","急袭"][i],...{origin}});
}
const damage=new Set(["杀","雷杀","火杀","南蛮入侵","万箭齐发","决斗","火攻","闪电"]);
export function lost16130(g:Game,p:Player,id:number){
  if(!ready(g,p,0) || !(p.hand.includes(id) || Object.values(p.equipment).includes(id)) ||
    damage.has(g.scenario.cards[id].name) || (p.strategy??0)>=(p.endurance??0))return false;
  p.strategy=(p.strategy??0)+1;
  cue(g,p.seat,0,"charge");
  return true;
}
export function grow16130(g:Game,p:Player){
  if(!ready(g,p,0) || g.turn.phase!=="prepare" || (p.strategy??0)!==(p.endurance??0) ||
    g.turn.flags.includes("tuntian/full"))return false;
  g.turn.flags.push("tuntian/full");
  p.endurance=(p.endurance??0)+1;
  cue(g,p.seat,0,"grow");draw(g,p,1);return true;
}
export function canSpend(g:Game,p:Player){
  return ready(g,p,0) && g.turn.phase==="play" && g.turn.seat===p.seat && (p.strategy??0)>0 &&
    !g.turn.flags.includes(dengAi.skills[0]);
}
function recover(g:Game,actor:number,id:number){
  remove(g.discardPile,id);receive(g,g.players[actor],id,trash);
}
export function spend16130(g:Game,actor:number,seq:number,n:number,targets:number[]|null){
  const p=g.players[actor];
  if(!targets?.length || !canSpend(g,p) || seq!==g.sequence || !Number.isSafeInteger(n) ||
    n>(p.strategy??0) || targets.length>n || new Set(targets).size!==targets.length ||
    targets.some(t=>g.players[t]?.life!=="alive"))return false;
  p.strategy=p.strategy!-n;
  g.turn.flags.push(dengAi.skills[0]);
  cue(g,actor,0,"spend");
  if(ready(g,p,1))for(const [floor,name,branch] of [[3,"无中生有","draw"],[5,"无懈可击","counter"],[7,"五谷丰登","harvest"]] as const){
    if(floor>n)break;
    const id=g.discardPile.find(i=>g.scenario.cards[i].name===name);
    if(id!=null){cue(g,actor,1,branch);recover(g,actor,id)}
  }
  const heart=(i:number)=>g.scenario.cards[i].suit==="♥";
  for(let i=0;i<g.players.length;i++){
    const t=(g.turn.seat+i)%g.players.length;
    if(!targets.includes(t))continue;
    if(pickPile(g,t,heart)==null){
      const id=g.discardPile.find(heart);
      if(id!=null)recover(g,t,id);
    }
  }
  return true;
}
const aim=(seat:number)=>"jixi/16130/"+seat;
export function track16130(g:Game,u:Use,list:number[]){
  if(!ready(g,g.players[u.actor],2) || u.judging)return;
  for(const i of list)if(i!==u.actor && !g.turn.flags.includes(aim(i)))g.turn.flags.push(aim(i));
}
function eligibleRaid(g:Game,p:Player){
  if(!ready(g,p,2) || g.turn.phase!=="end")return [];
  return g.players.filter(t=>t!==p && t.life==="alive" && g.turn.flags.includes(aim(t.seat)) &&
    (t.hand.length || t.delays.length || Object.values(t.equipment).length));
}
export function raidTargets(g:Game,p:Player){
  return g.turn.flags.includes(dengAi.skills[2])?[]:eligibleRaid(g,p);
}
const receipt=(actor:number,id:number)=>"raid-paid/"+actor+"/"+id;
export function paidTargets(g:Game,p:Player,id:number){
  return g.turn.flags.includes(receipt(p.seat,id))?eligibleRaid(g,p):[];
}
export function raidCosts(g:Game,p:Player):(number|null)[]{
  const t=g.players[g.turn.seat];
  if(!raidTargets(g,p).length || t.life!=="alive")return [];
  const pool:(number|null)[]=p===t?t.hand.slice():t.hand.length?[null]:[];
  return [...pool,...Object.values(t.equipment)].filter(id=>canTake(g,p.seat,t.seat,false,id));
}
// Lose-card effects resolve before the next target menu is built.
export function payRaid(g:Game,actor:number,seq:number,choice:number|null){
  const p=g.players[actor],t=g.players[g.turn.seat];
  if(seq!==g.sequence || !raidCosts(g,p).includes(choice))return;
  const id=choice??t.hand[randomIndex(g,t.hand.length)];
  g.turn.flags.push(dengAi.skills[2],receipt(actor,id));
  discard(g,id,detach(g,t,id));
  emit(g,{type:"discard",actor:t.seat,card:id});
  cue(g,actor,2,"raid");
  return id;
}
export function resolveRaid(g:Game,actor:number,id:number,targets:number[]){
  const token=receipt(actor,id),i=g.turn.flags.indexOf(token);
  if(i<0 || !g.turn.flags.includes(dengAi.skills[2]))return false;
  const pool=paidTargets(g,g.players[actor],id);
  if((pool.length && !targets.length) || new Set(targets).size!==targets.length ||
    targets.some(t=>!pool.includes(g.players[t])))return false;
  g.turn.flags.splice(i,1);
  if(targets.length)g.stack.push({kind:"launch",use:{actor,card:id,materials:[],as:"顺手牵羊",target:targets[0],extra:targets.slice(1)}});
  return true;
}
