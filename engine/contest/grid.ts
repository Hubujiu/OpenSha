import type { Game } from "../model.ts";
import type { Seat } from "../cards.ts";

export const formation=[5,9,10,14,15,19] as const;
export const coordinate=(cell:number)=>"ABCDE"[cell%5]+(1+Math.floor(cell/5));

export function gridDistance(a:number,b:number) {
  return Math.abs(a%5-b%5)+Math.abs(Math.floor(a/5)-Math.floor(b/5));
}
const occupiedByOthers=(g:Game,s:Seat)=>new Set(g.players.filter(p=>p.life!=="dead" && p.seat!==s)
  .map(p=>g.contest!.cells[p.seat]));

/** A path may turn once, but never jumps over an occupied cell or wraps a row. */
export function reachable(g:Game,s:Seat) {
  const start=g.contest!.cells[s], occupied=occupiedByOthers(g,s);
  const choices=new Set<number>();
  for(let i=0;i<2;i++) {
    for(const a of i===0?[start]:Array.from(choices))
      for(const b of [a-5,a+5,a-1,a+1])
        if(b>=0 && b<25 && b!==start && !occupied.has(b) && gridDistance(a,b)===1) choices.add(b);
  }
  return [...choices];
}

/** Find the closest free cell, with row-major tie breaking for replay. */
export function reenter(g:Game,s:Seat) {
  const cells=g.contest!.cells, home=formation[(s-g.first+cells.length)%cells.length];
  const taken=occupiedByOthers(g,s);
  let dest=-1;
  for(let i=0;i<25;i++) if(!taken.has(i) && (dest<0 || gridDistance(home,i)<gridDistance(home,dest)))dest=i;
  if(dest<0) throw Error("Grid full");
  cells[s]=dest;
}
