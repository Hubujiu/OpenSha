import type {Game,Player,Option} from "../model.ts";
import {has} from "./loadout.ts";
import {classicZhangHero,classicShizhiActive,classicWurongScope,classicWurongKey} from "./classic-zhangni-shizhi.ts";
import {emit,pick} from "../zones.ts";
import {omit,label,targetOption,wounds} from "./jobs.ts";
import {payment,cost} from "./payment.ts";
import {zoneOptions} from "../use.ts";

export type ClassicRongStep={kind:"classicRong";actor:number;target:number;stage:"target"|"owner"|"peer"|"take";first?:number;card?:number};
const bound=(g:Game,p:Player)=>g.scenario.id===classicWurongScope&&!!g.scenario.identity&&p.general?.versionKey===classicZhangHero.versionKey&&p.life==="alive"&&has(p,classicWurongKey)&&g.turn.seat===p.seat&&g.turn.phase==="play";
const targets=(g:Game,p:Player)=>g.players.filter(t=>t!==p&&t.life==="alive"&&t.hand.length>0);
export const classicRongReady=(g:Game,p:Player)=>bound(g,p)&&p.hand.length>0&&!g.turn.flags.includes(classicWurongKey)&&targets(g,p).length>0;
export function classicRongMenu(g:Game,actor:number){
 const p=g.players[actor];if(!classicRongReady(g,p))throw Error("Invalid classic Wurong activation");
 pick(g,actor,"怃戎 · 选择角色",[...targets(g,p).map(t=>targetOption(t,[{kind:"classicRong",actor,target:t.seat,stage:"target"}])),omit]);
}
export const classicRongFace=(g:Game,p:Player,id:number)=>classicShizhiActive(g,p)&&g.scenario.cards[id].name==="闪"?"杀":g.scenario.cards[id].name;
const isSlash=(name:string)=>["杀","火杀","雷杀"].includes(name);
export function classicRongStep(g:Game,e:ClassicRongStep){
 const p=g.players[e.actor],q=g.players[e.target];
 if(!bound(g,p)||p===q||q.life!=="alive")throw Error("Invalid classic Wurong participants");
 if(e.stage==="take"){
  if(!g.turn.flags.includes(classicWurongKey))throw Error("Uncommitted Wurong");
  const opts=zoneOptions(g,p.seat,q.seat,true);if(opts.length)pick(g,p.seat,"怃戎 · 获得一张牌",opts);return;
 }
 if(!classicRongReady(g,p)||!targets(g,p).includes(q))throw Error("Invalid classic Wurong target");
 if(e.stage==="target"){
  pick(g,p.seat,"怃戎 · 暗选手牌",[...p.hand.map((card):Option=>({card,label:label(g,card)+(classicRongFace(g,p,card)!==g.scenario.cards[card].name?"（视为杀）":""),steps:[{...e,stage:"owner",card}]})),omit]);return;
 }
 if(e.stage==="owner"){
  if(e.card===undefined||!p.hand.includes(e.card))throw Error("Invalid classic Wurong first card");
  pick(g,q.seat,"怃戎 · 暗选手牌",q.hand.map((card):Option=>({card,label:label(g,card),steps:[{...e,stage:"peer",first:e.card,card}]})));return;
 }
 const {first,card}=e;
 if(first===undefined||card===undefined||first===card||!p.hand.includes(first)||!q.hand.includes(card))throw Error("Invalid classic Wurong paired reveal");
 const a=classicRongFace(g,p,first),b=classicRongFace(g,q,card);
 g.turn.flags.push(classicWurongKey);
 emit(g,{type:"skill",actor:p.seat,name:"怃戎",origin:{versionKey:classicZhangHero.versionKey,skillId:"sk-3370",sourceId:"printed",branchId:"base"}});
 emit(g,{type:"reveal",actor:p.seat,card:first,...(a!==g.scenario.cards[first].name?{as:a}:{})});
 emit(g,{type:"reveal",actor:q.seat,card,...(b!==g.scenario.cards[card].name?{as:b}:{})});
 // Both physical cards remain in hand at reveal. Only the owner pays in
 // the two effective branches; opponent's shown card is not discarded.
 const damage=isSlash(a)&&b!=="闪",take=!isSlash(a)&&b==="闪";
 if(damage||take)payment(g,{...cost(p.seat,"怃戎",[first]),equipment:false,after:[damage?wounds(p.seat,q.seat):{kind:"classicRong",actor:p.seat,target:q.seat,stage:"take"}]});
}
export function classicRongView(g:Game){
 if(g.scenario.id!==classicWurongScope)return null;
 const q=g.prompt,opts=q?.kind==="pick"?q.options:[],e=opts[0]?.steps[0];
 const stage=e?.kind==="classicRong"?e.stage:e?.kind==="take"&&q?.kind==="pick"&&q.title==="怃戎 · 获得一张牌"?"gain":"";
 if(!stage)return {enabled:true,stage:"",owner:0,target:0,first:0,menu:[] as number[]};
 if(e?.kind==="classicRong")return {enabled:true,stage:e.stage,owner:e.actor,target:e.stage==="target"?0:e.target,first:(e.first??-1)+1,menu:opts.flatMap(o=>{const x=o.steps[0];return x?.kind==="classicRong"?[x.stage==="target"?x.target:(x.card??-1)+1]:[]})};
 if(e?.kind==="take")return {enabled:true,stage:"gain",owner:e.actor,target:e.target,first:0,menu:opts.flatMap(o=>{const x=o.steps[0];return x?.kind==="take"?(x.card===null?[0]:[x.card+1]):[]})};
 throw Error("Invalid classic Wurong view");
}
