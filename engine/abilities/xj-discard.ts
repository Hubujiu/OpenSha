// An owner can spend the last Ejian mark once during mandatory discard.
// The only interruption is rescue of that owner, before Xu Jing's draw.
import type {Frame,Command} from "../kernel.ts";
import {hand,deck,trash} from "../movement.ts";
const key="msgs-2584-classic";
const same=(a:number[],b:number[])=>a.length===b.length && a.every((n,i)=>n===b[i]);
const marked=(s:Frame)=>s.xj?.marks[s.owner]??[];
const rescue=(s:Frame)=>!!s.xj && s.phase===4 && s.prompt===5 && s.count===0 && s.demand===4 &&
  s.owner===s.patient && s.people[s.owner]?.life===1 && s.people[s.owner].hp===0 &&
  !marked(s).length && s.windows.length===1 && s.windows[0].kind===1 &&
  s.windows[0].subject===s.owner && s.windows[0].seats[0]===s.actor;
const credit=(s:Frame)=>rescue(s)?s.people[s.owner].hand.length+s.windows[0].seats.length:
  marked(s).length && s.people.some(a=>a.general===key && a.life===0)?7:0;
export function xuDiscard(s:Frame,t:Frame,c:Command):boolean|undefined{
  const i=s.owner,p=s.people[i],q=t.people[i],id=c.costs[0],aid=rescue(s);
  const giver=s.people.findIndex(a=>a.general===key && (aid?a.life!==2:a.life===0));
  const last=s.prompt===4 && giver>=0 && same(marked(s),[id]);
  const past=t.turn>s.turn || t.turn===s.turn && t.phase>4;
  if(!last && !aid){
    if(!past && (c.kind===4 || s.keji || s.prompt===4) && credit(s)!==credit(t))return false;
    return;
  }
  if(!q || s.qing.eligible || t.qing.eligible)return false;
  const first=t.transfers[0],loss=q.changes[0];
  if(last && !(c.kind===5 && s.actor===i && first?.src===hand(i) && first.dst===trash &&
    first.id===id && !first.bottom && loss?.kind===1 && loss.amount===1))return false;
  if(aid && c.kind!==6 && c.kind!==7)return false;
  if(giver<0)return false;
  if(!rescue(t)){
    const healed=aid && c.kind===6;
    if(healed){
      if(q.life!==0 || q.hp!==1 || loss?.kind!==2 || loss.amount!==1)return false;
      const size=p.hand.filter(card=>!c.costs.includes(card)).length+Number(giver===i);
      if(past?size>1:t.count!==size-1)return false;
    }else if(past && !(q.life===2 && q.changes[Number(last)]?.kind===4 && (aid || p.hp===1)))return false;
    if(!t.result && (giver!==i || q.life!==2) &&
       !t.transfers.some(m=>m.src===deck && m.dst===hand(giver) && !m.bottom))return false;
  }
  if(past)return !rescue(t);
  if(t.turn!==s.turn || t.owner!==i || t.phase!==4 || marked(t).length ||
     t.count+credit(t)>=s.count+credit(s))return false;
  const kept=last?p.hand.filter(card=>card!==id):p.hand;
  if(rescue(t)){
    const seats=t.windows[0].seats;
    if(!same(q.hand,kept))return false;
    if(last)return p.hp===1 && q.changes.length===1 && t.transfers.length===1;
    const old=s.windows[0].seats;
    return c.kind===7 && !t.transfers.length && !q.changes.length &&
      seats.length<old.length && same(seats,old.slice(-seats.length));
  }
  if(t.prompt!==4 || t.actor!==i || q.life!==0 || !t.count)return false;
  if(aid)return c.kind===6 && q.hp===1 && q.changes[0]?.kind===2 && q.changes[0].amount===1;
  const draw=t.transfers.at(-1)!;
  return p.hp>1 && q.hp===p.hp-1 && q.changes.length===1 &&
    draw.src===deck && draw.dst===hand(giver) && !draw.bottom &&
    t.transfers.slice(1,-1).every(m=>m.src===trash&&m.dst===deck) &&
    same(q.hand,i===giver?[...kept,draw.id]:kept) &&
    t.count===s.count+Number(i===giver);
}
