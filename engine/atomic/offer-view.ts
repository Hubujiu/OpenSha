import {offerById} from "../skill-dsl/offer-book.ts";
import type {Game,Effect} from "../model.ts";
import {paymentTag} from "./offer-payment.ts";

// Bind each option before projecting the old compact choice codes. No label,
// voice line, branch name or client-supplied card authorizes the payment.
export function chargeView(g:Game,first:Effect|undefined){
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
