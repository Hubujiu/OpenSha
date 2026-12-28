import {distribution} from "./distribution.ts";
import type {Game,Effect} from "../model.ts";
import type {Frame,Command} from "../kernel.ts";
import type {Offer} from "../skill-dsl/offers.ts";
import {offerFor,offerById,distinctFamily,rangeFlag} from "../skill-dsl/offer-book.ts";
import {catalog} from "../generated.ts";
import {offerAllowed,offerTargets,discardableHand} from "../intent.ts";

type Ticket={id:number;stage:string;owner:number;target:number;paid:number[];menu:number[]};
const seat=(i:number)=>i+201;
const face=(i:number)=>i+1;
const hand=(i:number)=>3+4*i;
const confirm=301,launch=302;
const same=(xs:readonly number[],ys:readonly number[])=>xs.length===ys.length&&xs.every((x,i)=>x===ys[i]);

// Only the certificate sees this receipt. The client still receives just
// the current seat's local options, and saves contain only stamped choices.
export function offerView(g:Game,e:Effect|undefined):Ticket|undefined{
  if(e?.kind!=="offer"||g.prompt?.kind!=="pick")return;
  const a=offerById(e.id);
  let stage:string=e.stage,paid=e.cards,target=e.target;
  if(e.stage==="select"||e.stage==="confirm"){
    stage="seats";if(e.stage==="select")paid=e.cards.slice(0,-1);
  }else if(e.stage==="choose"||e.stage==="pay"){
    stage=e.stage==="choose"||a.spend==="handSet"||a.spend==="basic"?"price":"target";
    if(e.stage==="choose"||a.spend==="basic")paid=e.cards.slice(0,-1);
    if(a.when==="action")target=-1;
  }else if(e.stage==="reply"&&g.offerDecision?.skill===a.key)paid=g.offerDecision.shown;
  const menu=g.prompt.options.map(o=>{
    if(o.card!=null)return face(o.card);
    if(o.target!=null)return seat(o.target);
    const step=o.steps[0];
    if(step?.kind==="offer"&&step.stage==="confirm"&&step.cards.length)return confirm;
    if(step?.kind==="offer"&&step.stage==="inspect")return launch;
    return 0;
  });
  return {id:e.id,stage,owner:e.actor,target:target+1,paid,menu};
}

function unchanged(s:Frame,t:Frame){
  return s.turn===t.turn&&s.phase===t.phase&&s.actor===t.actor&&t.owner===s.owner&&!t.transfers.length&&
    s.flags.length===t.flags.length&&s.flags.every((f,i)=>f===t.flags[i])&&s.people.every((p,i)=>{
      const q=t.people[i];return !q.changes.length&&!q.edits.length&&p.hp===q.hp&&p.cap===q.cap&&p.life===q.life&&
        same(p.hand,q.hand)&&same(p.equipment,q.equipment)&&same(p.delays,q.delays)&&same(p.storage,q.storage);
    });
}
function spent(t:Frame,owner:number,cards:number[]){
  return cards.every((id,i)=>{
    const m=t.transfers[i];return m?.id===id&&m.src===hand(owner)&&m.dst===1&&!m.bottom;
  });
}
function expected(s:Frame,a:Offer,w:Ticket):number[]|undefined{
  const {stage,owner,target,paid}=w,p=s.people[owner],t=s.people[target-1];
  if(!p||p.general!==a.versionKey||p.life!==0||s.prompt!==2||!s.count||
    s.actor!==(stage==="reply"?target-1:owner)||new Set(paid).size!==paid.length)return;
  if(stage==="price"&&a.spend==="basic"){
    if(paid.length||!t||target!==s.owner+1||owner===s.owner||s.phase!==5)return;
    return [...p.hand.filter(i=>catalog[i][1]===0).map(face),0];
  }
  if(stage==="price"||stage==="target"){
    if(target||!offerAllowed(s,a))return;
    const seats=offerTargets(s,a,owner).map(seat);
    if(a.spend==="attack"){
      const ids=p.hand.filter(i=>catalog[i][6]===1);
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
  if(a.response==="forceOwned"&&paid.length===1&&s.pilot.pangCost===paid[0]+1&&s.owner===owner&&
    owner!==s.actor&&s.phase===3&&catalog[paid[0]][6]===1)return [...t.hand,...t.equipment].map(face);
  if(a.response==="equipment"&&paid.length===1&&paid[0]===s.pilot.yuePending[0]?.cost)
    return [...t.hand.filter(id=>catalog[id][1]===3),...t.equipment].map(face).concat(0);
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
export function offerMatches(s:Frame,t:Frame,c:Command){
  const w=s.pilot.offer,v=t.pilot.offer;
  if(w&&!valid(s,w)||v&&!valid(t,v)||!resumed(s,t,c)||!distribution(s,t,c))return false;
  const act=c.kind===1?offerFor(c.name):undefined;
  if(act)return !w&&offerAllowed(s,act)&&unchanged(s,t)&&follow(t,act,act.spend==="hp"?"target":"price",s.actor,-1,[]);
  if(!w)return !v||v.stage==="seats"&&!v.paid.length||v.stage==="show"||
    v.stage==="price"&&offerById(v.id).when==="otherEnd"||v.stage==="inspect"&&!!s.pilot.inspection;
  const a=offerById(w.id),x=w.menu[c.choice],actor=w.owner,target=w.target-1;
  if(c.kind!==0||x===undefined)return false;
  if(w.stage==="price"&&a.spend==="basic"){
    // The equipment receipt also certifies the draw span or damage proposal.
    return !x?!v||v.id!==w.id:!v||v.id!==w.id||follow(t,a,"reply",actor,target,[x-1]);
  }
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
  if(a.response==="otherFamily"){
    if(x)return spent(t,target,[x-1]);
    if(a.spend==="show")return s.people[actor].hp>=s.people[actor].cap||
      t.people[actor].changes.some(h=>h.kind===2&&h.amount===1);
    const n=Math.min(w.paid.length,s.draw.length+s.discard.length);
    const moves=t.transfers.filter(m=>m.src!==1||m.dst!==0).slice(0,n);
    return t.people[target].edits.some(edit=>edit.kind===7&&edit.value===actor)&&moves.length===n&&
      moves.every(m=>m.src===0&&m.dst===hand(target));
  }
  if(a.response==="forceOwned"){
    const id=x-1,p=s.people[target],held=p.hand.includes(id);
    const offset=!held&&catalog[id][4]==="treasure"?p.storage.length:0,m=t.transfers[offset];
    return m?.id===id&&m.src===hand(target)+Number(!held)&&m.dst===1;
  }
  return a.response==="equipment";
}
