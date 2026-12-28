import type {Frame} from "../kernel.ts";
import {attached,hand,gear,delay,table,trash} from "../movement.ts";
import {guan} from "./guan-binding.ts";

// Mirror OpenSha.honorGate. Only the answer to a private choice moves honor.
export function honorGate(s:Frame,t:Frame,i:number){
  const p=s.people[i],q=t.people[i];
  if(p.general!==guan)return true;
  const controlled=s.actor===i && s.owner===i && s.prompt===2 && p.life===0;
  const moved=(id:number,src:number,dst:number)=>t.transfers.some(m=>m.id===id&&m.src===src&&m.dst===dst&&!m.bottom);
  const gained=q.fields.filter(id=>!p.fields.includes(id)),lost=p.fields.filter(id=>!q.fields.includes(id));
  if(!p.awakened && q.awakened){
    // Measure the actual exchange before a following judgement or death
    // can move the new pile again within the same revision.
    const given=t.transfers.filter(m=>m.src===table&&m.dst===attached(i)).map(m=>m.id);
    const taken=t.transfers.filter(m=>m.src===attached(i)&&m.dst===table).map(m=>m.id);
    return controlled && s.phase===0 && s.people.some(a=>a.life===2) &&
      given.length===taken.length && new Set([...given,...taken]).size===2*given.length &&
      given.every(id=>p.hand.includes(id)&&moved(id,hand(i),table)) &&
      taken.every(id=>p.fields.includes(id)&&moved(id,table,hand(i))) &&
      (q.life===2 ? q.fields.length===0 : gained.length===given.length&&lost.length===taken.length&&
        gained.every(id=>given.includes(id))&&lost.every(id=>taken.includes(id)));
  }
  if(q.life===2 || (!gained.length&&!lost.length))return true;
  if(!controlled||s.phase!==3)return false;
  if(gained.length===1&&!lost.length)return moved(gained[0],table,attached(i)) &&
    s.people.some((a,j)=>j!==i&&a.life===0&&(moved(gained[0],hand(j),table)||moved(gained[0],gear(j),table)));
  return !gained.length && lost.length===1 && p.awakened && moved(lost[0],attached(i),table) &&
    moved(lost[0],table,trash) && s.people.some((a,j)=>a.life===0 &&
      (a.equipment.some(n=>moved(n,gear(j),trash))||a.delays.some(n=>moved(n,delay(j),trash))));
}
