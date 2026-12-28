import {wang,qizhi,jinqu,chargeStart,fund,qizhiTargets,qizhiInspection,jinquUse,receiveCharge,endJinqu} from "./wangji-binding.ts";
import type {Family} from "./wangji-binding.ts";
import {owns} from "./kuai-binding.ts";
import type {Window,Seat} from "./kuai-binding.ts";
import type {Game,Player,Option,Use} from "../model.ts";
import {has,publicName} from "../rules.ts";
import {def,emit,pick} from "../zones.ts";
import {drawN,discardOne,label,omit} from "./jobs.ts";

type Skill=typeof qizhi;
type Stage =
  {stage:"fund";target:number}|
  {stage:"inspect";target:number;card:number}|
  {stage:"inspectNext";targets:number[]}|
  {stage:"endDraw"};
export type WangStep={kind:"wang";actor:number}&Stage;
const job=(actor:number,s:Stage):WangStep=>({kind:"wang",actor,...s});
const row=(p:Player):Seat=>({seat:p.seat,alive:p.life==="alive",hand:p.hand,equipment:Object.values(p.equipment),delays:p.delays.map(d=>d.card)});
const rows=(g:Game)=>g.players.map(row);
function win(g:Game,p:Player,s:Skill):Window {
  return {versionKey:p.general?.versionKey??"",skills:has(p,s.key)?[s.key]:[],mode:g.scenario.identity?"identity":"other",
    owner:p.seat,actor:g.turn.seat,phase:g.turn.phase,revision:g.revision,alive:p.life==="alive"&&g.result===null,revealed:!p.concealed&&!g.draft};
}
function pub(g:Game,p:Player,s:Skill,branchId:string){
  if(!owns(win(g,p,s),s))throw Error("Invalid Wang owner");
  emit(g,{type:"skill",actor:p.seat,name:s.title,origin:{versionKey:s.versionKey,skillId:s.id,sourceId:"printed",branchId}});
}
function family(g:Game,u:Use):Family{
  switch(def(g,u).family){case "基本":return "basic";case "锦囊":return "ordinary-trick";case "装备":return "equipment";case "延时":return "delayed-trick";default:return "other";}
}
const charge=(p:Player)=>p.h4charge??chargeStart();
export function canFund(g:Game,p:Player){
  return p.general?.versionKey===wang && qizhiTargets(win(g,p,qizhi),charge(p),rows(g)).length>0;
}
export function wangMenu(g:Game,actor:number,name:string){
  if(name!==qizhi.key)return false;
  const p=g.players[actor],opts:Option[]=[];
  for(const target of qizhiTargets(win(g,p,qizhi),charge(p),rows(g)))
    opts.push({target,label:publicName(g.players[target]),steps:[job(actor,{stage:"fund",target})]});
  if(!opts.length)throw Error("Expired Wang action");
  pick(g,actor,"奇制",[...opts,omit]);return true;
}
export function wangPhase(g:Game,p:Player,phase:string){
  if(p.general?.versionKey!==wang)return;
  if(phase==="start")p.h4charge=chargeStart(charge(p).point);
  if(phase==="play")p.h4charge={...charge(p),funded:[]};
  if(phase==="end"&&endJinqu(win(g,p,jinqu),charge(p)))g.stack.push(job(p.seat,{stage:"endDraw"}));
}
// Only this pilot has a charge pool in an isolated standard identity match.
export function wangUse(g:Game,u:Use){
  const p=g.players[u.actor];
  if(p.general?.versionKey!==wang||g.turn.seat!==p.seat)return;
  const f=family(g,u);
  if(owns(win(g,p,jinqu),jinqu)){
    const next=jinquUse(win(g,p,jinqu),charge(p),f);
    p.h4charge=next.state;
    if(next.grant){
      const c=receiveCharge(next.state,2);
      if(c){p.h4charge=c;pub(g,p,jinqu,"charge");}
    }
  }
}
export function scheduleWangInspection(g:Game,u:Use,targets:readonly number[]){
  const p=g.players[u.actor];
  if(p.general?.versionKey===wang && g.turn.seat===p.seat){
    const inspection=qizhiInspection(win(g,p,qizhi),charge(p),family(g,u),rows(g),targets);
    if(inspection.length)g.stack.push(job(p.seat,{stage:"inspectNext",targets:inspection}));
  }
}
export function wangStep(g:Game,e:WangStep){
  const actor=e.actor,p=g.players[actor];
  if(p.life!=="alive"||g.result!==null)return;
  switch(e.stage){
    case "fund":{
      const c=fund(win(g,p,qizhi),charge(p),rows(g),e.target,g.revision);if(!c)throw Error("Stale funding");
      p.h4charge=c;pub(g,p,qizhi,"fund");g.stack.push(drawN(e.target,2));break;
    }
    case "endDraw":{
      const n=endJinqu(win(g,p,jinqu),charge(p));if(n){pub(g,p,jinqu,"draw");g.stack.push(drawN(actor,n));}break;
    }
    case "inspectNext":{
      if(!owns(win(g,p,qizhi),qizhi))break;
      const [target,...rest]=e.targets;if(target===undefined)break;
      if(rest.length)g.stack.push(job(actor,{stage:"inspectNext",targets:rest}));
      const t=g.players[target];if(t.life==="alive"&&t.hand.length)pick(g,actor,"奇制 · 查看手牌",t.hand.map(card=>({card,label:label(g,card),steps:[job(actor,{stage:"inspect",target,card})]})));break;
    }
    case "inspect":{
      if(e.card===undefined||!g.players[e.target].hand.includes(e.card))throw Error("Expired card");
      pub(g,p,qizhi,"discard");g.stack.push(discardOne(e.target,e.card));break;
    }
  }
}
