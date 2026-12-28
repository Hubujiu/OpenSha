import {repeatFor,atPosition} from "./skill-dsl/sequence-book.ts";
import {tagged} from "./skill-dsl/progress-book.ts";
import {catalog} from "./generated.ts";
/** A converted card can remain on the table across decisions. The
 * physical card is never renamed. Record a single use until its first
 * departure from processing or a judgement zone, even within one move. */
import type { Command,Frame } from "./kernel.ts";
import type { Transfer } from "./movement.ts";

export type Receipt={id:number;kind:number};
const kinds=["乐不思蜀","兵粮寸断","闪电","无懈可击","酒","铁索连环"] as const;
export function beginUse(old:readonly Receipt[],c:Command):readonly Receipt[]{
  if((c.kind!==2 && c.kind!==6) || !c.name)return old;
  const form=tagged(c.choice);
  if(form&&c.costs.length===form.cost[1]&&c.costs.length>1&&new Set(c.costs).size===c.costs.length&&
    catalog.some(row=>row[1]===0&&row[0]===c.name)){
    // One virtual face, not two drinks. Mask the secondary raw face.
    const index=kinds.findIndex(name=>name===c.name);
    return [...old,...c.costs.map((id,i)=>({id,kind:i===0&&index>=0?index:kinds.length}))];
  }
  if(c.costs.length!==1)return old;
  const k=kinds.findIndex(name=>name===c.name);
  return [...old,{id:c.costs[0],kind:k<0?kinds.length:k}];
}
/** A menu declaration pays its material from the previous decision, just
 * like a direct play. The host never infers a face from localized text. */
export function frameUse(s:Frame,c:Command):readonly Receipt[]{
  const menu=s.pilot.declaration;
  if(menu && c.kind===0 && c.choice<menu.cards.length)
    return beginUse(s.receipts,{...c,kind:2,name:menu.name,costs:[menu.cards[c.choice]]});
  return beginUse(s.receipts,c);
}
export function declarationOK(s:Frame,c:Command,t:Frame){
  const m=s.pilot.declaration;if(!m)return true;
  const p=s.people[s.actor],card=m.cards[c.choice];
  const payment=t.transfers.find(x=>x.id===card),plan=repeatFor(p.general);
  return c.kind===0&&c.choice<=m.cards.length&&s.prompt===2&&s.phase===5&&s.actor===s.owner&&
    !!plan&&p.life===0&&m.cards.length>0&&m.cards.length+1===s.count&&
    atPosition(plan,m.prior,m.position)===m.name&&m.cards.every(id=>p.hand.includes(id))&&
    (card===undefined||payment?.src===3+4*s.actor&&payment.dst===2&&!payment.bottom);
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
