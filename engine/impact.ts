import {counterFor} from "./skill-dsl/counter-book.ts";
import {effectsView} from "./atomic/comparison-wire.ts";
import {clearFor} from "./skill-dsl/delay-book.ts";
import {settlementFor} from "./skill-dsl/phase-book.ts";
import {claimFor} from "./skill-dsl/claim-book.ts";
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
  const route=e.kind==="claim"&&e.stage==="redirect"?"redirect":
    e.kind==="reserve"&&e.stage==="consent"?"prevent":
    e.kind==="hitReply"&&e.stage!=="bill"?interceptById(e.id).timing:undefined;
  if(!route||route==="distance"||route==="prepare"||!e.hit||typeof e.hit!=="object"||!("damage" in e.hit))return;
  return {route,index:0,source:e.hit.source,target:e.hit.target,amount:e.hit.damage};
}

export function intervened(t:Frame,source:number|null,target:number,amount:number){
  const p=t.people[target];
  if(!p||amount<=0)return false;
  if(effectsView(t).prevented.some(r=>r.owner===target&&r.source===source&&r.amount===amount))return true;
  return t.pilot.interruptions?.some(r=>{
    if(r.source!==source||r.target!==target||r.amount!==amount)return false;
    if(r.route==="shield")return p.edits[r.index]?.kind===3 && p.edits[r.index].value===amount;
    if(t.prompt!==2||r.index!==0)return false;
    if(r.route==="redirect")return t.actor===target&&t.pilot.tag==="claim-redirect"&&
      t.pilot.claimLedger?.window?.hit?.target===target&&t.pilot.claimLedger.window.hit.source===source&&t.pilot.claimLedger.window.hit.amount===amount;
    if(t.count!==2)return false;
    if(r.route==="prevent")return t.actor===target&&!!reserveFor("beforeHit",p.general);
    return source!==null&&t.actor===source&&(
      !!interceptAt(r.route,t.people[source]?.general));
  })??false;
}

// Each tracking program reads the same debits after replacement, prevention
// and armor. Resolve the public event separately from the private change id.
const watches=(v?:string)=>!!(settlementFor(v)||claimFor(v)||clearFor(v)||counterFor(v));
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function appliedView(g:Game):{applied?:Applied[]}{
  if(!g.players.some(p=>watches(p.general?.versionKey)))return {};
  const rows=g.applied??[];
  if(rows.length){
    const log=g.events.filter(e=>e.type==="damage").slice(-rows.length);
    if(rows.some((r,i)=>log[i]?.source!==r.source||log[i].actor!==r.target||
      log[i].amount!==r.amount||log[i].turn!==r.turn))throw Error("Detached applied damage");
  }
  return {applied:rows};
}

export function appliedMatches(s:Frame,t:Frame){
  const rows=t.pilot.applied;
  if(!t.people.some(p=>watches(p.general)))return rows===undefined;
  if(!rows)return false;
  const last=t.people.map(()=>-1);
  let turn=s.turn;
  for(const r of rows){
    const d=t.people[r.target]?.changes[r.index];
    if(r.source!==null&&(!natural(r.source)||r.source>=t.people.length)||
      ![r.index,r.target,r.turn,r.amount].every(natural)||r.turn<turn||r.turn>t.turn||
      r.index<=last[r.target]||d?.kind!==0||!r.amount||d.amount!==r.amount)return false;
    last[r.target]=r.index;turn=r.turn;
  }
  return rows.length===t.people.reduce((n,p)=>n+p.changes.filter(d=>d.kind===0).length,0);
}
