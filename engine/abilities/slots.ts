import { enqueueEffects } from "../atomic/stack.ts";
import {applyDraw,applyFlag,debitOwned} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import { muted } from "./loadout.ts";
import { trainingLoadout } from "./loadout-policy.ts";
import { printedAbility } from "./training.ts";
import { offerInsight } from "./endurance.ts";
import type { Seat,Slot } from "../cards.ts";
import type { Game,Option,Player,Use } from "../model.ts";
import { has,publicName } from "../rules.ts";
import { isCaptain,spent,spendOnce } from "./filters.ts";
import { relocate } from "./maneuvers.ts";
import {def,emit,pick} from "../zones.ts";
import { announce,discardOne,drawN,flag,label,omit,others,owned,show,targetOption } from "./jobs.ts";
import { rule } from "../vm.ts";

const plan=trainingLoadout.slots;
const groups=plan.disable.groups;
type Group=typeof groups[number];
export const slots:readonly Slot[]=Object.freeze(groups.flatMap(row=>row.members));
export type SlotEffect={kind:"slots";actor:Seat} & (
  {name:typeof plan.disable.key|typeof plan.awaken.key|typeof plan.block.key|typeof plan.donate.key|typeof plan.insight.key|"补牌"} |
  {name:"废除";slot:Slot} |
  {name:"封锁";target:Seat} |
  {name:"献装";target:Seat;card:number;slot:Slot} |
  {name:typeof plan.share.key;seats:readonly Seat[]}
);

const choices=(p:Player)=>groups.filter(row=>row.members.some(s=>!p.disabled?.includes(s)));
const receipt=(key:string,subject:Slot|Seat)=>key+"-"+subject;

export function closeSlots(g:Game,p:Player,categories:readonly Slot[]){
  const newly=categories.filter(s=>!p.disabled?.includes(s));
  p.disabled=[...p.disabled??[],...newly];
  let first=true;
  for(const slot of newly){
    const card=p.equipment[slot];
    if(card!=null){
      debitOwned(g,p.seat,card,first);
      emit(g,{type:"broken",actor:p.seat,card});
      first=false;
    }
  }
}

function commander(g:Game,p:Player){
  if(p.general?.faction!==plan.donate.faction || g.turn.flags.includes(plan.donate.key))return;
  return others(g,p).find(t=>isCaptain(g,t) && has(t,plan.donate.key));
}

export function slotOptions(g:Game,p:Player,out:string[]){
  if(!g.scenario.training)return;
  if(has(p,plan.block.key) && !spent(p,plan.block.key) && others(g,p).length)out.push(plan.block.key);
  if(has(p,plan.disable.key) && !g.turn.flags.includes(plan.disable.key) && choices(p).length)out.push(plan.disable.key);
  const lord=commander(g,p);
  if(lord && slots.some(s=>p.equipment[s]!=null && lord.equipment[s]==null))out.push(plan.donate.key);
}

export function adviseTogether(g:Game,u:Use,targets:readonly Seat[]){
  if(targets.length<plan.share.minTargets || def(g,u).family!==plan.share.onUse)return;
  for(const actor of targets)if(has(g.players[actor],plan.share.key))
    enqueueEffects(g,{kind:"slots",actor,name:plan.share.key,seats:targets.slice()});
}

// The persistent benefit survives replacement of the printed ability.
// Its source must still be the original training seat. Turn receipts
// stack only for groups that explicitly issue both kinds of reward.
export function slotBonus(g:Game,p:Player,bonus:Group["bonus"]){
  if(!g.scenario.training || muted(p) || !printedAbility(p,plan.disable.key) ||
    !printedAbility(g.scenario.seats[p.seat],plan.disable.key))return 0;
  const row=groups.find(r=>r.bonus===bonus)!,slot=row.members[0];
  const permanent=p.benefit===slot?row.permanent:0;
  const turn=p.seat===g.turn.seat && g.turn.flags.includes(receipt(plan.disable.key,slot))?row.turn:0;
  return row.cumulative?permanent+turn:Math.max(permanent,turn);
}

export function insightLimit(g:Game,actor:Seat){
  if(!g.scenario.training)return 0;
  return g.turn.flags.filter(f=>f===receipt(plan.insight.key,actor)).length*plan.insight.limit;
}

export function wisdom(g:Game,p:Player,u:Use){
  const family=def(g,u).family;
  if(!plan.insight.onUse.some(f=>f===family))return;
  if(has(p,plan.insight.cost) && !u.as && (u.materials==null || u.materials.length===1 && u.materials[0]===u.card))
    offerInsight(g,p.seat);
  if(slotBonus(g,p,"skill"))
    enqueueEffects(g,{kind:"slots",actor:p.seat,name:plan.insight.key});
}

function breakSlot(g:Game,p:Player,slot:Slot){
  const row=choices(p).find(r=>r.members[0]===slot);
  if(!row || !printedAbility(g.scenario.seats[p.seat],plan.disable.key))throw Error("Unbound slot payment");
  const actor=p.seat,first=!p.benefit;
  if(first)p.benefit=slot;
  closeSlots(g,p,row.members);
  if(row.cumulative || !first)applyFlag(g,atom.flag(receipt(plan.disable.key,slot)));
  if(row.draw)enqueueEffects(g,drawN(actor,row.draw));
}
export function handleSlot(g:Game,e:SlotEffect){
  const actor=e.actor,p=g.players[actor],name=e.name,opts:Option[]=[];
  if(p.life!=="alive")return;
  switch(e.name){
    case plan.disable.key:
      for(const row of choices(p))opts.push({label:row.caption,priority:row.priority,
        steps:[show(actor,name),flag(name),{kind:"slots",actor,name:"废除",slot:row.members[0]}]});
      if(opts.length)pick(g,actor,p.benefit?name+" · 改":name,[...opts,omit]);
      break;
    case "废除":breakSlot(g,p,e.slot);break;
    case plan.awaken.key:
      if(has(p,e.name) && !spent(p,name) && (p.hp===plan.awaken.atHp || p.disabled?.length===slots.length)){
        announce(g,actor,name);
        spendOnce(p,name);
        enqueueEffects(g,{kind:"slots",actor,name:"补牌"},atom.loseMaxHp(actor,plan.awaken.loseMaxHp));
      }
      break;
    case "补牌":{
      const n=rule("refill",p.maxHp,p.maxHp,p.hand.length);
      if(n)enqueueEffects(g,drawN(actor,n));
      break;
    }
    case plan.block.key:
      for(const t of others(g,p))opts.push(targetOption(t,[
        show(actor,name),{kind:"slots",actor,name:"封锁",target:t.seat}],t.team===p.team?plan.block.ally:plan.block.enemy));
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    case "封锁":
      spendOnce(p,plan.block.key);
      closeSlots(g,p,slots);
      p.noJudge=true;
      for(const d of p.delays.slice())debitOwned(g,p.seat,d.card);
      g.turn.lockedHand=e.target;
      break;
    case plan.share.key:{
      if(!has(p,e.name))return;
      for(const card of owned(p))for(const target of e.seats){
        const t=g.players[target];
        if(t===p || t.life!=="alive")continue;
        const n=plan.share.draw+(g.scenario.cards[card].family===plan.share.bonusFamily?plan.share.extra:0);
        opts.push({card,target,label:label(g,card)+" → "+publicName(t),priority:t.team===p.team?n:n-1,
          steps:[show(actor,name),atom.gift(actor,target,[card]),drawN(actor,n)]});
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    }
    case plan.donate.key:{
      const t=commander(g,p);
      if(!t)return;
      for(const slot of slots){
        const card=p.equipment[slot];
        if(card==null || t.equipment[slot]!=null)continue;
        opts.push({card,target:t.seat,label:label(g,card)+" → "+publicName(t),priority:t.team===p.team?plan.donate.ally:plan.donate.enemy,
          steps:[show(t.seat,name),flag(name),{kind:"slots",actor,name:"献装",target:t.seat,slot,card}]});
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    }
    case "献装":{
      const t=g.players[e.target];
      if(t.disabled?.includes(e.slot)){
        t.disabled=t.disabled.filter(s=>s!==e.slot);
        enqueueEffects(g,atom.gift(actor,e.target,[e.card]));
      }else relocate(g,p,t,e.card);
      break;
    }
    case plan.insight.key:
      if(!slotBonus(g,p,"skill"))return;
      pick(g,actor,name,[{label:"摸一张",priority:1,steps:[show(actor,name),{kind:"insight",actor}]},omit]);
      break;
  }
}

export function insight(g:Game,actor:Seat){
  const p=g.players[actor],n=p.hand.length;
  applyDraw(g,atom.draw(p.seat,1));
  if(p.hand.length!==n+1)return;
  const card=p.hand[n];
  if(g.scenario.cards[card].family===plan.insight.discardFamily)pick(g,actor,plan.insight.discardTitle,[
    {label:"保留",priority:1,steps:[]},
    {label:"弃置并增加本回合手牌上限",card,steps:[discardOne(actor,card),flag(receipt(plan.insight.key,actor))]},
  ]);
}
