// Existing #63 Ganglie candidate, carried over unchanged in behavior so
// the Qingjian pilot is an actual version rather than legacy Xiahou Dun.
import type {Game,Player,Option} from "../model.ts";
import {has,publicName} from "../rules.ts";
import {emit,pick,randomIndex} from "../zones.ts";
import {omit,label,owned,wounds,discardOne} from "./jobs.ts";
import {printed} from "./filters.ts";
export const xia="msgs-13676-classic",ganglieKey=xia+"/sk-13702",qingjianKey=xia+"/sk-13704";
export const xiaHero={versionKey:xia,name:"谋夏侯惇",revision:39231,skills:[ganglieKey,qingjianKey]};
type Stage={stage:"offerGanglie";source:number|null;amount:number}|{stage:"ganglie";source:number|null;first:"discard"|"damage"}|
 {stage:"ganglieDiscard";source:number|null;target:number;card:number|null;follow:boolean}|{stage:"ganglieFollow";source:number;first:"discard"|"damage";black:boolean};
export type XiaStep={kind:"xiaClosing";actor:number}&Stage;
const job=(actor:number,s:Stage):XiaStep=>({kind:"xiaClosing",actor,...s});
const owns=(g:Game,p:Player)=>!!g.scenario.identity&&!g.draft&&!p.concealed&&g.result===null&&p.life==="alive"&&p.general?.versionKey===xia&&has(p,ganglieKey);
function choices(g:Game,p:Player,source:number|null,actual:number){
 if(!owns(g,p)||!Number.isSafeInteger(actual)||actual<=0)return [];
 const t=source===null?undefined:g.players[source];
 return [...(owned(p).length+(t?.life==="alive"?owned(t).length:0)?["discard" as const]:[]),...(t?.life==="alive"?["damage" as const]:[])];
}
function pub(g:Game,p:Player,branchId:string){
 if(!owns(g,p))throw Error("Invalid Ganglie owner");
 emit(g,{type:"skill",actor:p.seat,name:"刚烈",origin:{versionKey:xia,skillId:"sk-13702",sourceId:"printed",branchId}});
}
export function xiaDamage(g:Game,p:Player,source:number|null,actual:number){
 if(choices(g,p,source,actual).length)g.stack.push(job(p.seat,{stage:"offerGanglie",source,amount:actual}));
}
function discardMenu(g:Game,p:Player,source:number|null,follow:boolean){
 const opts:Option[]=[];
 for(const t of g.players.filter(t=>t.life==="alive"&&(t===p||t.seat===source))){
  const option=(card:number|null)=>opts.push({target:t.seat,card:card??undefined,label:publicName(t)+" · "+(card===null?"随机手牌":label(g,card)),
    steps:[job(p.seat,{stage:"ganglieDiscard",source,target:t.seat,card,follow})]});
  if(t===p)t.hand.forEach(option);else if(t.hand.length)option(null);
  Object.values(t.equipment).forEach(option);
 }
 if(opts.length)pick(g,p.seat,"刚烈 · 弃置",opts);
}
export function xiaStep(g:Game,e:XiaStep){
 const actor=e.actor,p=g.players[actor];if(!owns(g,p))return;
 switch(e.stage){
 case "offerGanglie":{
  const options=choices(g,p,e.source,e.amount);
  if(options.length)pick(g,p.seat,"刚烈",[...options.map(first=>({label:first==="discard"?"弃置一张牌":"造成一点伤害",steps:[job(p.seat,{stage:"ganglie",source:e.source,first})]})),omit]);break;
 }
 case "ganglie":{
  if(e.first==="discard"){discardMenu(g,p,e.source,true);break;}
  if(e.source===null||g.players[e.source].life!=="alive")break;
  pub(g,p,"damage");g.stack.push(job(actor,{stage:"ganglieFollow",source:e.source,first:"damage",black:false}),wounds(actor,e.source));break;
 }
 case "ganglieDiscard":{
  const t=g.players[e.target];if(t.life!=="alive")break;
  const card=e.card??t.hand[randomIndex(g,t.hand.length)];
  if(card===undefined||!owned(t).includes(card))throw Error("Expired Ganglie card");
  const black=["♠","♣"].includes(printed(g,t,card).suit);
  pub(g,p,"discard");if(e.follow&&e.source!==null)g.stack.push(job(actor,{stage:"ganglieFollow",source:e.source,first:"discard",black}));
  g.stack.push(discardOne(t.seat,card));break;
 }
 case "ganglieFollow":{
  const s=g.players[e.source];
  if(e.first==="discard"&&e.black&&s.life==="alive"){pub(g,p,"black-damage");g.stack.push(wounds(actor,e.source));}
  if(e.first==="damage"&&s.life==="alive"&&s.hand.length===p.hand.length){pub(g,p,"equal-discard");discardMenu(g,p,e.source,false);}break;
 }
 }
}
