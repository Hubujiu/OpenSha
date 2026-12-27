import {test,expect} from "nsh/test";
import {bench} from "./lab.ts";
import {choose,equip} from "./position.ts";
import {answerPacify,extraUses,fierceHit,fierceStrip,pacify,pingPhase,qiSunJian} from "../engine/abilities/msgs-13955.ts";
import type {DamageEffect} from "../engine/model.ts";

const owner={versionKey:qiSunJian.versionKey,actor:0};
test("[msgs-13955-classic-sk-13957] 平讨 refuses wrong owner, stale answers and hidden hand leaks",()=>{
  const g=bench(["张飞","赵云","吕布"],[[],["桃"],["杀"]]);
  const s=pingPhase(g,owner),seq=g.sequence,before=JSON.stringify([g,s]);
  for(const t of [null,0,5])expect(pacify(g,s,seq,t)).toBe(false);
  expect(pacify(g,{...s,versionKey:"msgs-13959-classic"},seq,1)).toBe(false);
  expect(pacify(g,s,seq-1,1)).toBe(false);
  expect(JSON.stringify([g,s])).toBe(before);
  expect(pacify(g,s,seq,1)).toBe(true);
  const [id]=g.players[1].hand;
  expect(answerPacify(g,s,seq,1,id)).toBe(undefined);
  expect(answerPacify(g,s,g.sequence,2,id)).toBe(undefined);
  expect(answerPacify(g,s,g.sequence,1,g.players[2].hand[0])).toBe(undefined);
  const [copy,state]=JSON.parse(JSON.stringify([g,s]));
  for(const [game,b] of [[g,s],[copy,state]]){
    expect(answerPacify(game,b,game.sequence,1,id)).toBe("gift");
    expect(answerPacify(game,b,game.sequence,1,id)).toBe(undefined);
    expect(pacify(game,b,game.sequence,2)).toBe(false);
    expect(extraUses(game,b)).toBe(1);
  }
  expect(JSON.stringify([g,s])).toBe(JSON.stringify([copy,state]));
  const next=g;
  expect(next.players[0].hand.includes(id)).toBe(true);
  expect(next.players[1].hand.length).toBe(0);
  expect(next.events.some(e=>e.seq>seq && "card" in e && e.card===id)).toBe(false);
  next.turn.phase="end";
  expect(extraUses(next,s)).toBe(0);
  expect(extraUses(g,pingPhase(g,owner))).toBe(0);
});

test("[msgs-13955-classic-sk-13957] 平讨 unrestricted virtual Slash with no material or quota",()=>{
  const g=bench(["张飞","吕布","赵云","马超"]);
  g.turn.attacks=3;
  const s=pingPhase(g,owner);
  expect(pacify(g,s,g.sequence,2)).toBe(true);
  expect(answerPacify(g,s,g.sequence,2,null)).toBe("slash");
  expect(g.turn.attacks).toBe(3);
  expect(g.resolving.length).toBe(0);
  expect(g.stack.some(e=>e.kind==="target" && e.use.target===2 && e.use.materials?.length===0)).toBe(true);
  expect(extraUses(g,s)).toBe(0);
});

test("[msgs-13955-classic-sk-13958] 绝烈 tied minima, direct Slash only, one bonus",()=>{
  const g=bench(["张飞","吕布","赵云"],[["杀"],[],["桃"]]);
  const hit:DamageEffect={kind:"damage",damage:1,target:1,source:0,nature:"fire",spread:true,slash:true};
  g.players[1].hp=2;
  expect(fierceHit(g,owner,hit)).toBe(false);
  g.players[0].hp=2;
  expect(fierceHit(g,owner,{...hit,slash:false})).toBe(false);
  expect(fierceHit(g,owner,{...hit,propagated:true})).toBe(false);
  expect(fierceHit(g,owner,hit)).toBe(true);
  expect(hit.damage).toBe(2);
  g.players[0].hp=4;
  g.players[1].hand.push(g.drawPile.pop()!);
  expect(fierceHit(g,owner,{...hit})).toBe(true);
});

test("[msgs-13955-classic-sk-13958] 绝烈 discard cost before random opposing card, cancellation",()=>{
  const g=bench(["张飞","吕布"],[["杀","桃"],["闪","杀"]]);
  equip(g,0,"八卦阵");
  const [card,heal]=g.players[0].hand,use={actor:0,target:1,card},id=g.players[0].equipment.armor!;
  g.prompt=null;
  const saved=JSON.stringify(g);
  expect(fierceStrip(g,owner,g.sequence,use,null)).toBe(false);
  expect(fierceStrip(g,owner,g.sequence,{...use,card:heal},id)).toBe(false);
  expect(fierceStrip(g,owner,g.sequence-1,use,id)).toBe(false);
  expect(JSON.stringify(g)).toBe(saved);
  g.stack.push({kind:"resume"});
  expect(fierceStrip(g,owner,g.sequence,use,id)).toBe(true);
  expect(g.discardPile.includes(id)).toBe(true);
  const prompt=JSON.parse(JSON.stringify(g)).prompt;
  expect(prompt.options[0].steps[0].card).toBe(null);
  const next=choose(g);
  expect(next.players[1].hand.length).toBe(1);
  expect(next.discardPile.length).toBe(2);
});
