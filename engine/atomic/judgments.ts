import { enqueueEffects } from "./stack.ts";
import {ruleEdition} from "../../content/identity-pool.ts";
import {announceSkill,applyFlag,discardOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,GameEvent,Player,Option} from "../model.ts";
import type {JudgmentProgram,PaidJudgment,Orientation} from "../skill-dsl/judgments.ts";
import {drawJudgment,excludeSeat,familyMark,finalColor,judgmentById,orientationEvent,orientationFor,
  pendingSeat,statusGrant,statusMark,trialFor,unusedFamily,woundedSeat} from "../skill-dsl/judgment-book.ts";
import {openJudgment,finishJudgment,reserveStatus,consumeStatus} from "./judgment-ledger.ts";
import {label,omit,targetOption} from "../abilities/jobs.ts";
import {has} from "../abilities/loadout.ts";
import {printed} from "../abilities/filters.ts";
import {isBlack} from "../cards.ts";
import {statusChange} from "../status.ts";
import {def,pick} from "../zones.ts";

export type JudgmentStep={kind:"judgment";actor:number;program:number}&(
  {stage:"price";card:number}|{stage:"target";card:number;target:number;seq:number}|
  {stage:"status";seq:number}|{stage:"answer";seq:number;accept:boolean});

function ready(g:Game,p:Player,a:JudgmentProgram,rescuing=false){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&
    (p?.life==="alive"||rescuing&&p?.life==="dying"&&ruleEdition(g.scenario)===1)&&
    p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function announce(g:Game,a:JudgmentProgram,actor:number,branchId:string){
  const origin={versionKey:a.versionKey,skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed" as const,branchId};
  announceSkill(g,atom.announce(actor,a.title,origin));
}
export function recordFamily(g:Game,event:GameEvent){
  if(event.type!=="play"&&event.type!=="discard"&&!(event.type==="take"&&!event.obtain&&event.card!=null))return;
  const actor=event.type==="take"?event.target:event.actor;
  const p=g.players[actor],a=trialFor(p?.general?.versionKey);
  // A self-rescue emits play before healing the user. Record that use
  // without allowing a dying player to activate a judgment or draw.
  if(!a||actor!==g.turn.seat||!ready(g,p,a,event.type==="play"))return;
  const card=event.type==="play"?def(g,event):g.scenario.cards[event.card!];
  if(!card.family)throw Error("Unclassified played card");
  const mark=familyMark(a,card.family);
  if(!g.turn.flags.includes(mark))applyFlag(g,atom.flag(mark));
}
export function trialCosts(g:Game,p:Player){
  const a=trialFor(p?.general?.versionKey);
  return a&&ready(g,p,a)&&g.turn.phase==="play"&&g.turn.seat===p.seat?
    p.hand.filter(id=>{const f=g.scenario.cards[id].family;return !!f&&unusedFamily(a,g.turn.flags,f);}):[];
}
export function trialTargets(g:Game,a:PaidJudgment){
  return g.players.filter(t=>t.life==="alive"&&woundedSeat(a,g.turn.flags,g.turn.seat,t.seat,t.hp,t.maxHp));
}
export function activeTrial(g:Game,p:Player){
  const a=trialFor(p?.general?.versionKey);
  return a&&trialCosts(g,p).length&&trialTargets(g,a).length?a:undefined;
}
export function activateTrial(g:Game,p:Player,name:string){
  const a=activeTrial(g,p);
  if(!a||name!==a.key)return false;
  const actor=p.seat,opts=trialCosts(g,p).map((card):Option=>({label:label(g,card),card,
    steps:[{kind:"judgment",program:a.id,stage:"price",actor,card}]}));
  pick(g,actor,a.title+" · "+a.price[2],[...opts,omit]);
  return true;
}
export function payForTrial(g:Game,actor:number,seq:number,card:number,target:number){
  const p=g.players[actor],a=trialFor(p?.general?.versionKey),t=g.players[target];
  if(!a||seq!==g.sequence||!trialCosts(g,p).includes(card)||!trialTargets(g,a).includes(t)||
    g.pendingJudgment||g.turn.flags.includes(pendingSeat(a,target)))return false;
  openJudgment(g,a,actor,target,card);
  applyFlag(g,atom.flag(pendingSeat(a,target)));
  announce(g,a,actor,a.judge[3]);
  enqueueEffects(g,{kind:"judgeStart",judge:{actor:target,source:actor,reason:"paidJudgment",program:a.id}});
  discardOwned(g,p.seat,card);
  return true;
}
function turnOnFailure(g:Game,a:PaidJudgment,actor:number,card:number){
  announce(g,a,actor,a.fallback[1]);
  statusChange(g,actor,"turnOnFailure",card);
}
export function resolveTrial(g:Game,target:number,card:number,program=g.pendingJudgment?.program){
  const actor=g.turn.seat,p=g.players[actor],a=trialFor(p.general?.versionKey),t=g.players[target];
  if(!a||a.id!==program||!ready(g,p,a)||t?.life!=="alive"||!g.resolving.includes(card))return false;
  const i=g.turn.flags.indexOf(pendingSeat(a,target));
  if(i<0)return false;
  const win=finalColor(a,isBlack(printed(g,t,card))),draw=win?drawJudgment(a,t.hp,t.maxHp):0;
  finishJudgment(g,a,actor,target,card,draw);
  g.turn.flags.splice(i,1);
  if(win){
    announce(g,a,actor,a.reward[4]);
    applyFlag(g,atom.flag(excludeSeat(a,target)));
    if(draw>0)enqueueEffects(g,atom.draw(target,draw,["judgment",a.id]));
  }else turnOnFailure(g,a,actor,card);
  return true;
}

export function observeJudgment(g:Game,event:GameEvent){
  if(!g.scenario.identity||g.result!==null||g.draft)return;
  recordFamily(g,event);
  if(event.type!=="flip"&&event.type!=="link")return;
  for(const p of g.players){
    const a=orientationFor(p.general?.versionKey);
    if(!a||!ready(g,p,a)||!orientationEvent(a,event.type,event.active))continue;
    const ticket=reserveStatus(g,a,p.seat,event);
    enqueueEffects(g,{kind:"judgment",program:a.id,actor:p.seat,stage:"status",seq:ticket.seq});
  }
}
function validTicket(g:Game,p:Player,a:Orientation,seq:number){
  const t=g.statusTickets?.find(r=>r.seq===seq&&r.owner===p.seat&&r.program===a.id);
  if(!t||!ready(g,p,a)||t.turn!==g.turn.number||g.players[t.actor]?.life!=="alive"||
    g.turn.flags.includes(statusMark(a,seq))||!orientationEvent(a,t.kind,t.active))return;
  if(!g.events.some(e=>e.seq===seq&&e.turn===t.turn&&e.type===t.kind&&e.actor===t.actor&&e.active===t.active))return;
  return t;
}
export function answerStatus(g:Game,owner:number,seq:number,accept:boolean){
  const p=g.players[owner],a=orientationFor(p?.general?.versionKey);
  if(!a)return false;
  const t=validTicket(g,p,a,seq);
  if(!t)return false;
  applyFlag(g,atom.flag(statusMark(a,seq)));
  if(accept){
    announce(g,a,owner,orientationEvent(a,t.kind,t.active)!);
    enqueueEffects(g,atom.draw(t.actor,statusGrant(a,accept),["status",owner,seq]));
  }else consumeStatus(g,owner,seq,"decline");
  return true;
}
export function runJudgment(g:Game,e:JudgmentStep){
  const {actor}=e,p=g.players[actor],a=judgmentById(e.program);
  if(!a||p?.general?.versionKey!==a.versionKey)throw Error("Foreign judgment continuation");
  if(a.judgmentRule==="paid"){
    if(e.stage==="price"){
      if(!trialCosts(g,p).includes(e.card))throw Error("Invalid judgment price");
      pick(g,actor,a.title+" · "+a.choose[2],[...trialTargets(g,a).map(t=>targetOption(t,[
        {...e,stage:"target",target:t.seat,seq:g.sequence}])),omit]);
      return;
    }
    if(e.stage==="target"){
      if(!payForTrial(g,actor,e.seq,e.card,e.target))throw Error("Expired judgment target");
      return;
    }
  }else if(e.stage==="status"){
    if(!validTicket(g,p,a,e.seq)){consumeStatus(g,actor,e.seq,"expired");return;}
    pick(g,actor,a.title+" · "+a.grant[4],[
      {label:"发动",priority:1,steps:[{...e,stage:"answer",accept:true}]},
      {label:"放弃",steps:[{...e,stage:"answer",accept:false}]}]);
    return;
  }else if(e.stage==="answer"){
    if(!answerStatus(g,actor,e.seq,e.accept))throw Error("Invalid orientation answer");
    return;
  }
  throw Error("Mixed judgment continuation");
}
