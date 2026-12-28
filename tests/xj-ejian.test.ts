import {pilotIdentity} from "../standard/hero-pilot.ts";
import {expect,test} from "nsh/test";
import {setup,take} from "./position.ts";
import {resolveEffect} from "../engine/effects.ts";
import {useTimings} from "../engine/model.ts";
import type {Use} from "../engine/model.ts";
import {perspective} from "../engine/view.ts";
import {receive,hand} from "../engine/movement.ts";
import {detach,emit} from "../engine/zones.ts";
import {bind,hero} from "../engine/abilities/xj.ts";
import type {Board} from "../engine/abilities/xj.ts";
import {afterTrick,checkLoss,chooseEjian} from "../engine/abilities/xj-ejian.ts";

function start(){
  const g:Board=setup([["决斗","杀","南蛮入侵","乐不思蜀"]]);
  g.scenario=pilotIdentity(5,hero.versionKey);
  g.players[0].general=hero;
  expect(bind(g,0)).toBe(true);
  g.transfers=[];
  g.prompt=null;
  return g;
}
function finish(g:Board,targets=[1],slot=0){
  const u:Use={actor:0,card:g.players[0].hand[slot],target:targets[0]??null};
  emit(g,{type:"play",...u});
  resolveEffect(g,{kind:"time",point:useTimings[1],use:u});
  for(const target of targets)resolveEffect(g,{kind:"time",point:useTimings[2],use:{...u,target}});
  resolveEffect(g,{kind:"time",point:useTimings[11],use:u});
  return u;
}
function fork(g:Board){
  const q=g.prompt;
  if(q?.kind!=="pick")throw Error("expected 恶荐");
  g.prompt=null;
  g.revision++;
  g.transfers=[];
  return q;
}
function grant(g:Board){
  expect(afterTrick(g,finish(g))).toBe(true);
  expect(chooseEjian(g,fork(g),0)).toBe(true);
  return g.players[1].hand.at(-1)!;
}

test("[msgs-2584-classic-sk-2690] 恶荐 grants only to used targets, both piles, private identity and restored PRNG",()=>{
  for(const discard of [false,true]){
    const g=start();
    if(discard){
      const id=take(g,"杀","♠");
      g.discardPile=[id];
      g.drawPile=g.drawPile.filter(i=>g.scenario.cards[i].suit!=="♠");
    }
    const u=finish(g,[2,3,4],2);
    g.players[3].life="dead";
    expect(afterTrick(g,u)).toBe(true);
    const restored:Board=JSON.parse(JSON.stringify(g));
    for(const t of [g,restored]){
      const q=fork(t);
      expect(q.options.map(o=>o.target??null)).toEqual([2,4,null]);
      expect(chooseEjian(t,q,1)).toBe(true);
      const id=t.players[4].hand.at(-1)!;
      expect(t.scenario.cards[id].suit).toBe("♠");
      expect(t.xj?.marks?.[4]).toEqual([id]);
      expect(t.transfers).toEqual([{src:discard?1:0,dst:hand(4),id,bottom:false}]);
      const view=perspective(t,1);
      expect("xj" in view).toBe(false);
      expect("card" in view.events.at(-1)!).toBe(false);
      expect("hand" in view.players[4]).toBe(false);
      expect(chooseEjian(t,q,1)).toBe(false);
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(restored));
  }
});

test("[msgs-2584-classic-sk-2690] 恶荐 cancellation, wrong owner, forged targets, stale prompt, absent spades",()=>{
  const g=start();
  expect(afterTrick(g,finish(g,[1],1))).toBe(false);
  expect(afterTrick(g,finish(g,[]))).toBe(false);
  const u=finish(g,[1],3);
  expect(afterTrick(g,{...u,actor:1})).toBe(false);
  expect(afterTrick(g,u)).toBe(true);
  const q=fork(g);
  const before=JSON.stringify(g);
  expect(chooseEjian(g,{...q,actor:1},0)).toBe(false);
  expect(chooseEjian(g,{...q,options:[{...q.options[0],target:4},q.options[1]]},0)).toBe(false);
  expect(chooseEjian(g,q,-1)).toBe(false);
  g.revision++;
  expect(chooseEjian(g,q,0)).toBe(false);
  g.revision--;
  expect(JSON.stringify(g)).toBe(before);
  const rng=g.rng,seq=g.sequence;
  expect(chooseEjian(g,q,1)).toBe(true);
  expect(g.rng).toBe(rng);
  expect(g.sequence).toBe(seq);
  expect(g.xj?.marks).toBe(undefined);
  expect(afterTrick(g,u)).toBe(false);
  const t=start();
  t.drawPile=t.drawPile.filter(i=>t.scenario.cards[i].suit!=="♠");
  expect(afterTrick(t,finish(t))).toBe(false);
});

test("[msgs-2584-classic-sk-2690] 恶荐 last marked card leaving hand loses HP once, draws after loss, no transfer of mark",()=>{
  const g=start(),a=grant(g),b=grant(g);
  const p=g.players[1],hp=p.hp,count=g.players[0].hand.length;
  expect(checkLoss(g)).toBe(false);
  receive(g,g.players[2],a,detach(g,p,a));
  expect(checkLoss(g)).toBe(false);
  expect(g.xj?.marks?.[1]).toEqual([b]);
  expect(g.xj?.marks?.[2]).toEqual([]);
  resolveEffect(g,{kind:"discard",actor:2,card:a});
  expect(checkLoss(g)).toBe(false);
  resolveEffect(g,{kind:"discard",actor:1,card:b});
  const restored:Board=JSON.parse(JSON.stringify(g));
  for(const t of [g,restored]){
    expect(checkLoss(t)).toBe(true);
    expect(checkLoss(t)).toBe(false);
    const loss=t.stack.pop(),draw=t.stack.pop();
    if(loss?.kind!=="loseHp" || draw?.kind!=="draw")throw Error("loss/draw ordering");
    resolveEffect(t,loss);
    expect(t.players[1].hp).toBe(hp-1);
    expect(t.players[0].hand.length).toBe(count);
    resolveEffect(t,draw);
    expect(t.players[0].hand.length).toBe(count+1);
  }
  expect(JSON.stringify(restored)).toBe(JSON.stringify(g));
});

test("[msgs-2584-classic-sk-2690] 恶荐 last mark may enter dying before Xu Jing draws",()=>{
  const g=start(),id=grant(g);
  g.players[1].hp=1;
  const before=g.players[0].hand.length;
  resolveEffect(g,{kind:"discard",actor:1,card:id});
  expect(checkLoss(g)).toBe(true);
  const e=g.stack.pop();
  if(e?.kind!=="loseHp")throw Error("missing HP loss");
  resolveEffect(g,e);
  expect(g.players[1].life).toBe("dying");
  expect(g.players[0].hand.length).toBe(before);
  expect(g.stack.at(-1)?.kind).toBe("rescue");
  expect(g.stack.at(-2)?.kind).toBe("draw");
  expect(checkLoss(g)).toBe(false);
});

test("[msgs-2584-classic-sk-2690] losing permission before reply cannot grant a card or advance RNG",()=>{
  const g=start();
  expect(afterTrick(g,finish(g))).toBe(true);
  const q=fork(g);
  g.players[0].withheld="msgs-2584-classic/sk-2690";
  const before=JSON.stringify(g);
  expect(chooseEjian(g,q,0)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
});
