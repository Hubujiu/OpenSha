import type { Game } from "../model.ts";
import type { Seat } from "../cards.ts";

/** Damage already paid may wait through a rescue or other nested choices.
 * Keep these small receipts out of public views and saved commands. */
export type Hit={source:Seat|null;target:Seat;amount:number};
export function waitingHits(g:Game):Hit[] {
  const pending:Hit[]=[];
  for(const e of g.stack)if(e.kind==="afterDamage" && !e.reaction)
    pending.push({source:e.source,target:e.actor,amount:e.amount});
  return pending;
}

function same(a:Hit,b:Hit){
  return a.target===b.target && a.source===b.source && a.amount===b.amount;
}

export function validHits(g:Game,t:Game) {
  const hits=t.hits??[],settled=t.settledHits??[];
  if(hits.some(h=>!t.players[h.target] || h.source!==null && !t.players[h.source]))return false;
  for(const [i,ds] of t.changes.entries()){
    let k=0;
    for(const d of ds)if(d.kind===0){
      while(k<hits.length && hits[k].target!==i)k++;
      if(hits[k++]?.amount!==d.amount)return false;
    }
    if(hits.some((h,j)=>j>=k && h.target===i))return false;
  }
  const available=waitingHits(g).concat(hits),pending=waitingHits(t);
  if(t.result!==null && pending.length)return false;
  let cursor=0;
  for(const h of pending){
    while(cursor<available.length && !same(h,available[cursor]))cursor++;
    if(cursor===available.length)return false;
    available.splice(cursor,1);
  }
  for(const h of settled){
    const i=available.findIndex(x=>same(x,h));
    if(i<0)return false;
    available.splice(i,1);
  }
  // A decisive death cancels the remaining continuation stack.
  return t.result!==null || !available.length;
}
