// Deterministic decisions for the isolated four-seat replay only.
// Skill windows use the authorized actor's own options. These functions sit
// inside the engine fork, before certification. No client state is accepted.
import * as a from "./abilities/h108a.ts";
import * as b from "./abilities/h108b.ts";
import * as c from "./abilities/h108c.ts";
import assert from "node:assert/strict";

function other(g,i){return g.players.find(p=>p.life==="alive" && p.seat!==i)?.seat}
export function onPhase(g){
  const p=g.players.find(p=>p.general?.versionKey);
  if(!p)return;
  const i=p.seat,key=p.general.versionKey;
  if(!g.h108a && !g.h108b && !g.h108c){
    const args=[g,i,key,g.scenario.id+"/"+g.seed];
    assert.ok(a.bindA(...args)||b.bindB(...args)||c.bindC(...args));
  }
  if(i!==g.turn.seat)return;
  const t=other(g,i),phase=g.turn.phase;
  if(phase==="prepare" && g.h108a)a.xuewei(g,i,g.sequence,t);
  if(g.h108b){
    const binding=g.h108b.binding;
    if(phase==="play" && t!==undefined){
      if(g.players[t].hand.length)b.pactB(g,binding,i,g.sequence,{target:t,card:null});
      if(p.hp>1 && p.hand.length)b.breakB(g,binding,i,g.sequence,{target:t,card:p.hand[0]});
    }
    if(phase==="discard" && t!==undefined)b.revealB(g,binding,i,g.sequence,null);
    if(phase==="prepare"||phase==="end")b.fateB(g,binding,g.sequence);
    const viewer=g.h108b.pending?.actor;
    if(viewer!==undefined){
      const q=b.choicesB(g,binding,viewer);
      assert.ok(b.answerB(g,binding,viewer,g.sequence,q.kind==="top"?null:q.options.slice(0,q.count)));
    }
  }
  if(g.h108c && phase==="prepare")c.awaken(g,i);
}
export function onPlay(g){
  if(g.prompt?.kind!=="play")return;
  const i=g.prompt.actor,p=g.players[i],t=other(g,i);
  if(!p.general?.versionKey || t===undefined)return;
  if(g.h108a && a.tiansuan(g,i,g.sequence,a.lots,null)){
    assert.ok(a.assignLot(g,i,g.sequence,t));
    if(a.lotChoices(g,i)?.options.length)assert.ok(a.takeLot(g,i,g.sequence,0));
  }
  if(!g.h108c)return;
  if(p.general.name==="胡金定"){
    const id=p.hand.find(id=>g.scenario.cards[id].effect.kind==="attack");
    if(id!==undefined)c.giftSlash(g,i,c.saveC(g),t,id);
  }
  if(p.general.name==="赵统赵广" && p.hp<p.maxHp){
    for(const x of p.hand)for(const y of p.hand){
      const heal=c.yizanChoices(g,i,[x,y]).find(m=>m.as==="桃");
      if(heal){assert.ok(c.yizan(g,i,c.saveC(g),heal));return}
    }
  }
}
export function beforeEffect(g){
  if(g.h108a){a.weiDamage(g);a.lotDamage(g)}
}
export function onStep(g){
  if(g.h108a && g.events.at(-1)?.type==="heal")a.liangzhu(g,g.h108a.owner,g.sequence,"self");
  if(g.h108c?.versionKey==="msgs-2481-classic"){
    const i=g.h108c.owner;
    for(const id of g.h108c.marked)c.prayerLoss(g,i,id);
    c.pray(g,i,true);
  }
}
