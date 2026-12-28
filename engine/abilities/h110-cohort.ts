import {inIdentityPool} from "../../content/identity-pool.ts";
// Native opt-in H110 cohort. No automatic choice of an opponent's hidden cards.
import type {CardId,Seat} from "../cards.ts";
import type {DamageEffect,Game,Effect,Judge,Response,Reply} from "../model.ts";
import {cohort,maDai,wuYi,benxiFlag} from "./h110-cohort-binding.ts";
import {muted,has} from "./loadout.ts";
import {distance} from "../rules.ts";
import {def,emit,pick} from "../zones.ts";
import {printed} from "./filters.ts";
function eligible(g:Game,seat:Seat,key:string,skill:string){
  const p=g.players[seat],h=p?.general,profile=cohort.find(x=>x.versionKey===key);
  return !!profile && !!p && p.life!=="dead" && !p.concealed && !muted(p) && p.withheld!==skill &&
    g.scenario.identity!==undefined && !g.draft && g.result===null && inIdentityPool(g.scenario,key) &&
    h?.versionKey===key && h.name===profile.name && "revision" in h && h.revision===profile.revision && has(p,skill);
}
function announce(g:Game,actor:Seat,versionKey:string,skillId:string,name:string){
  emit(g,{type:"skill",actor,name,origin:{versionKey,skillId,sourceId:"printed",branchId:"base"}});
}
const ambushSkill=maDai+"/sk-1540";
function ambushEligible(g:Game,h:DamageEffect){
  const a=h.source,t=h.target;
  return a!==null && a!==t && g.players[a]?.life==="alive" && eligible(g,a,maDai,ambushSkill) && g.players[t]?.life==="alive" &&
    h.slash===true && h.card!==undefined && !h.propagated && h.damage>0 && distance(g,a,t)===1 &&
    g.stack.some(x=>x.kind==="time" && x.use.actor===a && x.use.card===h.card && x.point==="使用结算结束后") &&
    (g.drawPile.length+g.discardPile.length>0);
}
export function offerAmbush(g:Game,h:DamageEffect){
  if(!ambushEligible(g,h)||g.prompt)return false;
  pick(g,h.source!,"潜袭",[
    {label:"发动潜袭",priority:2,steps:[{kind:"cohortAmbush",hit:h}]},
    {label:"放弃",steps:[{kind:"applyDamage",hit:h,ambushChecked:true}]},
  ]);
  return true;
}
export function resolveAmbush(g:Game,h:DamageEffect){
  if(!ambushEligible(g,h))throw Error("Invalid cohort ambush");
  announce(g,h.source!,maDai,"sk-1540","潜袭");
  g.stack.push({kind:"judgeStart",judge:{actor:h.source!,reason:"潜袭",ambushHit:h}});
}
export function finishAmbush(g:Game,j:Judge,revealed:CardId|null):Effect|undefined{
  if(j.reason!=="潜袭"||!j.ambushHit)return;
  const h=j.ambushHit;
  if(j.actor!==h.source || !h.slash || h.propagated || h.card===undefined)throw Error("Invalid cohort ambush judgement");
  return revealed!==null && printed(g,g.players[j.actor],revealed).suit!=="♥"?
    {kind:"loseMaxHp",target:h.target,amount:1}:{kind:"applyDamage",hit:h,ambushChecked:true};
}
const benxiSkill=wuYi+"/sk-3346";
export function benxiCount(g:Game,actor:Seat){
  return g.turn.seat===actor && eligible(g,actor,wuYi,benxiSkill)?g.turn.flags.filter(f=>f===benxiFlag).length:0;
}
export function benxiClose(g:Game,actor:Seat,cost?:CardId|readonly CardId[]){
  return g.turn.seat===actor && eligible(g,actor,wuYi,benxiSkill) &&
    g.players.every(p=>p.seat===actor || p.life==="dead" || distance(g,actor,p.seat,cost)===1);
}
export function benxiArmor(g:Game,actor:Seat,target:Seat){
  return actor!==target && g.players[target]?.life!=="dead" && benxiClose(g,actor);
}
function countUse(g:Game,actor:Seat){
  if(g.turn.seat!==actor || !eligible(g,actor,wuYi,benxiSkill))return;
  g.turn.flags.push(benxiFlag);
  announce(g,actor,wuYi,"sk-3346","奔袭");
}
export function recordBenxi(g:Game,actor:Seat){
  const e=g.events.at(-1);
  if(e?.type==="play" && e.actor===actor && e.seq===g.sequence)countUse(g,actor);
}
// Counterspell is an actual use, though the engine's generic event is "respond".
// Ordinary dodge/slash responses never qualify; this hook consumes the real counter prompt.
export function recordBenxiCounter(g:Game,q:Response,reply:Reply){
  const e=g.events.at(-1);
  if(q.kind==="counter" && q.actor===reply.actor && def(g,reply).effect.kind==="counter" &&
    e?.type==="respond" && e.actor===reply.actor && e.card===reply.card && e.as===reply.as && e.seq===g.sequence)
    countUse(g,reply.actor);
}
