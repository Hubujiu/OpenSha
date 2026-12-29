import type {Effect,Game} from "../model.ts";
import {interceptAt} from "../skill-dsl/intercept-book.ts";

const tags={offer:"gateOffer",pay:"gatePay",target:"gateTarget"} as const;

// A payment can remove an equipment modifier. Record its effective colour
// *before* detach, then reconstruct the distance menu on the updated table.
export function preparationView(g:Game,first:Effect|undefined){
  const q=g.prompt,w=g.materialGate,reply=first?.kind==="gateReply"?first:undefined;
  const menu:number[]=[],receipt:number[]=[],ban:number[]=[];
  if(w||reply){
    const actor=g.turn.seat,turn=g.turn.number,a=interceptAt("prepare",g.players[actor].general?.versionKey);
    if(!a||w&&(w.actor!==actor||w.program!==a.id||w.turn!==turn))throw Error("Invalid preparation program");
    const paying=reply?.stage==="pay",choosing=reply?.stage==="target";
    if(!!w?.due!==(paying||choosing)||(w?.paid!==undefined)!==choosing||
      (w?.black!==undefined)!==choosing||reply?.stage==="offer"&&w||
      w?.ban&&(w.due||w.ban.turn!==turn))throw Error("Invalid preparation ticket");
    if(w?.paid!==undefined){
      if(!Number.isSafeInteger(w.paid)||typeof w.black!=="boolean")throw Error("Invalid payment evidence");
      receipt.push(w.paid,w.black?0:1);
    }
    if(w?.ban){
      if(typeof w.ban.black!=="boolean")throw Error("Invalid restriction colour");
      ban.push(w.ban.target,w.ban.black?0:1);
    }
    if(reply){
      if(q?.kind!=="pick"||q.actor!==actor||reply.stage==="offer"&&q.options.length!==2)
        throw Error("Invalid preparation menu");
      for(const [i,o] of q.options.entries()){
        const e=o.steps[0];
        if(o.steps.length!==1||e?.kind!=="gateReply"||e.id!==a.id||e.actor!==actor||e.turn!==turn||
          e.stage!==reply.stage||e.stage==="offer"&&e.accept!==(i===0)||
          e.stage==="pay"&&e.card!==o.card||e.stage==="target"&&e.target!==o.target)
          throw Error("Invalid preparation continuation");
        if(e.stage!=="offer")menu.push(e.stage==="pay"?e.card:e.target);
      }
    }
  }
  if(!reply&&q?.kind==="pick"&&q.options.some(o=>o.steps.some(e=>e.kind==="gateReply")))
    throw Error("Mixed preparation menu");
  return {tag:reply?tags[reply.stage]:"",
    ledger:{gateTurn:w?.turn??0,gatePaid:receipt,materialBan:ban,gateMenu:menu}};
}

export function preparationStage(tag:string){
  return tag===tags.offer?"offer":tag===tags.pay?"pay":tag===tags.target?"target":undefined;
}
