import type {Game,Player,Option} from "../model.ts";
import {isBlack} from "../cards.ts";
import {has,threatens,publicName} from "../rules.ts";
import {printed} from "./filters.ts";
import {label,omit,owned,discardOne,loseOne} from "./jobs.ts";
import {receive} from "../movement.ts";
import {detach,emit,pick} from "../zones.ts";
import {payment,cost} from "./payment.ts";
import {rule} from "../vm.ts";
import {yongdiHero,yongdiVersion,jianshuIdentity} from "./yongdi-binding.ts";
export {jianshuIdentity} from "./yongdi-binding.ts";
export const jianshuKey="间书";
export type JianshuReceipt={actor:number;left:number;right:number;gift:number;at:number;first?:number;second?:number;winner?:number;discarded:number[];losses:number[];phase:"picking"|"settling"|"done"};
export type JianshuEffect={kind:"jianshu";actor:number}&(
 {stage:"card";card:number;at:number}|{stage:"left";card:number;left:number;at:number}|{stage:"right";card:number;left:number;right:number;at:number}|
 {stage:"begin"}|{stage:"first"|"second";card:number;at:number}|{stage:"penaltyStart";remaining:number}|
 {stage:"penalty";remaining:number;card:number;at:number}|{stage:"loss";target:number}|{stage:"finish"});
function source(g:Game,p:Player){
 const h=p.general;
 return g.scenario.id===jianshuIdentity&&h?.versionKey===yongdiVersion&&h.name===yongdiHero.name&&"revision" in h&&h.revision===yongdiHero.revision&&
  h.hp===3&&h.gender==="男"&&h.faction==="魏"&&JSON.stringify(h.skills)===JSON.stringify(yongdiHero.skills);
}
function ready(g:Game,p:Player){
 return source(g,p)&&p.life==="alive"&&g.result===null&&!g.jianshuReceipt&&has(p,jianshuKey)&&!p.spent?.includes(jianshuKey)&&g.turn.seat===p.seat&&g.turn.phase==="play";
}
function rightTargets(g:Game,p:Player,left:number){
 return g.players.filter(t=>t!==p&&t.seat!==left&&t.life==="alive"&&t.hand.length&&!has(t,"谦节")&&threatens(g,t,left)).map(t=>t.seat);
}
function leftTargets(g:Game,p:Player){
 return g.players.filter(t=>t!==p&&t.life==="alive"&&!has(t,"谦节")&&rightTargets(g,p,t.seat).length).map(t=>t.seat);
}
function black(g:Game,p:Player){
 return p.hand.filter(id=>isBlack(printed(g,p,id)));
}
export function jianshuAvailable(g:Game,p:Player){
 return ready(g,p)&&black(g,p).length>0&&leftTargets(g,p).length>0;
}

export function openJianshu(g:Game,actor:number,name:string){
 if(name!==jianshuKey||g.scenario.id!==jianshuIdentity)return false;
 const p=g.players[actor];
 if(!jianshuAvailable(g,p))throw Error("Invalid Jianshu activation");
 pick(g,actor,"间书 · 选择黑色手牌",[...black(g,p).map(card=>({card,label:label(g,card),steps:[{kind:"jianshu" as const,stage:"card" as const,actor,card,at:g.revision}]})),omit]);
 return true;
}
function chooseCard(g:Game,r:JianshuReceipt,stage:"first"|"second"){
 const who=g.players[stage==="first"?r.left:r.right];
 pick(g,who.seat,"间书 · 私密拼点",who.hand.map(card=>({card,label:label(g,card),steps:[{kind:"jianshu",stage,actor:r.actor,card,at:g.revision}]})));
}
export function resolveJianshu(g:Game,e:JianshuEffect){
 const p=g.players[e.actor],r=g.jianshuReceipt;
 if(e.stage==="card"||e.stage==="left"||e.stage==="right"){
  if(!ready(g,p)||g.revision!==e.at+1||!black(g,p).includes(e.card))throw Error("Expired Jianshu offer");
  if(e.stage==="card"){
   const options:Option[]=leftTargets(g,p).map(left=>({target:left,label:publicName(g.players[left]),steps:[{kind:"jianshu",stage:"left",actor:p.seat,card:e.card,left,at:g.revision}]}));
   pick(g,p.seat,"间书 · 交给角色",[...options,omit]);return;
  }
  if(!leftTargets(g,p).includes(e.left))throw Error("Invalid Jianshu gift recipient");
  if(e.stage==="left"){
   const options:Option[]=rightTargets(g,p,e.left).map(right=>({target:right,label:publicName(g.players[right]),steps:[{kind:"jianshu",stage:"right",actor:p.seat,card:e.card,left:e.left,right,at:g.revision}]}));
   pick(g,p.seat,"间书 · 指定拼点对手",[...options,omit]);return;
  }
  if(!rightTargets(g,p,e.left).includes(e.right))throw Error("Invalid Jianshu in-range pair");
  g.jianshuReceipt={actor:p.seat,left:e.left,right:e.right,gift:e.card,at:g.revision,discarded:[],losses:[],phase:"picking"};
  p.spent=[...p.spent??[],jianshuKey];
  emit(g,{type:"skill",actor:p.seat,name:jianshuKey,origin:{versionKey:yongdiVersion,skillId:"sk-1248",sourceId:"printed",branchId:"base"}});
  g.stack.push({kind:"jianshu",actor:p.seat,stage:"begin"});
  receive(g,g.players[e.left],e.card,detach(g,p,e.card));return;
 }
 if(!r||r.actor!==e.actor||r.phase==="done")throw Error("Invalid Jianshu continuation");
 const left=g.players[r.left],right=g.players[r.right];
 if(e.stage==="begin"){
  if([left,right].some(t=>t.life!=="alive"||!t.hand.length||has(t,"谦节"))){r.phase="done";return;}
  chooseCard(g,r,"first");return;
 }
 if(e.stage==="first"||e.stage==="second"){
  const who=e.stage==="first"?left:right;
  if(r.phase!=="picking"||g.revision!==e.at+1||!who.hand.includes(e.card)||who.life!=="alive")throw Error("Expired Jianshu private selection");
  if(e.stage==="first"){if(r.first!==undefined)throw Error("Repeated first card");r.first=e.card;chooseCard(g,r,"second");return;}
  if(r.first===undefined||!left.hand.includes(r.first)||r.second!==undefined)throw Error("Invalid sealed comparison");
  r.second=e.card;r.phase="settling";
  const a=printed(g,left,r.first).rank,b=printed(g,right,e.card).rank;
  r.winner=a===b?0:(rule("rankWin",a,b)?left.seat:right.seat)+1;
  emit(g,{type:"reveal",actor:left.seat,card:r.first});emit(g,{type:"reveal",actor:right.seat,card:e.card});
  g.stack.push({kind:"jianshu",actor:r.actor,stage:"finish"});
  if(!r.winner)g.stack.push({kind:"jianshu",actor:r.actor,stage:"loss",target:right.seat},{kind:"jianshu",actor:r.actor,stage:"loss",target:left.seat});
  else {
   g.stack.push({kind:"jianshu",actor:r.actor,stage:"loss",target:r.winner===left.seat+1?right.seat:left.seat},
    {kind:"jianshu",actor:r.actor,stage:"penaltyStart",remaining:2});
  }
  payment(g,cost(left.seat,jianshuKey,[r.first]));payment(g,cost(right.seat,jianshuKey,[e.card]));return;
 }
 if(e.stage==="finish"){r.phase="done";return;}
 if(e.stage==="loss"){
  const expected=r.winner?[r.winner===left.seat+1?right.seat:left.seat]:[left.seat,right.seat];
  if(r.phase!=="settling"||!expected.includes(e.target)||r.losses.includes(e.target))throw Error("Invalid Jianshu loss entitlement");
  if(g.players[e.target].life!=="dead"){r.losses.push(e.target);g.stack.push(loseOne(e.target));}return;
 }
 if(!r.winner||r.phase!=="settling")throw Error("Invalid Jianshu winner penalty");
 const winner=g.players[r.winner-1];
 if(e.stage==="penaltyStart"){
  if(e.remaining<=0||winner.life!=="alive"||!owned(winner).length)return;
  pick(g,winner.seat,"间书 · 强制弃牌",owned(winner).map(card=>({card,label:label(g,card),steps:[{kind:"jianshu",actor:r.actor,stage:"penalty",card,remaining:e.remaining,at:g.revision}]})));
 }else{
  if(e.stage!=="penalty"||e.remaining!==2-r.discarded.length||g.revision!==e.at+1||!owned(winner).includes(e.card))
   throw Error("Expired Jianshu discard choice");
  r.discarded.push(e.card);
  g.stack.push({kind:"jianshu",actor:r.actor,stage:"penaltyStart",remaining:e.remaining-1},discardOne(winner.seat,e.card));
 }
}
export function jianshuProjection(g:Game){
 const r=g.jianshuReceipt,q=g.prompt,e=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
 if(g.scenario.id!==jianshuIdentity){if(r)throw Error("Unexpected Jianshu state");return {};}
 const step=e?.kind==="jianshu"&&q?.kind==="pick"?e:undefined;
 const menu=step&&q?.kind==="pick"?(step.stage==="card"||step.stage==="first"||step.stage==="second"||step.stage==="penalty"?q.options.flatMap(o=>o.card===undefined?[]:[o.card]):q.options.flatMap(o=>o.target===undefined?[]:[o.target])):[];
 return {jianshu:{stage:step?.stage??"",card:step&&(step.stage==="left"||step.stage==="right")?step.card+1:0,
  left:step?.stage==="right"?step.left+1:0,menu,
  receipt:r?{actor:r.actor,left:r.left,right:r.right,gift:r.gift,at:r.at,first:r.first===undefined?0:r.first+1,second:r.second===undefined?0:r.second+1,winner:r.winner??0,discarded:r.discarded.slice(),losses:r.losses.slice(),phase:r.phase}:null}};
}
