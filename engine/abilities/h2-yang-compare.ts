import {inIdentityPool} from "../../content/identity-pool.ts";
import type {Game,Player,Option} from "../model.ts";
import {pick,emit} from "../zones.ts";
import {has} from "./loadout.ts";
import {label,omit,targetOption,wounds} from "./jobs.ts";
import {beginCompare,compareMenu,compareTargets,seal} from "./private-compare.ts";
import {hannanSkill,yangHero} from "./h2-yang-binding.ts";
export type CompareStep={kind:"privateCompare";actor:number}&({stage:"target";target:number}|{stage:"owner"|"peer";card:number});
function boundYang(g:Game,p:Player){return inIdentityPool(g.scenario,yangHero.versionKey)&&!!g.scenario.identity&&
  p.general?.versionKey===yangHero.versionKey&&has(p,hannanSkill.key)&&p.withheld!=="扞难"}
export function canHannan(g:Game,p:Player){return boundYang(g,p)&&!g.privateCompare&&!g.turn.flags.includes(hannanSkill.key)&&compareTargets(g,p.seat).length>0}
export function activateHannan(g:Game,p:Player){
  if(!canHannan(g,p))throw Error("Invalid 扞难 offer");
  pick(g,p.seat,"扞难 · 选择拼点角色",[...compareTargets(g,p.seat).map(target=>targetOption(g.players[target],[{kind:"privateCompare",actor:p.seat,stage:"target",target}])),omit]);
}
function chooseCard(g:Game,actor:number,stage:"owner"|"peer"){
  const q=g.privateCompare;if(!q)throw Error("Missing private comparison");
  const opts=compareMenu(g,q,actor).map((card):Option=>({label:label(g,card),card,steps:[{kind:"privateCompare",actor,stage,card}]}));
  if(!opts.length)throw Error("Empty private comparison");
  pick(g,actor,"扞难 · 选择拼点手牌",opts);
}
export function compareStep(g:Game,e:CompareStep){
  if(e.stage==="target"){
    if(!canHannan(g,g.players[e.actor]))throw Error("Invalid 扞难 target");
    const q=beginCompare(g,g.revision,e.actor,e.target);if(!q)throw Error("Invalid comparison target");
    g.privateCompare=q;g.turn.flags.push(hannanSkill.key);
    emit(g,{type:"skill",actor:e.actor,name:hannanSkill.title,origin:{versionKey:yangHero.versionKey,skillId:hannanSkill.id,sourceId:"printed",branchId:"challenge"}});
    chooseCard(g,e.actor,"owner");return;
  }
  const q=g.privateCompare;if(!q||!boundYang(g,g.players[q.owner])||(e.stage==="owner")!==(q.first===undefined))throw Error("Wrong comparison stage");
  const r=seal(g,q,g.revision,e.actor,e.card);if(!r)throw Error("Invalid comparison hand");
  if(r.kind==="sealed"){g.privateCompare=r.pending;chooseCard(g,q.target,"peer");return;}
  delete g.privateCompare;
  g.compareOutcome=r.outcome;
  if(r.outcome.winner!==null&&r.outcome.loser!==null)g.stack.push(wounds(r.outcome.winner,r.outcome.loser));
}
