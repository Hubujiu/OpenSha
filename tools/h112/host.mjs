// Deterministic choices in a single-version pilot. Blind choices use public
// hand sizes only. Only the bribed seat receives the owner's offer.
import assert from "node:assert/strict";
import * as a from "./abilities/h112a.ts";
import * as b from "./abilities/h112b.ts";
import * as c from "./abilities/h112c.ts";

export function openHost(g){
  const p=g.players.find(p=>p.general?.versionKey);
  if(!p)return;
  const args=[g,p.seat,p.general.versionKey,g.scenario.id+"/"+g.seed];
  assert.ok(a.bindA(...args)||b.bindB(...args)||c.bindC(...args));
}
const peers=(g,i)=>g.players.filter(p=>p.seat!==i && p.life==="alive");
export function start(g){
  g.h112Start=g.transfers.length;
  if(g.h112a)a.fulinStart(g);
}
export function sync(g){
  if(g.h112a)a.fulinSync(g);
}
export function onPhase(g){
  const i=g.turn.seat,phase=g.turn.phase,h=b.bindingB(g);
  if(phase==="discard" && g.h112a)a.fulinDiscard(g,i);
  if(h?.owner===i && phase==="end"){
    const opts=b.courtOptionsB(g,h,i);
    if(opts.length)b.courtB(g,h,i,g.sequence,opts.slice(0,1));
  }
  if(g.h112c?.owner===i){
    if(phase==="prepare")c.fumian(g,i,"draw");
    if(phase==="end")c.daiyan(g,i,peers(g,i)[0]?.seat??null);
  }
}
export function extraDraw(g){
  return g.h112c?.owner===g.turn.seat?c.fumianDraw(g,g.turn.seat):0;
}
export function beforeEffect(g){
  const e=g.stack.at(-1),h=b.bindingB(g);
  if(g.h112a && e?.kind==="phaseBody" && e.phase==="draw")
    a.duliangDraw(g,g.turn.seat);
  if(h && e?.kind==="applyDamage" && e.hit.target===h.owner){
    const card=g.players[h.owner].hand[0];
    if(card!=null && b.bribeB(g,h,h.owner,g.sequence,[card])){
      assert.ok(b.replyB(g,h,e.hit.source,g.sequence,{take:card}));
      assert.ok(!g.stack.includes(e));
      return true;
    }
  }
  return false;
}
export function onPlay(g){
  const i=g.turn.seat,t=peers(g,i).find(p=>p.hand.length);
  if(g.h112a?.owner===i && t)a.duliang(g,i,g.sequence,t.seat,"later");
}
