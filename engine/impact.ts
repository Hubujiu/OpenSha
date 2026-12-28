import {reserveFor} from "./skill-dsl/reserve-book.ts";
import {interceptAt,interceptById} from "./skill-dsl/intercept-book.ts";
import type {DamageEffect,Effect,Game} from "./model.ts";
import type {Frame} from "./kernel.ts";

export type Hit={source:number|null;target:number;amount:number};
export type Applied=Hit&{turn:number;index:number};
export type Interruption=Hit&{route:"shield"|"redirect"|"prevent"|"enhance"|"replace";index:number};

export function applied(g:Game,e:DamageEffect,amount:number){
  const index=g.changes[e.target].length-1;
  (g.applied??=[]).push({source:e.source,target:e.target,amount,turn:g.turn.number,index});
  return index;
}
export function absorbed(g:Game,e:DamageEffect,amount:number){
  (g.absorbed??=[]).push({source:e.source,target:e.target,amount,route:"shield",index:g.edits[e.target].length-1});
}

/** Only the first offer for the exact suspended hit can justify a missing
 * health debit. A later cost, inspection or after-damage menu cannot. */
// Selection menus also project the pending hit for historical replays.
// Only the source seat can justify an initial enhancement or replacement.
export function suspended(e?:Effect):Interruption|undefined {
  if(!e||!("hit" in e))return;
  const route=e.kind==="mouCao"&&e.stage==="guard"?"redirect":
    e.kind==="reserve"&&e.stage==="consent"?"prevent":
    e.kind==="hitReply"&&e.stage!=="bill"?interceptById(e.id).timing:undefined;
  if(!route||route==="distance"||route==="prepare"||!e.hit||typeof e.hit!=="object"||!("damage" in e.hit))return;
  return {route,index:0,source:e.hit.source,target:e.hit.target,amount:e.hit.damage};
}

export function intervened(t:Frame,source:number|null,target:number,amount:number){
  const p=t.people[target];
  if(!p||amount<=0)return false;
  if(t.pilot.qianPrevented.some(r=>r.owner===target&&r.source===source&&r.amount===amount))return true;
  return t.pilot.interruptions?.some(r=>{
    if(r.source!==source||r.target!==target||r.amount!==amount)return false;
    if(r.route==="shield")return p.edits[r.index]?.kind===3 && p.edits[r.index].value===amount;
    if(t.prompt!==2||r.index!==0)return false;
    if(r.route==="redirect")return t.actor===target&&t.pilot.tag==="mou-guard"&&
      t.pilot.mouHit?.target===target&&t.pilot.mouHit.source===source&&t.pilot.mouHit.amount===amount;
    if(t.count!==2)return false;
    if(r.route==="prevent")return t.actor===target&&!!reserveFor("beforeHit",p.general);
    return source!==null&&t.actor===source&&(
      !!interceptAt(r.route,t.people[source]?.general));
  })??false;
}
