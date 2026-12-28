import type {Game,Player,Action} from "../model.ts";
import {has,muted} from "./loadout.ts";
import {label,targetOption} from "./jobs.ts";
import {pick,emit} from "../zones.ts";
import {jieDaiHero,jieDaiRide,jieDaiAmbush} from "./h2-jie-dai-binding.ts";
import {bindDai,openQianxi,qianxiCosts,payQianxi,qianxiTargets,chooseQianxi,qianxiAllowed} from "./msgs-1556.ts";
export type JieDaiStep={kind:"jieDai";actor:number}&({stage:"offer";accept:boolean}|{stage:"pay";card:number}|{stage:"target";target:number});
const scope=(g:Game)=>!!g.scenario.identity&&g.scenario.rulePack===undefined&&g.scenario.id==="identity-pilot-1-5-"+jieDaiHero.versionKey;
const exact=(g:Game,p:Player)=>scope(g)&&p?.general?.versionKey===jieDaiHero.versionKey;
export const jieDaiDistance=(g:Game,p:Player,d:number)=>exact(g,p)&&p.life==="alive"&&!p.concealed&&!muted(p)&&p.withheld!=="马术"&&p.general?.skills.includes(jieDaiRide.key)?Math.max(1,d-1):d;
const ready=(g:Game,p:Player)=>exact(g,p)&&has(p,jieDaiAmbush.key)&&p.life==="alive"&&g.result===null&&g.turn.seat===p.seat&&g.turn.phase==="prepare"&&!g.turn.skipped.includes("prepare");
const publish=(g:Game,p:Player,id:"ride"|"ambush")=>{const skill=id==="ride"?jieDaiRide:jieDaiAmbush;emit(g,{type:"skill",actor:p.seat,name:skill.title,origin:{versionKey:skill.versionKey,skillId:skill.id,sourceId:"printed",branchId:id}})};
export function jieDaiOpening(g:Game){if(!scope(g))return;for(const p of g.players)if(exact(g,p)&&p.general?.skills.includes(jieDaiRide.key))publish(g,p,"ride");}
export function resetJieDai(g:Game){delete g.jieDai;delete g.jieDaiPaid;}
export function offerJieDai(g:Game,p:Player){if(!ready(g,p)||g.jieDai?.phase===g.turn.number)return;
 const step=(accept:boolean):JieDaiStep=>({kind:"jieDai",actor:p.seat,stage:"offer",accept});
 pick(g,p.seat,"潜袭 · 摸一弃一",[{
 label:"发动",steps:[step(true)]},{label:"放弃",steps:[step(false)]}]);}
export function jieDaiStep(g:Game,e:JieDaiStep){
 const p=g.players[e.actor];if(!ready(g,p))throw Error("Expired exact 界马岱 潜袭");
 if(e.stage==="offer"){
  if(g.jieDai?.phase===g.turn.number)throw Error("Repeated 潜袭");
  const s=g.jieDai=bindDai(jieDaiHero.versionKey,e.actor),cue=openQianxi(g,s,g.revision,e.accept);
  if(!e.accept)return;
  if(!cue)throw Error("Wrong 潜袭 authorization");publish(g,p,"ambush");
  const cards=qianxiCosts(g,s,e.actor);if(!cards.length)return;
  pick(g,e.actor,"潜袭 · 弃置一张牌",cards.map(card=>({label:label(g,card),card,steps:[{kind:"jieDai",actor:e.actor,stage:"pay",card}]})));return;
 }
 const s=g.jieDai;if(!s||s.actor!==e.actor)throw Error("Missing 潜袭 ticket");
 if(e.stage==="pay"){
  if(!payQianxi(g,s,g.revision,e.actor,e.card))throw Error("Invalid 潜袭 payment "+JSON.stringify({stage:e.stage,actor:e.actor,card:e.card,turn:g.turn.number,phase:g.turn.phase,seat:g.turn.seat,ready:ready(g,p),state:s,costs:qianxiCosts(g,s,e.actor)}));
  g.jieDaiPaid=e.card;const targets=qianxiTargets(g,s,true);
  if(!targets.length){if(!chooseQianxi(g,s,g.revision,e.actor,null,true))throw Error("Invalid empty 潜袭 target");delete g.jieDaiPaid;return;}
  pick(g,e.actor,"潜袭 · 选择距离一角色",targets.map(target=>targetOption(g.players[target],[{kind:"jieDai",actor:e.actor,stage:"target",target}])));return;
 }
 if(!chooseQianxi(g,s,g.revision,e.actor,e.target,true))throw Error("Invalid 潜袭 target");delete g.jieDaiPaid;
}
export function jieDaiAllowed(g:Game,a:Action){return !scope(g)||!g.jieDai||qianxiAllowed(g,g.jieDai,a);}
