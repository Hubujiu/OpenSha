/** A converted card can remain on the table across decisions. The
 * physical card is never renamed. Record a single use until its first
 * departure from processing or a judgement zone, even within one move. */
import type { Command } from "./kernel.ts";
import type { Transfer } from "./movement.ts";

export type Receipt={id:number;kind:number};
const kinds=["乐不思蜀","兵粮寸断","闪电","无懈可击","酒","铁索连环"] as const;
export function beginUse(old:readonly Receipt[],c:Command):readonly Receipt[]{
  if((c.kind!==2 && c.kind!==6) || !c.name || c.choice===2658)return old;
  if(c.choice===2469 && c.costs.length===2 && c.costs[0]!==c.costs[1] &&
    ["杀","火杀","雷杀","闪","桃","酒"].includes(c.name)){
    // One virtual face, not two drinks. Mask the secondary raw face.
    return [...old,{id:c.costs[0],kind:c.name==="酒"?4:6},{id:c.costs[1],kind:6}];
  }
  if(c.costs.length!==1)return old;
  const k=kinds.findIndex(name=>name===c.name);
  return [...old,{id:c.costs[0],kind:k<0?kinds.length:k}];
}
export function carried(active:readonly Receipt[],moves:readonly Transfer[]):readonly Receipt[] {
  if(!active.length || !moves.length)return active;
  return active.filter(r=>moves.every(m=>m.id!==r.id || m.dst===2 ||
    (r.kind<3 && m.dst>=5 && (m.dst-5)%4===0)));
}
export function recognized(rs:readonly Receipt[],id:number,raw:string,face:typeof kinds[number]) {
  const r=rs.find(r=>r.id===id);
  return r ? kinds[r.kind]===face : raw===face;
}
export function legalDelay(rs:readonly Receipt[],id:number,kind:number,raw:string,oldDiamond:boolean) {
  if(kind<0 || kind>2)return false;
  const r=rs.find(r=>r.id===id);
  return r?r.kind===kind:raw===kinds[kind] || kind===0 && oldDiamond;
}
