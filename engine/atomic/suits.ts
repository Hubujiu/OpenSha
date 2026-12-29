import { enqueueEffects } from "./stack.ts";
import {announceSkill,applyFlag,discardOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Player,Option} from "../model.ts";
import type {SuitProgram,Payment} from "../skill-dsl/suits.ts";
import {benefits,blockedSuit,distinctFor,distinctSuits,paymentFor,penalizeSuit,
  pickedSeat,playableHand,stopped,suitById,suits,unusedTarget} from "../skill-dsl/suit-book.ts";
import {has} from "../abilities/loadout.ts";
import {label,omit,targetOption} from "../abilities/jobs.ts";
import {canTake} from "../ruleset/permissions.ts";
import {statusChange} from "../status.ts";
import {legalActions} from "../rules.ts";
import {pick} from "../zones.ts";

export type SuitStep={kind:"suit";actor:number;program:number}&(
  {stage:"reward";option?:number}|{stage:"pay";target:number;card?:number});
export type SuitResult={program:number;actor:number;branch:string;target:number|null;card:number|null;playable:number[]};

function ready(g:Game,p:Player,a:SuitProgram){
  return !!g.scenario.identity&&!g.draft&&!g.result&&p?.life==="alive"&&g.turn.seat===p.seat&&
    p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function announce(g:Game,a:SuitProgram,actor:number,branch:string,target:number|null=null,card:number|null=null){
  if(g.suitReceipt)throw Error("Duplicate suit announcement");
  const origin={versionKey:a.versionKey,skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed" as const,branchId:branch};
  announceSkill(g,atom.announce(actor,a.title,origin));
  g.suitReceipt={program:a.id,actor,branch,target,card,playable:[],seq:g.sequence};
}
const printed=(g:Game,id:number)=>suits.indexOf(g.scenario.cards[id].suit);
export function phaseScraps(g:Game,p:Player){
  return distinctFor(p.general?.versionKey)?g.turn.scraps??[]:[];
}
export function rewardReady(g:Game,p:Player){
  const a=distinctFor(p?.general?.versionKey);
  return a&&ready(g,p,a)&&g.turn.phase==="end"&&!g.turn.skipped.includes("discard")&&
    !g.turn.flags.includes(a.key)&&distinctSuits(a,phaseScraps(g,p).map(id=>printed(g,id)))&&
    benefits(a,p.hp,p.maxHp).length?a:undefined;
}
export function finishScraps(g:Game){
  const actor=g.turn.seat,a=rewardReady(g,g.players[actor]);
  if(a)enqueueEffects(g,{kind:"suit",program:a.id,stage:"reward",actor});
}
export function chooseBenefit(g:Game,actor:number,seq:number,option:number|null){
  const p=g.players[actor],a=rewardReady(g,p);
  if(!a||option==null||seq!==g.sequence||!benefits(a,p.hp,p.maxHp).includes(option))return false;
  const [op,n,,branch]=a.options[option];
  applyFlag(g,atom.flag(a.key));
  announce(g,a,actor,branch);
  enqueueEffects(g,op==="draw"?atom.draw(actor,n):atom.heal(actor,n));
  return true;
}
export function suitForbidden(g:Game,p:Player,id:number){
  const a=paymentFor(p?.general?.versionKey);
  return !!a&&g.turn.flags.includes(blockedSuit(a,p.seat,printed(g,id)));
}
function handChoices(g:Game,target:number){
  return g.players[target].hand.filter(i=>canTake(g,target,target,false,i));
}
export function paymentTargets(g:Game,p:Player){
  const a=paymentFor(p?.general?.versionKey);
  if(!a||!ready(g,p,a)||g.turn.phase!=="play"||g.turn.flags.includes(stopped(a)))return [];
  return g.players.filter(t=>t.life==="alive"&&unusedTarget(a,g.turn.flags,p.seat,t.seat)&&handChoices(g,t.seat).length);
}
export function activePayment(g:Game,p:Player){
  const a=paymentFor(p.general?.versionKey);
  return a&&paymentTargets(g,p).length?a:undefined;
}
export function startPayment(g:Game,p:Player,name:string){
  const a=paymentFor(p.general?.versionKey);
  if(!a||a.key!==name)return false;
  const actor=p.seat,opts=paymentTargets(g,p).map(t=>targetOption(t,[
    {kind:"suit",program:a.id,actor,stage:"pay",target:t.seat}],t===p?-1:1));
  if(!opts.length)return false;
  pick(g,actor,a.title+" · "+a.select[3],[...opts,omit]);
  return true;
}
function discardFromHand(g:Game,target:number,card:number){
  discardOwned(g,target,card);
}
function blockSuit(g:Game,a:Payment,actor:number,target:number,suit:number){
  applyFlag(g,atom.flag(a.key),atom.flag(pickedSeat(a,target)),atom.flag(blockedSuit(a,actor,suit)));
}
export function paySuit(g:Game,actor:number,target:number,seq:number,card:number|null){
  const p=g.players[actor],a=paymentFor(p?.general?.versionKey);
  if(!a||seq!==g.sequence||card==null||!paymentTargets(g,p).includes(g.players[target])||
    !handChoices(g,target).includes(card))return false;
  const suit=printed(g,card),loss=penalizeSuit(a,suit);
  blockSuit(g,a,actor,target,suit);
  discardFromHand(g,target,card);
  announce(g,a,actor,loss?a.when[5]:a.prohibit[4],target,card);
  if(loss){
    statusChange(g,actor,"penalizeSuit",card);
    enqueueEffects(g,atom.loseHp(target,loss));
  }
  const plays=legalActions({...g,prompt:{kind:"play",actor}});
  const available=playableHand(p.hand,plays.flatMap(x=>x.type==="play"&&!suitForbidden(g,p,x.card)?[x.card]:[]));
  g.suitReceipt!.playable=available;
  if(!available.length)applyFlag(g,atom.flag(stopped(a)));
  return true;
}
export function runSuit(g:Game,e:SuitStep){
  const {actor}=e,p=g.players[actor],a=suitById(e.program);
  if(!p||p.life==="dead"||g.result)return;
  if(!a||a.versionKey!==p.general?.versionKey)throw Error("Foreign suit continuation");
  if(e.stage==="reward"&&a.suitRule==="distinct"){
    if(e.option!=null){
      if(!chooseBenefit(g,actor,g.sequence,e.option))throw Error("Invalid suit benefit");
    }else if(rewardReady(g,p)===a){
      const opts:Option[]=benefits(a,p.hp,p.maxHp).map(option=>({
        label:a.options[option][2],priority:a.options[option][0]==="heal"?2:1,steps:[{...e,option}]}));
      pick(g,actor,a.title,[...opts,omit]);
    }
  }else if(e.stage==="pay"&&a.suitRule==="payment"){
    if(e.card!=null){
      if(!paySuit(g,actor,e.target,g.sequence,e.card))throw Error("Invalid suit payment");
    }else{
      if(!paymentTargets(g,p).includes(g.players[e.target]))throw Error("Stale suit target");
      const opts:Option[]=handChoices(g,e.target).map(card=>({card,label:label(g,card),steps:[{...e,card}]}));
      pick(g,e.target,a.title+" · "+a.pay[3],opts);
    }
  }else throw Error("Unknown suit continuation");
}
