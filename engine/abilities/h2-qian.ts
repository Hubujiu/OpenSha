import type {Game,Player,Option,GameEvent,DamageEffect} from "../model.ts";
import {has} from "./loadout.ts";
import {label,omit,targetOption,owned,discardOne} from "./jobs.ts";
import {beginCompare,compareMenu,compareTargets,seal} from "./private-compare.ts";
import {emit,pick,randomIndex} from "../zones.ts";
import {decide} from "../ruleset/permissions.ts";
import {listens,snapshot} from "../ruleset/core.ts";
import {qianHero,shixiaSkill} from "./h2-qian-binding.ts";
export type QianStep={kind:"qianCompare";actor:number}&({stage:"target";target:number}|{stage:"owner"|"peer";card:number});
export type QianWard={owner:number;source:number;opened:number};
export type QianPrevention={owner:number;source:number;turn:number;amount:number};
export type QianLoss={owner:number;turn:number;seq:number;card:number;kind:"discard"|"take";revision:number;index:number};
const exact=(g:Game,p:Player)=>g.scenario.id==="identity-pilot-1-5-"+qianHero.versionKey&&!!g.scenario.identity&&g.scenario.rulePack===undefined&&p?.general?.versionKey===qianHero.versionKey;
const bound=(g:Game,p:Player)=>exact(g,p)&&p.life==="alive"&&has(p,shixiaSkill.key)&&p.withheld!=="势吓";
export function canShixia(g:Game,p:Player){return bound(g,p)&&!g.qianCompare&&!g.turn.flags.includes(shixiaSkill.key)&&compareTargets(g,p.seat).length>0}
export function activateShixia(g:Game,p:Player){
 if(!canShixia(g,p))throw Error("Invalid 势吓 offer");
 pick(g,p.seat,"势吓 · 选择拼点角色",[...compareTargets(g,p.seat).map(target=>targetOption(g.players[target],[{kind:"qianCompare",actor:p.seat,stage:"target",target}])),omit]);
}
function chooseCard(g:Game,actor:number,stage:"owner"|"peer"){
 const q=g.qianCompare;if(!q)throw Error("Missing Qian comparison");
 const opts=compareMenu(g,q,actor).map((card):Option=>({label:label(g,card),card,steps:[{kind:"qianCompare",actor,stage,card}]}));
 if(!opts.length)throw Error("Empty Qian comparison");pick(g,actor,"势吓 · 选择拼点手牌",opts);
}
const publish=(g:Game,actor:number,branchId:"compare"|"prevent")=>emit(g,{type:"skill",actor,name:shixiaSkill.title,origin:{versionKey:qianHero.versionKey,skillId:shixiaSkill.id,sourceId:"printed",branchId}});
export function qianStep(g:Game,e:QianStep){
 if(e.stage==="target"){
   if(!canShixia(g,g.players[e.actor]))throw Error("Invalid 势吓 target");
   const q=beginCompare(g,g.revision,e.actor,e.target);if(!q)throw Error("Invalid comparison target");
   g.qianCompare=q;g.turn.flags.push(shixiaSkill.key);publish(g,e.actor,"compare");chooseCard(g,e.actor,"owner");return;
 }
 const q=g.qianCompare;if(!q||!bound(g,g.players[q.owner])||(e.stage==="owner")!==(q.first===undefined))throw Error("Wrong Qian comparison stage");
 const r=seal(g,q,g.revision,e.actor,e.card);if(!r)throw Error("Invalid Qian comparison card");
 if(r.kind==="sealed"){g.qianCompare=r.pending;chooseCard(g,q.target,"peer");return;}
 delete g.qianCompare;g.qianOutcome=r.outcome;
 if(r.outcome.winner===q.owner){
   g.qianWards=[...(g.qianWards??[]).filter(w=>w.owner!==q.owner||w.source!==q.target),{owner:q.owner,source:q.target,opened:g.turn.number}];return;
 }
 const p=g.players[q.owner],book=g.rules.rules,v=listens(book,"@discardable")?snapshot(g):null;
 const candidates=owned(p).filter(id=>!v||decide(book,v,"@discardable",q.owner,null,g.scenario.cards[id],1,0,1));
 if(candidates.length){const before=g.rng,card=candidates[randomIndex(g,candidates.length)];g.qianDiscard={owner:q.owner,card,rngBefore:before,rngAfter:g.rng};g.stack.push(discardOne(q.owner,card));}
}
export function qianPrevent(g:Game,e:DamageEffect,amount:number){
 const p=g.players[e.target];if(amount<=0||e.source===null||!exact(g,p)||p.life!=="alive"||
   !g.qianWards?.some(w=>w.owner===e.target&&w.source===e.source))return false;
 g.qianPrevented=[...g.qianPrevented??[],{owner:e.target,source:e.source,turn:g.turn.number,amount}];
 publish(g,e.target,"prevent");return true;
}
export function qianClose(g:Game){
 if(!g.qianWards?.length)return;
 const expired=g.qianWards.filter(w=>w.source===g.turn.seat&&w.opened<g.turn.number);
 if(expired.length){g.qianWards=g.qianWards.filter(w=>!expired.includes(w));g.qianExpired=[...g.qianExpired??[],...expired.map(w=>({...w,closed:g.turn.number}))];}
}
export function qianLossEvent(g:Game,e:GameEvent){
 if(e.turn!==g.turn.number)return;
 let owner:number,kind:"discard"|"take";
 if(e.type==="discard"){owner=e.actor;kind="discard";}
 else if(e.type==="take"&&!e.obtain){owner=e.target;kind="take";}
 else return;
 const p=g.players[owner];
 if(owner!==g.turn.seat||!exact(g,p)||p.life!=="alive"||e.card===null)return;
 let index=g.transfers.length-1;
 for(;index>=0;index--){
  const m=g.transfers[index];
  if(m.id===e.card&&m.dst===1&&[3+4*owner,4+4*owner,5+4*owner].includes(m.src))break;
 }
 if(index<0)return;
 if(g.qianLoss?.some(x=>x.revision===g.revision&&x.index===index))return;
 g.qianLoss=[...g.qianLoss??[],{owner,turn:e.turn,seq:e.seq,card:e.card,kind,revision:g.revision,index}];
}
