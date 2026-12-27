import type { CardId,Seat } from "../cards.ts";
import type { Effect,Game,Judge,Option,Player } from "../model.ts";
import { pick } from "../zones.ts";
import { permissions } from "../ruleset/permissions.ts";
import { has } from "./loadout.ts";
import { spent,spendOnce } from "./filters.ts";
import { announce,drawN,job,label,omit,others,owned,targetOption } from "./jobs.ts";
import { cost } from "./payment.ts";

export const strategist="司马懿·神";
export type EnduranceDecision="鬼才"|"放逐"|"集智"|"制衡"|"完杀"|"连破";
export type Endurance={kind:"endurance";actor:Seat} & (
  {name:"拜印"|"连破"|"放逐"|"集智"|"完杀"|"解禁"} |
  {name:"制衡";cards:CardId[]} |
  {name:"发动";skill:EnduranceDecision}
);

const ready=(p:Player)=>p.life==="alive" && has(p,"极略") && (p.endurance??0)>0;
const playName=(skill:string)=>"极略 · "+skill;
const commit=(actor:Seat,skill:EnduranceDecision):Endurance=>({kind:"endurance",actor,name:"发动",skill});

function gain(g:Game,p:Player,n:number){
  if(p.life!=="alive" || !has(p,"忍戒"))return;
  p.endurance=(p.endurance??0)+n;
  announce(g,p.seat,"忍戒");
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
  if(ready(p))g.stack.push({kind:"endurance",actor:p.seat,name:"放逐"});
}

export function tactics(g:Game,p:Player,out:string[]){
  if(!ready(p))return;
  if(owned(p).length && !g.turn.flags.includes(playName("制衡")))out.push(playName("制衡"));
  if(!p.finalBlow)out.push(playName("完杀"));
}

export function offerRetrial(g:Game,p:Player,judge:Judge,revealed:CardId,seats:Seat[]){
  if(!ready(p))return false;
  const actor=p.seat,permit=permissions(g,actor);
  const ids=[...owned(p),...p.storage].filter(card=>
    !(g.turn.lockedHand===actor && p.hand.includes(card)) &&
    (!permit || permit("respond",g.scenario.cards[card],{card})));
  if(!ids.length)return false;
  const next:Effect={kind:"replaceJudge",judge,revealed,seats};
  const name=playName("鬼才");
  const opts=ids.map((card):Option=>({
    card,label:label(g,card),steps:[commit(actor,"鬼才"),{kind:"swapJudge",actor,card,old:revealed,name},{...next,revealed:card}],
  }));
  pick(g,actor,name+" · "+label(g,revealed),[...opts,{label:"不改判",priority:1,steps:[next]}]);
  return true;
}

// The release sits below the entire rescue, including self-rescue and
// death effects. A nested dying window may temporarily add another lock.
export function sealRescue(g:Game,patient:Player){
  const owner=g.players[g.turn.seat];
  if(!owner.finalBlow || !has(owner,"完杀") || owner.life==="dead")return;
  for(const p of g.players)if(p!==owner && p!==patient)p.pressure=(p.pressure??0)+1;
  g.stack.push({kind:"endurance",actor:patient.seat,name:"解禁"});
}

export function creditDeath(g:Game,victim:Player,source:Seat|null){
  const killer=source==null?undefined:g.players[source];
  if(victim.general?.name===strategist){
    delete victim.endurance;
    delete victim.finalBlow;
    delete g.turn.slain;
  }else if(killer?.general?.name===strategist && killer.life==="alive"){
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
  const p=g.players.find(p=>p.general?.name===strategist && p.life!=="dead" && !p.silenced);
  if(p)g.stack.push({kind:"endurance",actor:p.seat,name:"连破"});
}

function pursue(g:Game,p:Player){
  return p.life==="alive" && has(p,"连破") && g.turn.slain!=null &&
    g.players[g.turn.slain].life==="dead" && g.players.some(t=>t.team!==p.team && t.life!=="dead");
}

function decide(g:Game,p:Player,skill:EnduranceDecision){
  if(g.enduranceUse)throw Error("Duplicate strategic decision");
  if(skill==="连破"){
    if(!pursue(g,p))throw Error("Uncredited extra turn");
    g.stack.push({kind:"extraTurn",target:p.seat});
    announce(g,p.seat,skill);
  }else{
    if(!ready(p))throw Error("Unpaid endurance");
    if(skill==="制衡" || skill==="完杀"){
      if(g.turn.seat!==p.seat || g.turn.phase!=="play" ||
          (skill==="制衡"?g.turn.flags.includes(playName(skill)):p.finalBlow))throw Error("Unavailable endurance");
      if(skill==="制衡")g.turn.flags.push(playName(skill));
      else p.finalBlow=true;
    }
    p.endurance=p.endurance!-1;
    // The physical rejudgement already announces its own skill.
    if(skill!=="鬼才")announce(g,p.seat,playName(skill));
  }
  g.enduranceUse=skill;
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
  if(e.name==="拜印"){
    if(!has(p,name) || spent(p,name) || (p.endurance??0)<4)return;
    spendOnce(p,name);
    announce(g,actor,name);
    g.stack.push({kind:"loseMaxHp",target:actor,amount:1});
    return;
  }
  if(e.name==="连破"){
    if(pursue(g,p))pick(g,actor,name,[{label:"进行额外回合",priority:2,steps:[commit(actor,"连破")]},omit]);
    return;
  }
  if(!ready(p))return;
  const title=playName(name);
  switch(e.name){
    case "制衡":{
      const cards=e.cards;
      const opts=owned(p).filter(c=>!cards.includes(c)).map((card):Option=>({
        card,label:label(g,card),priority:g.scenario.cards[card].name==="桃"?0:1,
        steps:[{...e,cards:[...cards,card]}],
      }));
      if(cards.length){
        const all=p.hand.length>0 && p.hand.every(c=>cards.includes(c));
        const n=cards.length+Number(all);
        opts.push({label:"弃"+cards.length+"张，摸"+n+"张",priority:2,
          steps:[commit(actor,"制衡"),cost(actor,title,cards),drawN(actor,n)]});
      }
      pick(g,actor,title,[...opts,omit]);
      break;
    }
    case "完杀":
      pick(g,actor,title,[{label:"本回合获得完杀",priority:1,steps:[commit(actor,"完杀")]},omit]);
      break;
    case "放逐":{
      const opts=others(g,p).map(t=>targetOption(t,[
        commit(actor,"放逐"),drawN(t.seat,p.maxHp-p.hp),job(t.seat,"翻面"),
      ],(p.team===t.team)===t.faceDown?2:-1));
      if(opts.length)pick(g,actor,title,[...opts,omit]);
      break;
    }
    case "集智":
      pick(g,actor,title,[{label:"摸一张",priority:1,steps:[commit(actor,"集智"),{kind:"insight",actor}]},omit]);
      break;
  }
}
