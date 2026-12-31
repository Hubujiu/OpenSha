import type {Frame,Command} from "../kernel.ts";
import type {Offer} from "../skill-dsl/offers.ts";
import {answerOps,offerProgram} from "../skill-dsl/offer-book.ts";

export type Ticket={id:number;stage:string;owner:number;target:number;paid:number[];menu:number[]};
export const confirm=301,launch=302;
export const seat=(i:number)=>i+201;
export const face=(i:number)=>i+1;
export const same=(xs:readonly number[],ys:readonly number[])=>xs.length===ys.length&&xs.every((x,i)=>x===ys[i]);

const tags=["attackPrice","attackTarget","compulsoryReply","familyReply"];
export function actionTag(a:Offer,stage:string){
  if(a.response==="forceOwned")return stage==="price"?tags[0]:stage==="target"?tags[1]:tags[2];
  return a.spend==="handSet"&&stage==="reply"?tags[3]:"";
}

// Bind the short wire signature to the full program window. In particular,
// changing an action index must not leave a different card locked for payment.
export function actionEvidence(s:Frame){
  const p=s.pilot,w=p.offer,a=w&&offerProgram(w.id);
  if(w&&!a)return false;
  const tag=w&&a?actionTag(a,w.stage):"";
  const price=w&&a?.spend==="attack"&&w.stage!=="price"&&w.paid.length?w.paid[0]+1:0;
  return p.lockedAttack===price&&(tag?p.tag===tag:!tags.includes(p.tag));
}

export function replyFlip(s:Frame,c:Command,i:number){
  const w=s.pilot.offer;
  if(!w||i!==s.actor||s.owner===i||w.stage!=="reply"||s.owner!==w.owner||w.target!==i+1||
    !w.paid.length||s.prompt!==2||s.phase!==3||w.menu.length!==s.count||
    c.kind!==0||c.choice+1!==s.count||w.menu[c.choice]!==0||!actionEvidence(s))return false;
  const a=offerProgram(w.id),p=s.people[w.owner];
  return !!a&&a.when==="action"&&a.response==="otherFamily"&&p?.general===a.versionKey&&p.life===0&&
    s.people[i]?.life===0&&s.flags.includes(a.key)&&answerOps(a,true).some(op=>op[0]==="turnOver");
}
