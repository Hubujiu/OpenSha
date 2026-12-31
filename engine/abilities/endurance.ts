import {accountOwner} from "./training.ts";
import {trainingDecisions as book,decisionFor,exchangeFlag,playName,rescueKey,tactic} from "./decisions.ts";
import type {EnduranceDecision,Tactic} from "./decisions.ts";
export type {EnduranceDecision} from "./decisions.ts";
import { enqueueEffects } from "../atomic/stack.ts";
import {applyFlag} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { CardId,Seat } from "../cards.ts";
import type { Effect,Game,Judge,Option,Player } from "../model.ts";
import { pick } from "../zones.ts";
import { has } from "./loadout.ts";
import { retrialCards,spent,spendOnce } from "./filters.ts";
import { announce,drawN,job,label,omit,others,owned,targetOption } from "./jobs.ts";
import { cost } from "./payment.ts";

type Triggered=Exclude<EnduranceDecision,Tactic<"exchange"|"retrial">["key"]>;
export type Endurance={kind:"endurance";actor:Seat} & (
  {name:typeof book.unlock.key|Triggered|"解禁"} |
  {name:Tactic<"exchange">["key"];cards:CardId[]} |
  {name:"发动";skill:EnduranceDecision}
);

const ready=(p:Player)=>p.life==="alive" && has(p,book.grant) && (p.endurance??0)>0;
const commit=(actor:Seat,skill:EnduranceDecision):Endurance=>({kind:"endurance",actor,name:"发动",skill});

function react(g:Game,actor:Seat,when:"afterTrick"|"afterWound"|"endAfterKill"){
  for(const action of book.actions)if(action.when===when)
    enqueueEffects(g,{kind:"endurance",actor,name:action.key});
}

export function offerInsight(g:Game,actor:Seat){
  react(g,actor,"afterTrick");
}

function gain(g:Game,p:Player,n:number){
  if(p.life!=="alive" || !has(p,book.mark))return;
  p.endurance=(p.endurance??0)+n;
  announce(g,p.seat,book.mark);
}

// A hand-limit command represents one actual discard. Never credit a
// payment, a recast or an arbitrary loss of a card in another phase.
export function creditDiscard(g:Game,p:Player){
  if(g.turn.seat===p.seat && g.turn.phase==="discard")gain(g,p,1);
}

// A multi-point hit earns one mark per point but one exile window. Wait
// for rescue and all replacement effects before either of them is offered.
export function creditWound(g:Game,p:Player,n:number){
  gain(g,p,n);
  if(ready(p))react(g,p.seat,"afterWound");
}

export function tactics(g:Game,p:Player,out:string[]){
  if(!ready(p))return;
  for(const row of book.actions)if(row.when==="play" && (p.endurance??0)>=row.price){
    const legal=row.op==="exchange"?owned(p).length>0&&!g.turn.flags.includes(exchangeFlag):!p.finalBlow;
    if(legal)out.push(playName(row.key));
  }
}

export function startTactic(g:Game,actor:Seat,name:string){
  const row=book.actions.find(a=>a.when==="play"&&playName(a.key)===name);
  if(row?.when!=="play")return false;
  if(row.op==="exchange")enqueueEffects(g,{kind:"endurance",name:row.key,actor,cards:[]});
  else enqueueEffects(g,{kind:"endurance",name:row.key,actor});
  return true;
}

export function offerRetrial(g:Game,p:Player,judge:Judge,revealed:CardId,seats:Seat[]){
  if(!ready(p))return false;
  const actor=p.seat,ids=retrialCards(g,p,[...owned(p),...p.storage]);
  if(!ids.length)return false;
  const next:Effect={kind:"replaceJudge",judge,revealed,seats};
  const {key}=tactic("retrial"),name=playName(key);
  const opts=ids.map((card):Option=>({
    card,label:label(g,card),steps:[commit(actor,key),{kind:"swapJudge",actor,card,old:revealed,name},{...next,revealed:card}],
  }));
  pick(g,actor,name+" · "+label(g,revealed),[...opts,{label:"不改判",priority:1,steps:[next]}]);
  return true;
}

// The release sits below the entire rescue, including self-rescue and
// death effects. A nested dying window may temporarily add another lock.
export function sealRescue(g:Game,patient:Player){
  const owner=g.players[g.turn.seat];
  if(!owner.finalBlow || !has(owner,rescueKey) || owner.life==="dead")return;
  for(const p of g.players)if(p!==owner && p!==patient)p.pressure=(p.pressure??0)+1;
  enqueueEffects(g,{kind:"endurance",actor:patient.seat,name:"解禁"});
}

export function creditDeath(g:Game,victim:Player,source:Seat|null){
  const killer=source==null?undefined:g.players[source];
  if(accountOwner(g,victim,"endurance")){
    delete victim.endurance;
    delete victim.finalBlow;
    delete g.turn.slain;
  }else if(killer && accountOwner(g,killer,"endurance") && killer.life==="alive"){
    if(killer.silenced){
      delete killer.endurance;
      delete killer.finalBlow;
      delete g.turn.slain;
    }else g.turn.slain??=victim.seat;
  }
}

// Below all end-of-turn effects, above the next normal or queued turn.
// Looking up the holder now does not require it to be their turn.
export function planPursuit(g:Game){
  const p=g.players.find(p=>accountOwner(g,p,"endurance") && p.life!=="dead" && !p.silenced);
  if(p)react(g,p.seat,"endAfterKill");
}

function pursue(g:Game,p:Player){
  return p.life==="alive" && has(p,tactic("extraTurn").key) && g.turn.slain!=null &&
    g.players[g.turn.slain].life==="dead" && g.players.some(t=>t.team!==p.team && t.life!=="dead");
}

function decide(g:Game,p:Player,skill:EnduranceDecision){
  if(g.enduranceUse)throw Error("Duplicate strategic decision");
  const choice=decisionFor(skill);
  if(choice.op==="extraTurn"){
    if(!pursue(g,p))throw Error("Uncredited extra turn");
    enqueueEffects(g,atom.extraTurn(p.seat));
  }else{
    if(!ready(p)||p.endurance!<choice.price)throw Error("Unpaid endurance");
    if(choice.when==="play"){
      if(g.turn.seat!==p.seat || g.turn.phase!=="play" ||
          (choice.op==="exchange"?g.turn.flags.includes(exchangeFlag):p.finalBlow))throw Error("Unavailable endurance");
      if(choice.op==="exchange")applyFlag(g,atom.flag(exchangeFlag));
      else p.finalBlow=true;
    }
    p.endurance=p.endurance!-choice.price;
  }
  // The transfer itself announces a physical rejudgement.
  if(choice.announce!=="transfer")
    announce(g,p.seat,choice.announce==="printed"?choice.key:playName(choice.key));
  g.enduranceUse=choice.key;
}

export function endurance(g:Game,e:Endurance){
  const {actor,name}=e,p=g.players[actor];
  if(e.name==="解禁"){
    for(const q of g.players)if(q!==p && q.seat!==g.turn.seat && q.pressure){
      q.pressure--;
      if(!q.pressure)delete q.pressure;
    }
    return;
  }
  if(e.name==="发动"){decide(g,p,e.skill);return}
  if(p.life!=="alive")return;
  if(e.name===book.unlock.key){
    if(!has(p,e.name) || spent(p,name) || (p.endurance??0)<book.unlock.threshold)return;
    spendOnce(p,name);
    announce(g,actor,name);
    enqueueEffects(g,atom.loseMaxHp(actor,book.unlock.loss));
    return;
  }
  const action=decisionFor(e.name);
  if(action.op==="extraTurn"){
    if(pursue(g,p))pick(g,actor,name,[{label:"进行额外回合",priority:2,steps:[commit(actor,action.key)]},omit]);
    return;
  }
  if(!ready(p))return;
  const title=playName(action.key);
  switch(action.op){
    case "exchange":{
      if(!("cards" in e))throw Error("Missing exchange selection");
      const cards=e.cards;
      const opts=owned(p).filter(c=>!cards.includes(c)).map((card):Option=>({
        card,label:label(g,card),priority:g.scenario.cards[card].name==="桃"?0:1,
        steps:[{...e,cards:[...cards,card]}],
      }));
      if(cards.length){
        const all=p.hand.length>0 && p.hand.every(c=>cards.includes(c));
        const n=cards.length+(all?action.allHandBonus:0);
        opts.push({label:"弃"+cards.length+"张，摸"+n+"张",priority:2,
          steps:[commit(actor,action.key),cost(actor,title,cards),drawN(actor,n)]});
      }
      pick(g,actor,title,[...opts,omit]);
      break;
    }
    case "suppressRescue":
      pick(g,actor,title,[{label:"本回合获得"+action.key,priority:1,steps:[commit(actor,action.key)]},omit]);
      break;
    case "drawAndTurn":{
      const opts=others(g,p).map(t=>targetOption(t,[
        commit(actor,action.key),drawN(t.seat,p.maxHp-p.hp),job(t.seat,"翻面"),
      ],(p.team===t.team)===t.faceDown?2:-1));
      if(opts.length)pick(g,actor,title,[...opts,omit]);
      break;
    }
    case "retrial":throw Error("Retrial needs a judgement");
    case "insight":
      pick(g,actor,title,[{label:"摸一张",priority:1,steps:[commit(actor,action.key),{kind:"insight",actor}]},omit]);
      break;
  }
}
