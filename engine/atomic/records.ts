import {ruleEdition} from "../../content/identity-pool.ts";
import {recordPass} from "../skill-dsl/event-editions.ts";
import {deliverOwned} from "./materials.ts";
import {announceSkill,applyDraw,discardOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import {plans,byId,recordFor,scheduleOp} from "../skill-dsl/record-book.ts";
import type {Program} from "../skill-dsl/record-book.ts";
import {inIdentityPool} from "../../content/identity-pool.ts";
import type {Game,Player,GameEvent,Effect} from "../model.ts";
import type {RecordChoice} from "../skill-dsl/records.ts";
import {has} from "../abilities/loadout.ts";
import {label,owned,targetOption} from "../abilities/jobs.ts";
import {allowed,canTake,permissions} from "../ruleset/permissions.ts";
import {def,emit,pick,randomIndex} from "../zones.ts";
import {commit} from "../use.ts";
import {statusChange} from "../status.ts";
import type {ShieldNotice} from "../status.ts";

export type Hit={seq:number;actor:number;source:number|null;amount:number};
export type DamageRecord={seq:number;actor:number;source:number;amount:number;revision:number;index:number};
export type UseTicket={seq:number;actor:number;card:number};
export type Acquisition={seq:number;actor:number;target:number;card:number;rngBefore:number;rngAfter:number;equip:boolean};
export type TurnChoice={owner:number;turn:number;target:number};
export type LossRecord={owner:number;actor:number;turn:number;seq:number;card:number;kind:"discard"|"take";revision:number;index:number};
export type Order={target:number;turn:number;ownDone:boolean};
export type HandReceipt={target:number;orderTurn:number;turn:number;closing:number;start:number;stop:number;delta:number;expired:boolean};
// Durable evidence is separate from revision-local replies. All updates
// replace arrays so that a submitted action cannot affect another fork.
export type RecordJournal={
  damage?:DamageRecord[]; closed?:number[]; equipment?:UseTicket[];
  losses?:LossRecord[]; asked?:number; done?:number; orders?:Order[];
  acquisition?:Acquisition; grant?:TurnChoice; settled?:HandReceipt[];
};
const journal=(g:Game)=>g.recordJournal??={};
export type RecordReply={kind:"recordReply";id:number;actor:number;turn:number;hit?:Hit;target:number|null};
export type OrderStep={kind:"handOrder";id:number;actor:number}&(
  {stage:"close"}|{stage:"settle";target:number;orderTurn:number}|
  {stage:"pay";count:number;selected:readonly number[]});

const printed=(g:Game,p:Player,a:Program)=>p?.general?.versionKey===a.versionKey&&inIdentityPool(g.scenario,a.versionKey);
const authorized=(g:Game,p:Player,a:Program)=>printed(g,p,a)&&p.life==="alive"&&has(p,a.key)&&p.withheld!==a.title&&
  g.result===null&&!g.draft;

// A trigger must be backed by an actual health delta or a physical transfer.
export function recordDamage(g:Game,p:Player,source:number|null,amount:number){
  const a=recordFor("actualDamage");
  if(!a||!printed(g,p,a))return;
  const seq=g.sequence+1,index=g.changes[p.seat].length-1;
  const change=g.changes[p.seat][index];
  if(change?.kind!==0||change.amount!==amount||amount<=0)throw Error("Unbacked damage trigger");
  journal(g).damage=[...g.recordJournal?.damage??[],{seq,actor:p.seat,source:(source??-1)+1,amount,revision:g.revision,index}];
  return seq;
}
export function recordLoss(g:Game,e:GameEvent){
  if(e.turn!==g.turn.number||!(e.type==="discard"||e.type==="take"&&!e.obtain)||e.card===null)return;
  const owner=e.type==="take"?e.target:e.actor,a=recordFor("discardLoss");
  if(!a||owner!==g.turn.seat||!printed(g,g.players[owner],a))return;
  const index=g.transfers.findLastIndex(m=>m.id===e.card&&m.dst===1&&[3+4*owner,4+4*owner,5+4*owner].includes(m.src));
  if(index<0||g.recordJournal?.losses?.some(r=>r.revision===g.revision&&r.index===index))return;
  journal(g).losses=[...g.recordJournal?.losses??[],{owner,actor:e.actor,turn:e.turn,seq:e.seq,card:e.card,kind:e.type,revision:g.revision,index}];
}
export function obtainable(g:Game,actor:number,target:number){
  const t=g.players[target];
  if(t?.life!=="alive")return [];
  return owned(t).filter(id=>canTake(g,actor,target,true,t.hand.includes(id)?null:id));
}
function verified(g:Game,a:Program,p:Player,hit?:Hit){
  if(!authorized(g,p,a))return false;
  if(a.record[1]==="actualDamage"){
    if(!hit||hit.actor!==p.seat||hit.amount<=0||!Number.isSafeInteger(hit.seq)||g.recordJournal?.closed?.includes(hit.seq))return false;
    const ticket=g.recordJournal?.damage?.find(e=>e.seq===hit.seq),event=g.events.find(e=>e.seq===hit.seq);
    return ticket?.actor===hit.actor&&ticket.source===(hit.source??-1)+1&&ticket.amount===hit.amount&&
      event?.type==="damage"&&event.actor===hit.actor&&event.source===hit.source&&event.amount===hit.amount;
  }
  if(hit||g.turn.seat!==p.seat||g.turn.phase!=="end"||g.turn.skipped.includes("end"))return false;
  if(a.record[1]==="discardLoss")return g.recordJournal?.done!==g.turn.number&&
    !!g.recordJournal?.losses?.some(x=>x.owner===p.seat&&x.turn===g.turn.number);
  return !g.recordJournal?.orders?.some(o=>o.turn===g.turn.number);
}
export function eligibleSeat(filter:RecordChoice[2],alive:boolean,actor:number,source:number|null,target:number){
  return alive&&actor!==target&&(filter!=="nonParticipants"||source!==target);
}
function choices(g:Game,a:Program,p:Player,hit?:Hit){
  if(!verified(g,a,p,hit))return [];
  return g.players.filter(t=>eligibleSeat(a.record[2],t.life==="alive",p.seat,hit?.source??null,t.seat)&&
    (a.record[3]==="any"||obtainable(g,p.seat,t.seat).length>0)).map(t=>t.seat);
}
function offer(g:Game,a:Program,p:Player,hit?:Hit){
  if(a.record[1]==="discardLoss"&&g.recordJournal?.asked===g.turn.number)return;
  const seats=choices(g,a,p,hit);
  if(!seats.length)return;
  const reply=(target:number|null):RecordReply=>({kind:"recordReply",id:a.id,actor:p.seat,turn:g.turn.number,...hit?{hit}:{},target});
  if(a.record[1]==="discardLoss")journal(g).asked=g.turn.number;
  const pass=a.record[1]==="closing"?[]:[reply(null)];
  const decline=recordPass(a.id,ruleEdition(g.scenario));
  const menu=seats.map(t=>targetOption(g.players[t],[reply(t)]));
  pick(g,p.seat,a.title+" · "+a.record[4],decline===null?menu:[...menu,{label:decline,steps:pass}]);
}
export function damageChoice(g:Game,e:Extract<Effect,{kind:"afterDamage"}>){
  const a=recordFor("actualDamage");
  if(e.hitSeq!==undefined&&a)offer(g,a,g.players[e.actor],{seq:e.hitSeq,actor:e.actor,source:e.source,amount:e.amount});
}
export function endChoices(g:Game,p:Player){
  for(const a of plans)if(a.record[1]!=="actualDamage"&&p.general?.versionKey===a.versionKey)offer(g,a,p);
}
export function admissibleEquipment(held:boolean,revealed:boolean,gear:boolean,active:boolean,
  free:boolean,replace:boolean,permitted:boolean){
  return held&&revealed&&gear&&active&&(free||replace)&&permitted;
}
export function canEquip(g:Game,actor:number,card:number,revealed:boolean){
  const p=g.players[actor],face=def(g,{card}),effect=face.effect;
  if(effect.kind!=="equipment")return false;
  const active=!p.disabled?.includes(effect.slot)&&g.turn.lockedHand!==actor;
  const free=p.equipment[effect.slot]==null,replace=active&&!free&&allowed(g,actor,"@canReplace",face);
  const permitted=active&&(free||replace)&&(permissions(g,actor)?.("use",face,{card})??true);
  return admissibleEquipment(p.hand.includes(card),revealed,true,active,free,replace,permitted);
}
export function recordedReply(g:Game,e:RecordReply){
  const {actor,target,hit}=e,p=g.players[actor],a=byId(e.id);
  if(!a||e.turn!==g.turn.number||a.record[1]==="discardLoss"&&g.recordJournal?.asked!==e.turn)throw Error("Expired recorded turn");
  const seats=choices(g,a,p,hit);
  if(!seats.length||(target===null?recordPass(a.id,ruleEdition(g.scenario))===null:!seats.includes(target)))
    throw Error("Expired recorded choice");
  if(hit)journal(g).closed=[...g.recordJournal?.closed??[],hit.seq];
  if(a.record[1]==="discardLoss"){
    journal(g).done=e.turn;journal(g).grant={owner:actor,turn:e.turn,target:(target??-1)+1};
  }
  if(target===null){
    if(hit)journal(g).acquisition={seq:hit.seq,actor,target:0,card:0,rngBefore:0,rngAfter:0,equip:false};
    return;
  }
  const t=g.players[target];
  let card:number|undefined,rngBefore=0,rngAfter=0,equip=false,credit:ShieldNotice|undefined,revealed=false;
  for(const op of a.record[6]){
    switch(op[0]){
      case "announce":
        announceSkill(g,atom.announce(actor,a.title,{versionKey:a.versionKey,
          skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed",branchId:op[1]}));break;
      case "sampleOwned":{
        const pool=obtainable(g,actor,target);
        if(!pool.length)throw Error("Unpayable sample");
        rngBefore=g.rng;card=pool[randomIndex(g,pool.length)];rngAfter=g.rng;break;
      }
      case "moveCard":
        if(card===undefined||!owned(t).includes(card))throw Error("Unheld sample");
        deliverOwned(g,target,actor,"moveCard",card);break;
      case "revealCard":
        if(card===undefined||!p.hand.includes(card))throw Error("Unheld reveal");
        emit(g,{type:"reveal",actor,card});revealed=true;break;
      case "useEquipment":
        if(card===undefined||!p.hand.includes(card))throw Error("Unheld equipment");
        equip=canEquip(g,actor,card,revealed);break;
      case "shield":
        credit=statusChange(g,target,"shield",op[2]);break;
      case "schedule":
        journal(g).orders=[...g.recordJournal?.orders??[],{target,turn:e.turn,ownDone:false}];break;
    }
  }
  if(credit)emit(g,credit);
  if(hit&&card!==undefined){
    journal(g).acquisition={seq:hit.seq,actor,target:target+1,card:card+1,rngBefore,rngAfter,equip};
    if(equip){
      journal(g).equipment=[...g.recordJournal?.equipment??[],{seq:hit.seq,actor,card}];
      commit(g,{actor,card,target:null},false);
    }
  }
}

export function handDelta(owner:number,target:number,cap:number){
  return target>owner?owner-target:Math.max(0,Math.min(cap,owner)-target);
}
export function boundary(o:Order,owner:number,seat:number,turn:number,live:boolean){
  if(!live)return "expire";
  if(!o.ownDone&&owner===seat&&o.turn===turn)return "first";
  if(o.ownDone&&o.target===seat&&o.turn<turn)return "last";
  return "wait";
}
export function orderBoundary(g:Game,actor:number){
  if(!g.scenario.identity)return;
  for(const a of plans)if(scheduleOp(a)&&g.players.some(p=>p.general?.versionKey===a.versionKey))
    g.stack.push({kind:"handOrder",id:a.id,stage:"close",actor});
}
export function settleOrder(g:Game,e:OrderStep){
  const a=byId(e.id),op=a&&scheduleOp(a),{actor,id}=e;
  if(!a||!op)throw Error("No scheduled action");
  const action=op[3];
  if(e.stage==="pay"){
    const p=g.players[actor];
    if(p.life!=="alive"||e.count<1||e.count>p.hand.length||e.selected.length>e.count||
      new Set(e.selected).size!==e.selected.length||e.selected.some(card=>!p.hand.includes(card)))throw Error("Invalid hand payment");
    if(e.selected.length<e.count){
      pick(g,actor,a.title+" · "+action[4]+" "+e.selected.length+"/"+e.count,
        p.hand.filter(card=>!e.selected.includes(card)).map(card=>({card,label:label(g,card),priority:1,
          steps:[{...e,selected:[...e.selected,card]}]})));return;
    }
    for(const card of e.selected){
      discardOwned(g,p.seat,card,card===e.selected[0]);
    }
    return;
  }
  // Issued orders survive temporary skill suppression, never death.
  const p=g.players.find(t=>t.general?.versionKey===a.versionKey);
  if(!p)return;
  const at=(o:Order)=>boundary(o,p.seat,g.turn.seat,g.turn.number,p.life==="alive"&&g.players[o.target].life==="alive");
  if(e.stage==="close"){
    if(actor!==g.turn.seat)throw Error("Wrong closing seat");
    for(const order of [...g.recordJournal?.orders??[]].reverse())if(at(order)!=="wait")
      g.stack.push({kind:"handOrder",id,actor:p.seat,stage:"settle",target:order.target,orderTurn:order.turn});
    return;
  }
  const order=g.recordJournal?.orders?.find(o=>o.target===e.target&&o.turn===e.orderTurn);
  if(!order||p.seat!==actor)throw Error("Missing scheduled order");
  const stage=at(order),expired=stage==="expire",target=g.players[order.target];
  if(stage==="wait")throw Error("Wrong order boundary");
  journal(g).orders=g.recordJournal!.orders!.flatMap(o=>o!==order?[o]:stage==="first"?[{...o,ownDone:true}]:[]);
  const delta=expired?0:handDelta(p.hand.length,target.hand.length,action[3]),start=g.transfers.length;
  if(delta>0)applyDraw(g,atom.draw(target.seat,delta));
  journal(g).settled=[...g.recordJournal?.settled??[],{target:target.seat,orderTurn:order.turn,turn:g.turn.number,closing:g.turn.seat,
    start,stop:g.transfers.length,delta,expired}];
  if(delta<0)g.stack.push({kind:"handOrder",id,actor:target.seat,stage:"pay",count:-delta,selected:[]});
}
