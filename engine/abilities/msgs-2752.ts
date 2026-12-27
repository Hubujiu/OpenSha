import type {Game,Player} from "../model.ts";
import {isBlack} from "../cards.ts";
import {emit,randomIndex} from "../zones.ts";
import {has} from "./loadout.ts";
import {drawN,healOne} from "./jobs.ts";
import {canTake} from "../ruleset/permissions.ts";

export const xin="msgs-2752-classic",mirror=xin+"/sk-2761",insight=xin+"/sk-2765";
function owns(g:Game,p:Player,key:string){
  return !!g.scenario.identity && !g.draft && g.result===null && p?.life==="alive" && p.seat===g.turn.seat &&
    !!p.general && "versionKey" in p.general && p.general.versionKey===xin && has(p,key);
}
function publish(g:Game,actor:number,skillId:string,branchId:string){
  const origin={versionKey:xin,skillId,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:skillId==="sk-2761"?"忠鉴":"才识",...{origin}});
}
export function limitXin(p:Pick<Player,"spent">){
  return p.spent?.reduce((n,f)=>n+Number(f==="xin/plus")-Number(f==="xin/minus"),0)??0;
}
export function forbiddenXin(g:Game,actor:number,target:number|null){
  return actor===g.turn.seat && target!==null && g.turn.flags.includes(actor===target?"xin/noSelf":"xin/noOther");
}
export function canInsight(g:Game,p:Player){
  return owns(g,p,insight) && (g.turn.phase==="draw" || g.turn.phase==="play") &&
    !g.turn.skipped.includes("draw") && !g.turn.flags.includes(insight);
}
export function idea(g:Game,actor:number,seq:number,choice:"limit"|"heal"|"pass"){
  const p=g.players[actor];
  if(g.sequence!==seq || !canInsight(g,p) || choice==="heal" && p.hp>=p.maxHp ||
    !["limit","heal","pass"].includes(choice))return false;
  g.turn.flags.push(insight);
  if(choice==="pass")return true;
  publish(g,actor,"sk-2765",choice);
  if(choice==="limit"){
    p.spent=[...p.spent??[],"xin/plus"];
    g.turn.flags.push("xin/noOther");
  }else{
    g.stack.push(healOne(actor));
    g.turn.flags.push("xin/noSelf");
  }
  return true;
}
const pending=mirror+"/colour/";
export function mirrorTargets(g:Game,p:Player){
  if(!owns(g,p,mirror) || g.turn.phase!=="play" || !p.hand.length ||
    g.turn.flags.some(f=>f.startsWith(pending)) ||
    g.turn.flags.filter(f=>f===mirror).length>=(g.turn.flags.includes(mirror+"/twice")?2:1))return [];
  return g.players.filter(t=>t!==p && t.life==="alive" && t.hand.length>t.hp && t.hp>0);
}
// Hidden opposing hand slots are sampled without replacement using the
// match PRNG. Only the cards actually displayed become public.
export function compareXin(g:Game,actor:number,seq:number,card:number,target:number){
  const p=g.players[actor],t=g.players[target];
  if(seq!==g.sequence || !p?.hand.includes(card) || !mirrorTargets(g,p).includes(t))return false;
  const pool=t.hand.slice(),mine=g.scenario.cards[card];
  g.turn.flags.push(mirror);
  emit(g,{type:"reveal",actor,card});
  let colour=false,rank=false;
  for(let i=0;i<t.hand.length-t.hp;i++){
    const id=pool.splice(randomIndex(g,pool.length),1)[0],other=g.scenario.cards[id];
    emit(g,{type:"reveal",actor:target,card:id});
    colour ||= isBlack(mine)===isBlack(other);
    rank ||= mine.rank===other.rank;
  }
  if(rank){
    g.turn.flags.push(mirror+"/twice");
    publish(g,actor,"sk-2761","rank");
  }
  if(colour)g.turn.flags.push(pending+target);
  else if(!rank){
    p.spent=[...p.spent??[],"xin/minus"];
    publish(g,actor,"sk-2761","miss");
  }
  return true;
}
export function colourPending(g:Game,target:number){return g.turn.flags.includes(pending+target)}
export function colourXin(g:Game,actor:number,target:number,seq:number,card:number|null|"draw"){
  const p=g.players[actor],t=g.players[target],i=g.turn.flags.indexOf(pending+target);
  if(g.sequence!==seq || !owns(g,p,mirror) || i<0 || !t || t.life!=="alive")return false;
  if(card!=="draw" && (!canTake(g,actor,target,false,card) ||
    (card===null?!t.hand.length:!Object.values(t.equipment).includes(card) && !t.delays.some(d=>d.card===card))))return false;
  g.turn.flags.splice(i,1);
  publish(g,actor,"sk-2761",card==="draw"?"draw":"discard");
  g.stack.push(card==="draw"?drawN(actor,1):{kind:"take",actor,target,obtain:false,card});
  return true;
}
