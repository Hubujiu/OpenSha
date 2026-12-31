import {actionTag,confirm,face,launch,same,seat} from "./offer-contract.ts";
import type {Ticket} from "./offer-contract.ts";
import type {OfferStep} from "./offers.ts";
import type {Offer} from "../skill-dsl/offers.ts";
import type {Option} from "../model.ts";
import {offerById} from "../skill-dsl/offer-book.ts";
import type {Game,Effect} from "../model.ts";
import {paymentTag} from "./offer-payment.ts";

// Bind each option before projecting the old compact choice codes. No label,
// voice line, branch name or client-supplied card authorizes the payment.
function chargeView(g:Game,first:Effect|undefined){
  const q=g.prompt,turn=g.turn.number;
  const e=first?.kind==="offer"&&offerById(first.id).when==="otherEnd"?first:undefined;
  const choices:number[]=[];
  let tag="";
  const held=g.stack.filter(step=>step.kind==="offer"&&step.stage==="paid"&&offerById(step.id).when==="otherEnd");
  const w=g.offerCost,proof=held[0];
  if(held.length>1||proof&&e)throw Error("Ambiguous payment");
  let paidEquipment:number|undefined;
  if(proof){
    if(proof.kind!=="offer"||proof.stage!=="paid"||proof.card===null||proof.turn!==turn||
      !w||w.turn!==turn||w.source!==proof.actor||w.target!==proof.target||proof.target!==g.turn.seat||
      proof.cards.length!==1||w.cost!==proof.cards[0]||g.players[w.source].general?.versionKey!==offerById(proof.id).versionKey)
      throw Error("Invalid suspended payment");
    paidEquipment=proof.card+1;
  }
  if(!e&&q?.kind==="pick"&&q.options.some(o=>o.steps.some(step=>
    step.kind==="offer"&&offerById(step.id).when==="otherEnd")))throw Error("Mixed payment menu");
  if(e){
    if(q?.kind!=="pick"||q.options.length<2||e.stage!=="pay"&&e.stage!=="reply"||
      q.actor!==(e.stage==="reply"?e.target:e.actor)||e.target!==g.turn.seat)
      throw Error("Invalid offer menu");
    tag=paymentTag(e.stage);
    for(const [i,o] of q.options.entries()){
      const item=o.steps[0],pass=i===q.options.length-1;
      if(o.steps.length!==1||item?.kind!=="offer"||item.actor!==e.actor||item.target!==e.target||
        item.id!==e.id||item.turn!==turn||item.stage!==e.stage||pass!==(o.card===undefined))
        throw Error("Invalid payment continuation");
      if(item.stage==="pay"){
        if(w||item.cards.length!==Number(!pass)||item.cards[0]!==o.card)throw Error("Invalid price");
      }else if(item.stage!=="reply"||!w||w.source!==item.actor||w.target!==item.target||w.turn!==turn||
        item.cards.length!==1||item.cards[0]!==w.cost||item.card!==(o.card??null))
        throw Error("Invalid reply");
      if(!pass)choices.push(o.card!);
    }
  }
  return {tag,pending:paidEquipment===undefined?{}:{paidEquipment},ledger:{
    offerCosts:w?[w]:[],offerOutcomes:g.offerProof?[g.offerProof]:[],paymentChoices:choices,
  }};
}

// Each continuation must preserve the actor's entire selection prefix.
// The target of a pending action is set by a seat choice, never by text.
function continuation(a:Offer,e:OfferStep,stage:string,paid:number[],o:Option,last:boolean){
  const step=o.steps[0];
  if(!o.steps.length)return last&&(stage==="price"||stage==="target")&&
    o.card===undefined&&o.target===undefined;
  if(o.steps.length!==1||step?.kind!=="offer"||step.id!==a.id||step.actor!==e.actor||
    step.turn!==e.turn||o.card!==undefined&&o.target!==undefined)return false;
  if(stage==="price"||stage==="target"){
    if(step.stage==="choose")return stage==="price"&&o.card!==undefined&&
      step.target===-1&&same(step.cards,[...paid,o.card]);
    return step.stage==="pay"&&o.target!==undefined&&step.target===o.target&&same(step.cards,paid);
  }
  if(step.target!==e.target)return false;
  if(stage==="seats"){
    if(step.stage==="select")return o.target!==undefined&&same(step.cards,[...paid,o.target]);
    return step.stage==="confirm"&&o.card===undefined&&o.target===undefined&&
      (last?!step.cards.length:!!paid.length&&same(step.cards,paid));
  }
  if(step.stage!=="reply"&&step.stage!=="show"&&step.stage!=="inspect")return false;
  if(step.stage!==stage||step.card!==(o.card??null)||o.target!==undefined)return false;
  if(stage==="reply"&&a.response==="forceOwned"){
    if(step.card===null)return false;
  }else if(stage!=="inspect"&&last!==(step.card===null))return false;
  return same(step.cards,a.spend==="show"?[]:paid);
}

function ticketView(g:Game,e:OfferStep,a:Offer):Ticket{
  const q=g.prompt;
  if(e.turn!==g.turn.number||q?.kind!=="pick"||q.actor!==(e.stage==="reply"?e.target:e.actor)||
    g.players[e.actor]?.general?.versionKey!==a.versionKey)throw Error("Invalid offer owner");
  let stage:string=e.stage,paid=e.cards,target=e.target;
  if(e.stage==="select"||e.stage==="confirm"){
    stage="seats";if(e.stage==="select")paid=e.cards.slice(0,-1);
  }else if(e.stage==="choose"||e.stage==="pay"){
    stage=e.stage==="choose"||a.spend==="handSet"||a.spend==="basic"?"price":"target";
    if(e.stage==="choose"||a.spend==="basic")paid=e.cards.slice(0,-1);
    if(a.when==="action")target=-1;
  }else if(e.stage==="reply"&&a.response==="otherFamily"){
    const w=g.offerDecision;
    if(!w||w.actor!==e.actor||w.target!==target||w.skill!==a.key||w.turn!==g.turn.number||!w.shown.length)
      throw Error("Invalid family receipt");
    paid=w.shown;
  }
  const limit=stage==="seats"?g.players.length:g.scenario.cards.length;
  if(paid.some(id=>!Number.isSafeInteger(id)||id<0||id>=limit)||new Set(paid).size!==paid.length||
    stage==="show"&&paid.length)throw Error("Invalid offer selection");
  if(stage==="inspect"){
    const w=g.inspection;
    if(!w||w.actor!==e.actor||w.turn!==e.turn||w.target!==e.target||w.id!==e.id||paid.length)
      throw Error("Invalid inspection continuation");
  }
  const menu=q.options.map((o,i)=>{
    if(a.when!=="otherEnd"&&!continuation(a,e,stage,paid,o,i+1===q.options.length))
      throw Error("Invalid offer continuation");
    if(o.card!=null)return face(o.card);
    if(o.target!=null)return seat(o.target);
    const step=o.steps[0];
    if(step?.kind==="offer"&&step.stage==="confirm"&&step.cards.length)return confirm;
    if(step?.kind==="offer"&&step.stage==="inspect")return launch;
    return 0;
  });
  return {id:e.id,stage,owner:e.actor,target:target+1,paid,menu};
}

export function offerView(g:Game,first:Effect|undefined){
  const charge=chargeView(g,first),q=g.prompt;
  let ticket:Ticket|undefined,lockedAttack=0,tag=charge.tag;
  if(first?.kind==="offer"){
    const a=offerById(first.id);
    ticket=ticketView(g,first,a);
    tag=tag||actionTag(a,ticket.stage);
    if(a.spend==="attack"&&first.stage!=="choose"){
      if(first.cards.length!==1)throw Error("Missing committed attack");
      lockedAttack=first.cards[0]+1;
    }
  }else if(q?.kind==="pick"&&q.options.some(o=>o.steps.some(step=>step.kind==="offer"))){
    throw Error("Mixed offer menu");
  }
  return {...charge,ticket,lockedAttack,tag};
}
