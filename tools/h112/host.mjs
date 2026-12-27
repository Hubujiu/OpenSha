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
    if(opts.length){
      const picks=alternate(g)?opts.filter((x,j)=>opts.findIndex(y=>y.target===x.target)===j):opts.slice(0,1);
      assert.ok(b.courtB(g,h,i,g.sequence,picks));
      if(picks.length>1)record(g,"3404.multi");
    }
  }
  if(g.h112c?.owner===i){
    if(phase==="prepare"){
      const choice=alternate(g) && g.h112c.blessing?.choice!=="red"?"red":"draw";
      const bonus=c.fumian(g,i,choice);
      if(choice==="red" && bonus)g.turn.flags.push("h112.red");
      if(bonus===2)record(g,"3413.switch");
    }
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
      if(alternate(g) && pay(g,h,e))return false;
      assert.ok(b.replyB(g,h,e.hit.source,g.sequence,{take:card}));
      assert.ok(!g.stack.includes(e));
      return true;
    }
  }
  return false;
}
export function onPlay(g){
  const i=g.turn.seat,t=peers(g,i).find(p=>p.hand.length);
  if(g.h112a?.owner===i && t && alternate(g))return look(g,i,t.seat);
  if(g.h112a?.owner===i && t)a.duliang(g,i,g.sequence,t.seat,"later");
}

// A separate scenario selects the alternative policies. Its private receipt
// contains only branch labels and revisions, never selected hidden cards.
const alternate=g=>g.scenario.id.startsWith("h112-alt-");
function record(g,label){
  g.h112Proof=[...g.h112Proof??[],{label,at:g.revision}];
}
function look(g,i,target){
  if(!a.duliang(g,i,g.sequence,target))return;
  assert.equal(a.finishDuliang(g,target,g.sequence,"look"),false);
  assert.ok(a.finishDuliang(g,i,g.sequence,"look"));
  const ids=a.duliangView(g,target);
  assert.equal(ids.length,2);
  for(const p of g.players)if(p.seat!==target)assert.equal(a.duliangView(g,p.seat),undefined);
  for(const id of ids)if(g.scenario.cards[id].family==="基本")assert.ok(g.players[target].hand.includes(id));
  const returned=ids.filter(id=>g.scenario.cards[id].family!=="基本");
  assert.deepEqual(g.drawPile.slice().reverse().slice(0,returned.length),returned);
  record(g,"2998.look");
}
function pay(g,h,e){
  const i=e.hit.source,q=b.bribeOptionsB(g,h,i);
  if(q.costs.length<q.count)return false;
  for(const p of g.players)if(p.seat!==i)assert.equal(b.bribeOptionsB(g,h,p.seat),undefined);
  const ids=q.costs.slice(0,q.count);
  assert.equal(b.replyB(g,h,i,g.sequence,{discard:[]}),false);
  assert.ok(b.replyB(g,h,i,g.sequence,{discard:ids}));
  assert.ok(ids.every(id=>g.discardPile.includes(id)));
  assert.equal(g.stack.at(-1),e);
  assert.equal(b.bribeB(g,h,h.owner,g.sequence,null),false);
  record(g,"3405.discard");
  return true;
}
export function redMenu(g,list){
  const h=g.h112c,s=h?.blessing;
  if(!alternate(g)||s?.choice!=="red"||s.spent||s.turn!==g.turn.number||h.owner!==g.prompt.actor)return;
  const base=list.filter(x=>x.type==="play" && !x.as && !x.materials && !x.extra && x.target!=null &&
    ["♥","♦"].includes(g.scenario.cards[x.card].suit) &&
    g.scenario.cards[x.card].effect.kind==="attack" && g.scenario.cards[x.card].effect.aim==="other");
  for(const x of base)for(const y of base)if(x.card===y.card && x.target!==y.target)
    list.push({...x,extra:[y.target]});
}
export function redPlay(g,q,x){
  if(!alternate(g)||!x.extra?.length||g.h112c?.owner!==x.actor||
     g.scenario.cards[x.card].effect.kind!=="attack"||g.h112c.blessing?.choice!=="red"||
     g.h112c.blessing.spent||!["♥","♦"].includes(g.scenario.cards[x.card].suit))return false;
  const {extra,...base}=x;
  base.at=g.revision; // Native transition has already advanced the cursor.
  g.prompt=q;
  if(c.fumianRed(g,x.actor,c.saveC(g),base,extra)){
    assert.ok(g.h112c.blessing.spent);
    assert.equal(g.transfers.filter(m=>m.id===x.card && m.dst===2).length,1);
    g.turn.flags.push("h112.spent");
    record(g,"3413.red");
    return true;
  }
  g.prompt=null;
  throw Error("invalid extra target");
}
