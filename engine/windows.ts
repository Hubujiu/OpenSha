import {seatRank} from "./seat-ring.ts";
import { recognized } from "./conversions.ts";
import type { Game, Use } from "./model.ts";
import type { Frame } from "./kernel.ts";
import { catalog } from "./generated.ts";

type Window = {kind:number; subject:number; seats:number[]; chain:number[]; cancelled:boolean};

function counter(use: Use, seats: number[], cancelled: boolean, chain?: Use[]): Window {
  return {kind:0,subject:use.target ?? use.actor,seats,cancelled,chain:chain?.map(c=>c.card) ?? []};
}
function rescue(subject: number, seats: number[]): Window {
  return {kind:1,subject,seats,cancelled:false,chain:[]};
}

export function windows(g: Game) {
  const list: Window[] = [];
  const q = g.prompt;
  if (q?.kind === "counter") list.push(counter(q.use,[q.actor,...q.rest],q.cancelled,q.chain));
  if (q?.kind === "rescue") list.push(rescue(q.target,[q.actor,...q.rest]));
  for (let i=g.stack.length-1;i>=0;i--) {
    const e = g.stack[i];
    if (e.kind === "counter") list.push(counter(e.use,e.seats,e.cancelled,e.chain));
    if (e.kind === "rescue") list.push(rescue(e.target,e.seats));
  }
  return list;
}

export function validWindows(s: Frame): boolean {
  const top = s.windows[0], n = s.people.length;
  const seat = (i:number) => Number.isSafeInteger(i) && i >= 0 && i < n;
  if (s.result && top) return false;
  if (s.demand === 3 && (top?.kind !== 0 || top.seats[0] !== s.actor)) return false;
  if (s.demand === 4 && (top?.kind !== 1 || top.seats[0] !== s.actor || top.subject !== s.patient)) return false;
  const seen = new Set<number>();
  for (const w of s.windows) {
    if (!seat(w.subject)) return false;
    let last = -1;
    for (const i of w.seats) {
      if(!seat(i))return false;
      const rank = seatRank(n,s.owner,i,s.seatRing);
      if (!seat(i) || rank <= last) return false;
      last = rank;
    }
    if (w.kind === 0) {
      if (w.cancelled !== (w.chain.length%2 === 1)) return false;
      for (const i of w.chain) {
        if (seen.has(i) || !s.resolving.includes(i) || !recognized(s.receipts,i,catalog[i]?.[0],"无懈可击")) return false;
        seen.add(i);
      }
    } else if (w.kind !== 1 || w.chain.length || w.cancelled) return false;
  }
  return s.people.every((p,i)=>p.pending === s.windows.some(w=>w.kind === 1 && w.subject === i));
}
