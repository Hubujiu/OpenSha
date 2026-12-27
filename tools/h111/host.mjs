// One pilot general per table. Choices use the deciding player's hand and
// public facts only. The server resolves blind selections and hidden draws.
import assert from "node:assert/strict";
import * as a from "./abilities/h111a.ts";
import * as b from "./abilities/h111b.ts";
import * as c from "./abilities/h111c.ts";
export function openHost(g){
  const p=g.players.find(p=>p.general?.versionKey);
  if(!p)return;
  const args=[g,p.seat,p.general.versionKey,g.scenario.id+"/"+g.seed];
  assert.ok(a.bindA(...args)||b.bindB(...args)||c.bindC(...args));
}
const peers=(g,i)=>g.players.filter(p=>p.seat!==i && p.life==="alive");
export function onPhase(g){
  const i=g.turn.seat,phase=g.turn.phase,h=b.bindingB(g);
  if(h?.versionKey==="msgs-4067-classic"){
    b.borderPhaseB(g,h,g.sequence);
    const q=b.penaltyOptionsB(g,h,i);
    if(q)assert.ok(b.penaltyB(g,h,i,g.sequence,q.cards.slice(0,q.count)));
    if(phase==="end" && i===h.owner)b.borderB(g,h,i,g.sequence,g.players[i].hand[0]??null);
  }
  if(g.h111c?.owner===i && phase==="prepare"){
    const picks=peers(g,i).filter(p=>p.hand.length).slice(0,2).map(p=>({seat:p.seat,card:"hand"}));
    c.xiansi(g,i,picks);
  }
}
export function endPlay(g,i){
  if(g.h111a?.owner!==i)return;
  const t=peers(g,i).find(p=>p.hand.length!==p.hp && p.hand.length+1!==p.hp);
  if(t && a.bingzheng(g,i,g.sequence,t.seat,"draw") && a.bingChoices(g,i))
    assert.ok(a.finishBing(g,i,g.sequence,null));
}
export function beforeEffect(g){
  const e=g.stack.at(-1),h=b.bindingB(g);
  if(g.h111a){
    if(e?.kind==="afterDamage" && a.fangHit(g))return true;
    const i=g.h111a.owner;
    if(e?.kind==="time" && e.point==="成为目标时" && a.sheyan(g,i,g.sequence,"remove",i))return true;
  }
  if(h){
    b.trackB(g,h);
    if(e?.kind==="time" && e.point==="成为目标后"){
      const card=g.players[h.owner].hand[0];
      if(card!=null)b.measureB(g,h,h.owner,g.sequence,{card,mode:"draw"});
    }
  }
  return false;
}
export function afterStep(g,e){
  const i=g.h111c?.owner;
  if(i!=null && e.kind==="time" && e.point==="指定目标后" && e.use.actor!==i)
    c.zhennan(g,i,e.use,g.players[i].hand[0]??null,e.use.actor);
}
export function steal(g,i){
  if(g.h111c?.owner!==i)return;
  const t=peers(g,i).find(p=>p.hand.length);
  if(t)c.shuyong(g,i,t.seat);
}
export function onPlay(g){
  if(g.prompt?.kind!=="play")return;
  const i=g.prompt.actor,h=b.bindingB(g),t=peers(g,i)[0];
  if(h && t && b.southB(g,h,i,g.sequence,t.seat)){
    const q=b.southOptionsB(g,h,t.seat);
    assert.ok(b.southUseB(g,h,t.seat,g.sequence,q.options[0]??null));
  }
  if(g.h111c?.owner===i && g.players[i].hp>1)c.xushen(g,i,1);
}
