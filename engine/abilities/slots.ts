import { enqueueEffects } from "../atomic/stack.ts";
import {applyDraw,applyFlag,debitOwned} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import { muted } from "./loadout.ts";
import type { Seat,Slot } from "../cards.ts";
import type { Game,Option,Player,Use } from "../model.ts";
import { has,publicName } from "../rules.ts";
import { isCaptain,spent,spendOnce } from "./filters.ts";
import { relocate } from "./maneuvers.ts";
import {def,emit,pick} from "../zones.ts";
import { announce,discardOne,drawN,flag,label,omit,others,owned,show,targetOption } from "./jobs.ts";
import { rule } from "../vm.ts";

export const slots:readonly Slot[]=["weapon","armor","offensive","defensive","treasure"];
const captions={weapon:"武器",armor:"防具",offensive:"坐骑",defensive:"坐骑",treasure:"宝物"};
export type SlotEffect={kind:"slots";actor:Seat} & (
  {name:"决堰"|"破势"|"雄乱"|"踞襄"|"集智"|"补牌"} |
  {name:"废除";slot:Slot} |
  {name:"封锁";target:Seat} |
  {name:"献装";target:Seat;card:number;slot:Slot} |
  {name:"从谏";seats:readonly Seat[]}
);

const mounts:Slot[]=["offensive","defensive"];
const group=(slot:Slot)=>mounts.includes(slot)?mounts:[slot];
const choices=(p:Player)=>slots.filter(slot=>slot!=="defensive" && group(slot).some(s=>!p.disabled?.includes(s)));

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
  if(p.general?.faction!=="群" || g.turn.flags.includes("踞襄"))return;
  return others(g,p).find(t=>isCaptain(g,t) && has(t,"踞襄"));
}

export function slotOptions(g:Game,p:Player,out:string[]){
  if(has(p,"雄乱") && !spent(p,"雄乱") && others(g,p).length)out.push("雄乱");
  if(has(p,"决堰") && !g.turn.flags.includes("决堰") && choices(p).length)out.push("决堰");
  const lord=commander(g,p);
  if(lord && slots.some(s=>p.equipment[s]!=null && lord.equipment[s]==null))out.push("踞襄");
}

export function adviseTogether(g:Game,u:Use,targets:readonly Seat[]){
  if(targets.length<2 || def(g,u).family!=="锦囊")return;
  for(const actor of targets)if(has(g.players[actor],"从谏"))
    enqueueEffects(g,{kind:"slots",actor,name:"从谏",seats:targets.slice()});
}

export function slotBuff(g:Game,p:Player,slot:Slot){
  return !muted(p) && (p.benefit===slot || (p.seat===g.turn.seat && g.turn.flags.includes("决堰-"+slot)));
}

export function wisdom(g:Game,p:Player,u:Use){
  const family=def(g,u).family;
  if(family!=="锦囊" && family!=="延时")return;
  if(has(p,"极略") && !u.as && (u.materials==null || u.materials.length===1 && u.materials[0]===u.card))
    enqueueEffects(g,{kind:"endurance",actor:p.seat,name:"集智"});
  if(slotBuff(g,p,"treasure"))
    enqueueEffects(g,{kind:"slots",actor:p.seat,name:"集智"});
}

function breakSlot(g:Game,p:Player,slot:Slot){
  const actor=p.seat,first=!p.benefit;
  if(first)p.benefit=slot;
  closeSlots(g,p,group(slot));
  if(slot==="weapon" || !first)applyFlag(g,atom.flag("决堰-"+slot));
  if(slot==="armor")enqueueEffects(g,drawN(actor,3));
}
export function handleSlot(g:Game,e:SlotEffect){
  const actor=e.actor,p=g.players[actor],name=e.name,opts:Option[]=[];
  if(p.life!=="alive")return;
  switch(e.name){
    case "决堰":
      for(const slot of choices(p))opts.push({label:captions[slot],priority:slot==="armor"?3:slot==="weapon"?2:1,
        steps:[show(actor,name),flag(name),{kind:"slots",actor,name:"废除",slot}]});
      if(opts.length)pick(g,actor,p.benefit?"决堰 · 改":name,[...opts,omit]);
      break;
    case "废除":breakSlot(g,p,e.slot);break;
    case "破势":
      if(has(p,e.name) && !spent(p,name) && (p.hp===1 || p.disabled?.length===slots.length)){
        announce(g,actor,name);
        spendOnce(p,name);
        enqueueEffects(g,{kind:"slots",actor,name:"补牌"},atom.loseMaxHp(actor,1));
      }
      break;
    case "补牌":{
      const n=rule("refill",p.maxHp,p.maxHp,p.hand.length);
      if(n)enqueueEffects(g,drawN(actor,n));
      break;
    }
    case "雄乱":
      for(const t of others(g,p))opts.push(targetOption(t,[
        show(actor,name),{kind:"slots",actor,name:"封锁",target:t.seat}],t.team===p.team?-2:2));
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    case "封锁":
      spendOnce(p,"雄乱");
      closeSlots(g,p,slots);
      p.noJudge=true;
      for(const d of p.delays.slice())debitOwned(g,p.seat,d.card);
      g.turn.lockedHand=e.target;
      break;
    case "从谏":{
      if(!has(p,e.name))return;
      for(const card of owned(p))for(const target of e.seats){
        const t=g.players[target];
        if(t===p || t.life!=="alive")continue;
        const n=g.scenario.cards[card].family==="装备"?2:1;
        opts.push({card,target,label:label(g,card)+" → "+publicName(t),priority:t.team===p.team?n:n-1,
          steps:[show(actor,name),atom.gift(actor,target,[card]),drawN(actor,n)]});
      }
      if(opts.length)pick(g,actor,name,[...opts,omit]);
      break;
    }
    case "踞襄":{
      const t=commander(g,p);
      if(!t)return;
      for(const slot of slots){
        const card=p.equipment[slot];
        if(card==null || t.equipment[slot]!=null)continue;
        opts.push({card,target:t.seat,label:label(g,card)+" → "+publicName(t),priority:t.team===p.team?1:-1,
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
    case "集智":
      if(!slotBuff(g,p,"treasure"))return;
      pick(g,actor,name,[{label:"摸一张",priority:1,steps:[show(actor,name),{kind:"insight",actor}]},omit]);
      break;
  }
}

export function insight(g:Game,actor:Seat){
  const p=g.players[actor],n=p.hand.length;
  applyDraw(g,atom.draw(p.seat,1));
  if(p.hand.length!==n+1)return;
  const card=p.hand[n];
  if(g.scenario.cards[card].family==="基本")pick(g,actor,"集智 · 基本牌",[
    {label:"保留",priority:1,steps:[]},
    {label:"弃置并增加本回合手牌上限",card,steps:[discardOne(actor,card),flag("集智-"+actor)]},
  ]);
}
