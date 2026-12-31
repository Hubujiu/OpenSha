import {paymentMenu,paymentPool,paymentStep} from "./offer-payment.ts";
import {discardRoute,paidPrefix,orderedDraws} from "./physical-cost.ts";
import {distribution} from "./distribution.ts";
import {actionEvidence,confirm,face,launch,same,seat} from "./offer-contract.ts";
import type {Ticket} from "./offer-contract.ts";
import {neutral} from "./set-check.ts";
import type {Frame,Command} from "../kernel.ts";
import type {Offer} from "../skill-dsl/offers.ts";
import {answerOps,offerFor,offerById,distinctFamily,rangeFlag} from "../skill-dsl/offer-book.ts";
import {catalog} from "../generated.ts";
import {offerAllowed,offerTargets,discardableHand} from "../intent.ts";

const hand=(i:number)=>3+4*i;

function unchanged(s:Frame,t:Frame){
  return s.owner===t.owner&&neutral(s,t)&&same(s.draw,t.draw)&&same(s.discard,t.discard)&&
    same(s.resolving,t.resolving);
}
function spent(t:Frame,owner:number,cards:number[]){
  return cards.every((id,i)=>{
    const m=t.transfers[i];return m?.id===id&&m.src===hand(owner)&&m.dst===1&&!m.bottom;
  });
}
function expected(s:Frame,a:Offer,w:Ticket):number[]|undefined{
  const {stage,owner,target,paid}=w,p=s.people[owner],t=s.people[target-1];
  if(!p||p.general!==a.versionKey||p.life!==0||s.prompt!==2||!s.count||
    s.actor!==(stage==="reply"?target-1:owner)||new Set(paid).size!==paid.length||
    stage!=="seats"&&paid.some(i=>!catalog[i]))return;
  if(a.when==="otherEnd")return paymentMenu(s,a,w);
  if(stage==="price"||stage==="target"){
    if(target||!offerAllowed(s,a))return;
    const seats=offerTargets(s,a,owner).map(seat);
    if(a.spend==="attack"){
      const ids=paymentPool(s,a,owner,"price");
      if(stage==="price"&&!paid.length)return [...ids.map(face),0];
      if(stage==="target"&&paid.length===1&&ids.includes(paid[0]))return [...seats,0];
    }else if(a.spend==="hp"&&stage==="target"&&!paid.length)return [...seats,0];
    else if(a.spend==="handSet"&&stage==="price"){
      const ids=discardableHand(s,owner,owner);
      if(paid.every(id=>ids.includes(id)))return [...(paid.length?seats:[]),...ids.filter(i=>!paid.includes(i)).map(face),0];
    }
    return;
  }
  if(stage==="seats"){
    if(a.when!=="ownerEnd"||target||s.phase!==5||s.owner!==owner||s.flags.includes(a.key))return;
    const seats=offerTargets(s,a,owner);
    if(!seats.length||!paid.every(i=>seats.includes(i)))return;
    return [...seats.filter(i=>!paid.includes(i)).map(seat),...(paid.length?[confirm]:[]),0];
  }
  if(!t||t.life!==0)return;
  if(stage==="show"&&a.spend==="show"&&!paid.length&&p.hand.length)return [...p.hand.map(face),0];
  if(stage==="inspect"&&a.response==="inspect"&&s.owner===owner&&s.phase===3&&owner!==target-1&&
    s.flags.includes(a.key)&&!paid.length&&t.hand.length){
    return t.hand.some(id=>catalog[id][0]==="闪")?[launch]:discardableHand(s,owner,target-1).map(face);
  }
  if(stage!=="reply"||!paid.length)return;
  if(a.response==="forceOwned"&&paid.length===1&&s.pilot.lockedAttack===paid[0]+1&&s.owner===owner&&
    owner!==s.actor&&s.phase===3&&s.discard.includes(paid[0])&&catalog[paid[0]]?.[6]===1)
    return paymentPool(s,a,s.actor,"reply").map(face);
  if(a.response==="otherFamily"){
    if(a.spend==="show"?(paid.length!==1||!p.hand.includes(paid[0])):(
      s.phase!==3||s.owner!==owner||s.actor===owner||!s.flags.includes(a.key)))return;
    const classes=paid.map(id=>catalog[id][1]);
    return [...discardableHand(s,s.actor,s.actor).filter(id=>distinctFamily(classes,catalog[id][1])).map(face),0];
  }
}
function valid(s:Frame,w:Ticket){
  const a=offerById(w.id),menu=expected(s,a,w);
  return !!menu&&s.count===menu.length&&same(w.menu,menu);
}
function follow(t:Frame,a:Offer,stage:string,owner:number,target:number,paid:number[]){
  const v=t.pilot.offer;
  return !!v&&v.id===a.id&&v.owner===owner&&v.stage===stage&&v.target===target+1&&same(v.paid,paid);
}
function resumed(s:Frame,t:Frame,c:Command){
  const prior=s.pilot.inspection,next=t.pilot.inspection,w=s.pilot.offer;
  if(w?.stage==="inspect"&&(!prior||next||prior.id!==w.id||prior.actor!==w.owner||prior.target+1!==w.target))return false;
  const view=t.pilot.offer;
  if(view?.stage==="inspect"&&(!next||next.id!==view.id||next.actor!==view.owner||next.target+1!==view.target))return false;
  if(!next)return true;
  const a=offerById(next.id);
  if(a.response!=="inspect"||next.actor!==t.owner||next.turn!==t.turn||next.actor===next.target||
    t.people[next.actor]?.general!==a.versionKey||!t.people[next.target]||next.depth<1||!t.flags.includes(a.key))return false;
  if(prior)return prior.id===next.id&&prior.actor===next.actor&&prior.target===next.target&&
    prior.turn===next.turn&&prior.depth===next.depth;
  return w?.stage==="target"&&w.id===next.id&&w.owner===next.actor&&w.menu[c.choice]===seat(next.target);
}
function familySettlement(s:Frame,t:Frame,a:Offer,w:Ticket,x:number){
  const actor=w.owner,target=w.target-1,p=s.people[actor];
  if(x&&!spent(t,target,[x-1]))return false;
  return answerOps(a,x===0).every(op=>{
    switch(op[0]){
      case "announce":return true;
      case "turnOver":return !x&&t.people[target].edits.some(edit=>edit.kind===7&&edit.value===actor);
      case "heal":{
        const amount=Math.min(op[1],Math.max(0,p.cap-p.hp));
        return !x&&(amount===0||t.people[actor].changes.some(h=>h.kind===2&&h.amount===amount));
      }
      case "draw":{
        const n=Math.min(op[2]==="priceCount"?w.paid.length:op[2],s.draw.length+s.discard.length);
        return !x&&op[1]!=="each"&&orderedDraws(t,Array<number>(n).fill(op[1]==="source"?actor:target));
      }
      default:return false;
    }
  });
}
export function offerMatches(s:Frame,t:Frame,c:Command){
  const w=s.pilot.offer,v=t.pilot.offer;
  if(!s.people[s.actor]||!actionEvidence(s)||!actionEvidence(t)||!paymentStep(s,t,c)||
    w&&!valid(s,w)||v&&!valid(t,v)||!resumed(s,t,c)||!distribution(s,t,c))return false;
  const act=c.kind===1?offerFor(c.name):undefined;
  if(act)return !w&&offerAllowed(s,act)&&unchanged(s,t)&&follow(t,act,act.spend==="hp"?"target":"price",s.actor,-1,[]);
  if(!w)return !v||v.stage==="seats"&&!v.paid.length||v.stage==="show"||
    v.stage==="price"&&offerById(v.id).when==="otherEnd"||v.stage==="inspect"&&!!s.pilot.inspection;
  const a=offerById(w.id),x=w.menu[c.choice],actor=w.owner,target=w.target-1;
  if(c.kind!==0||x===undefined)return false;
  if(a.when==="otherEnd")return !v||v.id!==w.id||
    w.stage==="reply"&&v.stage==="price"&&s.turn!==t.turn||
    w.stage==="price"&&x!==0&&follow(t,a,"reply",actor,target,[x-1]);
  if(w.stage==="seats"){
    if(x===0||x===confirm){
      return (t.turn!==s.turn||t.flags.includes(a.key))&&(!v||v.id!==w.id||t.turn!==s.turn);
    }
    return unchanged(s,t)&&follow(t,a,"seats",actor,-1,[...w.paid,x-201]);
  }
  if(w.stage==="price"||w.stage==="target"){
    if(!x)return !v&&t.prompt===3&&unchanged(s,t);
    if(x<201)return unchanged(s,t)&&follow(t,a,a.spend==="attack"?"target":"price",actor,-1,[...w.paid,x-1]);
    const seatId=x-201;
    if(a.spend==="hp"){
      const change=t.people[actor].changes[0];
      const alive=t.people[actor].life===0&&t.people[seatId].life===0;
      return change?.kind===1&&change.amount===1&&(t.turn!==s.turn||t.flags.includes(a.key))&&
        (!alive||!t.people[seatId].hand.length||follow(t,a,"inspect",actor,seatId,[])||
          t.pilot.inspection?.actor===actor&&t.pilot.inspection.target===seatId);
    }
    return spent(t,actor,w.paid)&&follow(t,a,"reply",actor,seatId,w.paid);
  }
  if(w.stage==="show")return !x?!v||v.id!==w.id:follow(t,a,"reply",actor,target,[x-1])&&!t.transfers.length;
  if(w.stage==="inspect"){
    if(x===launch)return t.flags.includes(rangeFlag(actor,target,s.turn));
    return spent(t,target,[x-1]);
  }
  if(w.stage!=="reply")return false;
  if(a.response==="otherFamily")return familySettlement(s,t,a,w,x);
  return a.response==="forceOwned"&&t.pilot.lockedAttack===0&&paidPrefix(t,discardRoute(s.people[target],target,x-1));
}
