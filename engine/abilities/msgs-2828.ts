import {label,omit,targetOption} from "./jobs.ts";
import type { Suit } from "../cards.ts";
import { resolveEffect } from "../effects.ts";
import type { Game,Use } from "../model.ts";
import { discard } from "../movement.ts";
import { canTake } from "../ruleset/permissions.ts";
import { zoneOptions } from "../use.ts";
import { detach,draw,emit,pick } from "../zones.ts";
import { printed } from "./filters.ts";
import { muted } from "./loadout.ts";
import {pilotMode} from "../contest/pilot.ts";

// 2828@38309, 2829@43375. 2830@10946 is explicitly a historical
// test-server entry; 迎奉 is absent from the current classic loadout.
export const maojie={
  name:"毛玠",version:"经典",versionKey:"msgs-2828-classic",skills:{"sk-2829":"秉清"},
} as const;
const printedSkill={kind:"skill",versionKey:maojie.versionKey,sourceId:"printed",skillId:"sk-2829"} as const;
export const cues={
  draw:{...printedSkill,branchId:"draw"},discard:{...printedSkill,branchId:"discard"},
  damage:{...printedSkill,branchId:"damage"},
} as const;
export type MaoState={
  versionKey:string;actor:number;turn:number;phaseId:number;lastId:number;suits:Suit[];pending:number[];
};
export function bindMao(key:string,actor:number):MaoState{
  if(key!==maojie.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 毛玠");
  return {versionKey:key,actor,turn:-1,phaseId:-1,lastId:-1,suits:[],pending:[]};
}
function enabled(g:Game,s:MaoState){
  const p=g.players[s.actor];
  return p?.general?.versionKey===maojie.versionKey && s.versionKey===maojie.versionKey&&p?.life==="alive"&&g.result===null&&
    !p.concealed&&!muted(p)&&!p.pressure&&p.withheld!=="秉清"&&
    g.turn.phase==="play"&&!g.turn.skipped.includes("play")&&g.turn.seat===s.actor;
}
// On committed USE only, not response or settlement. Store the use ID
// rather than its current count: a nested use may add a suit before return.
export function recordBingqing(g:Game,s:MaoState,useId:number,u:Use,phaseId=g.turn.number){
  if(!enabled(g,s)||u.actor!==s.actor||u.judging||!Number.isSafeInteger(useId)||useId<=s.lastId||
    !Number.isSafeInteger(phaseId)||phaseId<0||g.turn.number===s.turn&&phaseId<s.phaseId)return false;
  if(s.turn!==g.turn.number||s.phaseId!==phaseId){
    s.turn=g.turn.number;s.phaseId=phaseId;s.suits=[];s.pending=[];
  }
  s.lastId=useId;
  const cards=u.materials??[u.card];
  if(cards.length!==1||!g.scenario.cards[cards[0]])return false;
  const suit=printed(g,g.players[s.actor],cards[0]).suit;
  if(s.suits.includes(suit))return false;
  s.suits.push(suit);
  s.pending.push(useId);
  return true;
}
type Choice={target:number;card?:number|null};
export function bingqingChoices(g:Game,s:MaoState,useId:number,viewer:number):Choice[]{
  if(viewer!==s.actor||!enabled(g,s)||s.turn!==g.turn.number||s.pending.at(-1)!==useId)return [];
  const choices:Choice[]=[];
  for(const p of g.players){
    if(p.life!=="alive")continue;
    const target=p.seat;
    switch(s.suits.length){
      case 2:choices.push({target});break;
      case 3:
        if(target===viewer)for(const card of p.hand){
          if(canTake(g,viewer,target,false,card))choices.push({target,card});
        }
        for(const option of zoneOptions(g,viewer,target,false,true)){
          const step=option.steps[0];
          if(step.kind==="take"&&(step.card!==null||target!==viewer))choices.push({target,card:step.card});
        }
        break;
      case 4:if(target!==viewer)choices.push({target});break;
    }
  }
  return choices;
}
// Host authenticates actor, calls at the matching post-resolution window,
// then resumes the native stack. Null closes the offer (also at one suit).
export function finishBingqing(g:Game,s:MaoState,at:number,useId:number,choice:Choice|null){
  if(s.versionKey!==maojie.versionKey||at!==g.revision||s.turn!==g.turn.number||
    s.pending.at(-1)!==useId)return;
  if(choice===null){s.pending.pop();return;}
  const {target,card}=choice;
  if(!bingqingChoices(g,s,useId,s.actor).some(x=>x.target===target&&x.card===card))return;
  s.pending.pop();
  const actor=s.actor,address=s.suits.length===2?cues.draw:s.suits.length===3?cues.discard:cues.damage;
  emit(g,{type:"skill",actor,name:"秉清",origin:{versionKey:maojie.versionKey,sourceId:"printed",skillId:"sk-2829",branchId:address.branchId}});
  const event={seq:g.sequence,address,committed:true,visibility:"public"} as const;
  if(card!==undefined){
    const p=g.players[target];
    if(actor===target&&card!==null&&p.hand.includes(card)){
      discard(g,card,detach(g,p,card,true,"discard"));
      emit(g,{type:"discard",actor,card});
    }else resolveEffect(g,{kind:"take",actor,target,obtain:false,card});
  }else if(address===cues.draw)draw(g,g.players[target],2);
  else g.stack.push({kind:"damage",source:actor,target,damage:1,nature:"normal",spread:false});
  return event;
}

// One stack continuation per distinct committed suit. Release it only
// after the use, including all responses and movement, has unwound.
export type BingEffect={kind:"bingqing";id:number;choice?:Choice|null};
export function markMao(g:Game,u:Use){
  if(!pilotMode(g,maojie.versionKey) || g.turn.seat!==u.actor || g.turn.phase!=="play")return;
  const s=g.mao??=bindMao(maojie.versionKey,u.actor);
  const id=s.lastId+1;
  if(recordBingqing(g,s,id,u))g.stack.push({kind:"bingqing",id});
}
function discardLabel(g:Game,actor:number,target:number,card:number){
  const p=g.players[target];
  if(actor===target && p.hand.includes(card))return "手牌 · "+label(g,card);
  if(Object.values(p.equipment).includes(card))return "装备 · "+label(g,card);
  if(p.delays.some(d=>d.card===card))return "判定 · "+label(g,card);
  throw Error("Bingqing cannot expose a private card");
}
export function offerMao(g:Game,e:BingEffect){
  const s=g.mao!;
  if(s.pending.at(-1)!==e.id)throw Error("Mismatched Bingqing use");
  if(e.choice!==undefined){
    const event=finishBingqing(g,s,g.revision,e.id,e.choice);
    if(e.choice && !event)throw Error("Invalid Bingqing target");
    return;
  }
  const choices=bingqingChoices(g,s,e.id,s.actor);
  if(!choices.length){finishBingqing(g,s,g.revision,e.id,null);return;}
  const options=choices.map(choice=>{
    const {target,card}=choice,p=g.players[target];
    // Only the owner can choose a physical hand card. Never label another
    // seat's hand, even if a later host supplies a malformed option.
    const detail=card===undefined?"":card===null?" · 随机手牌":" · "+discardLabel(g,s.actor,target,card);
    return targetOption(p,[{...e,choice}],1,(p.general?.name??target+1)+detail);
  });
  pick(g,s.actor,"秉清 · "+["","","摸两张牌","弃置一张牌","造成伤害"][s.suits.length],
    [...options,{...omit,steps:[{...e,choice:null}]}]);
}
