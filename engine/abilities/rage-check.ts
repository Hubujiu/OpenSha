import {accountOwner} from "./training.ts";
import type { Game,Player } from "../model.ts";
import { hand,stored,table } from "../movement.ts";
import { has } from "./loadout.ts";

// Export only the kind of open payment and (for an ordinary trick)
// the card already on the table. Never export hand choices.
export function rageBook(g:Game,p=g.players.find(t=>accountOwner(g,t,"fury"))) {
  if(!p)return null;
  const e=g.prompt?.kind==="pick"?g.prompt.options[0].steps[0]:null;
  const offer=e?.kind==="rage" && e.actor===p.seat?e:null;
  return {owner:p.seat,marks:p.rage??0,targets:p.breaches??[],
    burst:g.turn.seat===p.seat && g.turn.flags.includes("神愤"),
    price:offer?.name==="无前"?2:offer?.name==="神愤"?6:0,
    fee:offer?.name==="无谋"?offer.card:null,bill:g.ragePaid??null};
}

export function validRage(g:Game,t:Game,p:Player,q:Player) {
  const a=rageBook(g,p)!,b=rageBook(t,q)!,i=p.seat,r=b.bill;
  const price=r?.price??0;
  if(price>a.marks || !Number.isSafeInteger(b.marks) || b.marks<0)return false;
  if(a.fee!=null && (!r || price>1 || a.fee!==r.subject))return false;
  if(b.fee!=null && (!b.marks || t.prompt?.actor!==i || !t.resolving.includes(b.fee) ||
    t.scenario.cards[b.fee].family!=="锦囊"))return false;
  if(r){
    if(price===2 || price===6){
      if(a.price!==price || g.turn.seat!==i || g.prompt?.actor!==i || g.turn.phase!=="play")return false;
      if(price===2 && (!has(p,"无前") || i===r.subject || g.players[r.subject]?.life!=="alive" ||
          a.targets.includes(r.subject)))return false;
      if(price===6 && (!has(p,"神愤") || a.burst || r.subject!==i))return false;
    }else{
      if(g.scenario.cards[r.subject]?.family!=="锦囊")return false;
      const held=g.resolving.includes(r.subject) || t.transfers.some(m=>m.id===r.subject &&
        m.dst===table && (m.src===hand(i) || m.src===stored(i)));
      if(!held || a.fee==null && (price || a.marks))return false;
      if(!price && !t.changes[i].some(d=>d.kind===1 && d.amount===1))return false;
    }
  }
  const lost=q.life==="dead" || !!q.silenced;
  const same=g.turn.number===t.turn.number;
  if(b.burst!==(same && (a.burst || price===6)))return false;
  const targets=!same || lost || t.result!=null?[]:price===2?[...a.targets,r!.subject]:a.targets;
  if(b.targets.length!==targets.length || targets.some((n,j)=>b.targets[j]!==n))return false;
  if(lost)return b.marks===0;
  const gained=b.marks+price-a.marks;
  let limit=0;
  for(const h of t.settledHits??[])limit+=h.amount*(Number(h.source===i)+Number(h.target===i));
  // 缠怨 may mute awards at a single HP between two health transitions.
  return gained>=0 && (p.resent || q.resent?gained<=limit:gained===limit);
}
