import {ruleEdition} from "../../content/identity-pool.ts";
import {recordPass} from "../skill-dsl/event-editions.ts";
import {byId,scheduleOp} from "../skill-dsl/record-book.ts";
import type {Game,Effect} from "../model.ts";
import type {Frame} from "../kernel.ts";

// Bind every serialized choice to its program and originating evidence.
const tags={actualDamage:"recordDamage",discardLoss:"recordLoss",closing:"orderChoice",payment:"orderPayment"} as const;
export function recordWire(g:Game,first:Effect|undefined){
  const j=g.recordJournal,q=g.prompt,reply=first?.kind==="recordReply"?first:undefined;
  const evidence=reply?byId(reply.id)?.record[1]:undefined,hit=reply?.hit;
  const pay=first?.kind==="handOrder"&&first.stage==="pay"?first:undefined;
  const picked=pay?.selected.slice(0,-1)??[];
  if(pay&&q?.kind==="pick"){
    const plan=byId(pay.id),ids=g.players[q.actor].hand.filter(id=>!picked.includes(id));
    if(!plan||!scheduleOp(plan)||ids.length!==q.options.length||q.options.some((o,i)=>{
      const e=o.steps[0];
      return o.card!==ids[i]||o.steps.length!==1||e?.kind!=="handOrder"||e.stage!=="pay"||
        e.id!==pay.id||e.actor!==q.actor||e.count!==pay.count||e.selected.length!==picked.length+1||
        picked.some((id,j)=>e.selected[j]!==id)||e.selected.at(-1)!==o.card;
    }))throw Error("Invalid scheduled payment");
  }
  // The oldest closing menu encoded only a count. Check every local
  // continuation before dropping its target on this wire.
  const closing=evidence==="closing"&&reply?
    g.players.filter(p=>p.life==="alive"&&p.seat!==reply.actor).map(p=>p.seat):undefined;
  const ticket=hit&&j?.damage?.find(r=>r.seq===hit.seq);
  if(hit&&(!ticket||hit.actor!==reply?.actor||ticket.actor!==hit.actor||ticket.amount!==hit.amount||
    ticket.source!==(hit.source??-1)+1))throw Error("Invalid damage evidence");
  const optional=reply&&recordPass(reply.id,ruleEdition(g.scenario))!==null;
  const targets=reply&&q?.kind==="pick"?q.options.map((o,i)=>{
    const e=o.steps[0],pass=optional&&i===q.options.length-1;
    if(pass&&closing){
      if(o.steps.length||i!==closing.length)throw Error("Invalid scheduled pass");
      return 0;
    }
    if(!evidence||o.steps.length!==1||e?.kind!=="recordReply"||e.id!==reply.id||
      e.turn!==g.turn.number||e.actor!==q.actor||e.target!==(pass?null:o.target)||
      !pass&&(!Number.isSafeInteger(o.target)||closing&&e.target!==closing[i])||
      !!e.hit!==(evidence==="actualDamage")||e.hit?.seq!==hit?.seq||e.hit?.actor!==hit?.actor||
      e.hit?.source!==hit?.source||e.hit?.amount!==hit?.amount)throw Error("Invalid recorded offer");
    return (e.target??-1)+1;
  }):[];
  return {
    tag:evidence?tags[evidence]:pay?tags.payment:"",
    closing:{handOrders:j?.orders??[],handSettlements:j?.settled??[],handCost:pay?.count??0,handPicked:picked},
    credit:{lossChoices:evidence==="discardLoss"?targets:[],lossPromptTurn:j?.asked??0,lossDoneTurn:j?.done??0,
      shieldGrants:j?.grant?[j.grant]:[]},
    loss:{discardLosses:j?.losses??[]},
    damage:{damageEvidence:j?.damage??[],closedDamage:j?.closed??[],acquisitions:j?.acquisition?[j.acquisition]:[],
      equipmentTickets:j?.equipment??[],pendingDamage:[...g.stack.flatMap(e=>e.kind==="afterDamage"&&!e.reaction&&e.hitSeq!==undefined?
        [e.hitSeq]:[]),...(hit?[hit.seq]:[])].sort((a,b)=>a-b),
      damageRequest:hit?.seq??0,damageChoices:evidence==="actualDamage"?targets:[],damageSeed:hit?g.rng:0},
  };
}
export function recordView({pilot:p}:Frame){
  return {
    damage:p.damageEvidence,open:p.pendingDamage,closed:p.closedDamage,acquisition:p.acquisitions,equipment:p.equipmentTickets,
    hit:p.damageRequest,rng:p.damageSeed,damageTargets:p.damageChoices,fromDamage:p.tag===tags.actualDamage,
    losses:p.discardLosses,asked:p.lossPromptTurn,done:p.lossDoneTurn,grant:p.shieldGrants,
    lossTargets:p.lossChoices,fromLoss:p.tag===tags.discardLoss,
    orders:p.handOrders,settled:p.handSettlements,cost:p.handCost,picked:p.handPicked,
    scheduling:p.tag===tags.closing,paying:p.tag===tags.payment,
  };
}
