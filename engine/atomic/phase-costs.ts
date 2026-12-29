import {applyHeal} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Player} from "../model.ts";
import type {PhaseExchange,PhaseProgram,Settlement} from "../skill-dsl/phase-costs.ts";
import {exchangeFor,settlementFor,phaseById,printedPhase,selectedPrices,costs,
  phaseSubset,nextOpponent,healthThreshold} from "../skill-dsl/phase-book.ts";
import {owner,publish,ballot} from "./active-skill.ts";
import {targetOption} from "../abilities/jobs.ts";
import {prohibits} from "./queries.ts";
import {publicName} from "../rules.ts";
import {emit} from "../zones.ts";
import {statusChange} from "../status.ts";

type Point={stage:"plan";mask:number}|{stage:"next"}|{stage:"attack";target:number;face:number}|{stage:"settle"};
export type PhaseStep={kind:"phaseCost";id:number;actor:number}&Point;
export type PhasePlan={id:number;mask:number;cursor:number;prior:number|null};
export type PhaseReceipt={id:number;actor:number;stage:string;choice:number;branch:string;
  target:number|null;face:string|null;blocked:boolean};
const step=(a:PhaseProgram,actor:number,e:Point):PhaseStep=>({kind:"phaseCost",id:a.id,actor,...e});
const ready=(g:Game,p:Player,a:PhaseProgram)=>g.turn.phase===a.at&&owner(g,p,printedPhase(a));
function announce(g:Game,a:PhaseProgram,r:Omit<PhaseReceipt,"id">){
  if(g.phaseReceipt)throw Error("Repeated phase receipt");
  publish(g,r.actor,printedPhase(a),r.branch);
  g.phaseReceipt={id:a.id,seq:g.sequence,...r};
}
function seats(g:Game,a:PhaseExchange,owner:number,prior:number|null){
  const legal=g.players.filter(p=>p.life==="alive"&&!prohibits(p,"杀","attack",p.hand.length));
  return nextOpponent(a,owner,prior,legal.map(p=>p.seat));
}
export function offerPhasePlan(g:Game,p:Player){
  const a=exchangeFor(p.general?.versionKey);
  if(!a||!ready(g,p,a)||p.faceDown||g.phasePlan)return;
  const masks=phaseSubset(a,seats(g,a,p.seat,null).length);
  if(masks.length)ballot(g,printedPhase(a),p.seat,a.choose[3],masks.map(mask=>({
    label:selectedPrices(a,mask).map(r=>r.label).join("、"),priority:1,
    steps:[step(a,p.seat,{stage:"plan",mask})]
  })),true);
}
function buyPhases(g:Game,a:PhaseExchange,p:Player,mask:number){
  const actor=p.seat;
  if(g.phasePlan||p.faceDown||!phaseSubset(a,seats(g,a,actor,null).length).includes(mask))
    throw Error("Invalid phase costs");
  const {skipped,flip}=costs(a,mask);
  g.phasePlan={id:a.id,mask,cursor:0,prior:null};
  for(const phase of skipped)if(!g.turn.skipped.includes(phase))g.turn.skipped.push(phase);
  if(flip){statusChange(g,p,"overlapFlip",0);emit(g,{type:"flip",actor,active:p.faceDown});}
  announce(g,a,{actor,stage:"plan",choice:mask,branch:a.cue,target:null,face:null,blocked:false});
  g.stack.push(step(a,actor,{stage:"next"}));
}
function nextAttack(g:Game,a:PhaseExchange,p:Player,plan:PhasePlan){
  const prices=selectedPrices(a,plan.mask),actor=p.seat;
  if(plan.cursor===prices.length)return;
  const targets=seats(g,a,actor,plan.prior);
  if(!ready(g,p,a)||!targets.length){
    g.phasePlan={...plan,cursor:prices.length};return;
  }
  ballot(g,printedPhase(a),actor,a.use[3],targets.flatMap(target=>a.use[1].map((name,face)=>
    targetOption(g.players[target],[step(a,actor,{stage:"attack",target,face})],1,
      "使用"+name+" → "+publicName(g.players[target])))));
}
function commitAttack(g:Game,a:PhaseExchange,actor:number,plan:PhasePlan,target:number,face:number){
  const price=selectedPrices(a,plan.mask)[plan.cursor],name=a.use[1][face];
  if(!price||!Number.isInteger(face)||!name||!seats(g,a,actor,plan.prior).includes(target))
    throw Error("Invalid phase attack");
  const card=g.scenario.cards.findIndex(c=>c.name===name),unanswerable=price.reply==="block";
  if(card<0)throw Error("Missing virtual attack face");
  g.phasePlan={...plan,cursor:plan.cursor+1,prior:target};
  announce(g,a,{actor,stage:"attack",choice:target*a.use[1].length+face,
    branch:price.cue,target,face:name,blocked:unanswerable});
  g.stack.push(step(a,actor,{stage:"next"}),{kind:"launch",use:{actor,target,card,as:name,materials:[],unanswerable}});
}
export function countDealt(g:Game,source:number|null,amount:number){
  if(source===g.turn.seat&&settlementFor(g.players[source].general?.versionKey))
    g.turn.dealt=(g.turn.dealt??0)+amount;
}
export function offerSettlement(g:Game,p:Player){
  const a=settlementFor(p.general?.versionKey);
  if(a&&ready(g,p,a)&&healthThreshold(a,g.turn.dealt??0,p.hp))
    ballot(g,printedPhase(a),p.seat,a.choose[1],[{label:"发动",priority:1,steps:[step(a,p.seat,{stage:"settle"})]}],true);
}
function settleTurn(g:Game,a:Settlement,p:Player){
  if(!healthThreshold(a,g.turn.dealt??0,p.hp))throw Error("Insufficient damage");
  const actor=p.seat,down=p.faceDown,linked=p.linked;
  announce(g,a,{actor,stage:"settle",choice:0,branch:a.cue,target:null,face:null,blocked:false});
  applyHeal(g,atom.heal(p.seat,a.then[1]));statusChange(g,p,"restoreStatus",0);
  if(down)emit(g,{type:"flip",actor,active:false});
  if(linked)emit(g,{type:"link",actor,active:false});
}
export function runPhaseCost(g:Game,e:PhaseStep){
  const a=phaseById(e.id),p=g.players[e.actor];
  if(!a||!p||e.stage!=="next"&&!ready(g,p,a))throw Error("Expired phase program");
  if(a.phaseCost==="settle"&&e.stage==="settle")return settleTurn(g,a,p);
  if(a.phaseCost!=="exchange"||e.stage==="settle")throw Error("Unexpected phase operation");
  if(e.stage==="plan")return buyPhases(g,a,p,e.mask);
  const plan=g.phasePlan;
  if(plan?.id!==a.id||p.seat!==g.turn.seat)throw Error("Expired phase plan");
  if(e.stage==="next")return nextAttack(g,a,p,plan);
  commitAttack(g,a,p.seat,plan,e.target,e.face);
}
