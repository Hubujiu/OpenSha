import { enqueueEffects } from "../atomic/stack.ts";
import {applyFlag} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Seat } from "../cards.ts";
import type { Game,Player,Use } from "../model.ts";
import { has } from "./loadout.ts";
import { seatOrder } from "../rules.ts";
import { def,pick } from "../zones.ts";
import { cost,pay,payment } from "./payment.ts";
import { announce,job,loseOne,omit,others,targetOption,wounds } from "./jobs.ts";

// The subject is a physical trick for 0/1, the selected seat for 2,
// and the owner for 6. The receipt belongs to this decision alone.
export type RageBill={price:0|1|2|6;subject:number};
export type Rage={kind:"rage";actor:Seat} & (
  {name:"无谋";card:number;mark:boolean} |
  {name:"无前";target:Seat} |
  {name:"神愤"|"弃装备"|"弃四张"}
);

export function gainRage(g:Game,p:Player,amount:number) {
  // A response weapon can land a hit before its wielder’s rescue completes.
  if(p.life==="dead" || !has(p,"狂暴"))return;
  p.rage=(p.rage??0)+amount;
  announce(g,p.seat,"狂暴");
}

function charge(g:Game,p:Player,price:RageBill["price"],subject:number) {
  if(g.ragePaid || p.rage==null || p.rage<price)throw Error("Invalid rage payment");
  p.rage-=price;
  g.ragePaid={price,subject};
}

/** 使用时 is shared by ordinary uses and counters. It occurs once before
 * resolving any target, even if another counter eventually cancels it. */
export function trickFee(g:Game,use:Use) {
  const {actor,card}=use,p=g.players[actor];
  if(p.life==="dead" || !has(p,"无谋") || def(g,use).family!=="锦囊")return;
  announce(g,actor,"无谋");
  const loss:Rage={kind:"rage",name:"无谋",actor,card,mark:false};
  if(!p.rage){rage(g,loss);return}
  pick(g,actor,"无谋",[
    {label:"弃一枚暴怒",priority:1,steps:[{...loss,mark:true}]},
    {label:"失去一点体力",steps:[loss]},
  ]);
}

function candidates(g:Game,p:Player){
  return others(g,p).filter(t=>!p.breaches?.includes(t.seat));
}

export function rageOptions(g:Game,p:Player,out:string[]) {
  const n=p.rage??0;
  if(n>=6 && has(p,"神愤") && !g.turn.flags.includes("神愤") && others(g,p).length)out.push("神愤");
  if(n>=2 && has(p,"无前") && candidates(g,p).length)out.push("无前");
}

export function chooseRage(g:Game,p:Player,name:"无前"|"神愤") {
  const actor=p.seat;
  if(name==="神愤")pick(g,actor,name,[{label:"发动",priority:1,steps:[{kind:"rage",name,actor}]},omit]);
  else pick(g,actor,name,[...candidates(g,p).map(t=>targetOption(t,[
    {kind:"rage",name,actor,target:t.seat},
  ],t.team===p.team?-1:t.equipment.armor!=null?2:1)),omit]);
}

export function rage(g:Game,e:Rage) {
  const {actor,name}=e,p=g.players[actor];
  if(p.life==="dead")return;
  switch(e.name){
    case "无谋":
      charge(g,p,e.mark?1:0,e.card);
      if(!e.mark)enqueueEffects(g,loseOne(actor));
      break;
    case "无前":
      charge(g,p,2,e.target);
      p.breaches=[...p.breaches??[],e.target];
      announce(g,actor,name);
      break;
    case "神愤":{
      charge(g,p,6,actor);
      applyFlag(g,atom.flag(name));
      announce(g,actor,name);
      // Finish each pass around the table, including nested reactions,
      // before inspecting any cards for the next pass.
      const order=seatOrder(g,actor+1).filter(i=>i!==actor).reverse();
      enqueueEffects(g,job(actor,"翻面"));
      for(const i of order)enqueueEffects(g,{kind:"rage",name:"弃四张",actor:i});
      for(const i of order)enqueueEffects(g,{kind:"rage",name:"弃装备",actor:i});
      for(const i of order)enqueueEffects(g,wounds(actor,i));
      break;
    }
    case "弃装备":
      payment(g,cost(actor,"神愤",Object.values(p.equipment)));
      break;
    case "弃四张":
      payment(g,p.hand.length>4?pay(actor,"神愤",4,[],false):cost(actor,"神愤",p.hand));
      break;
  }
}
