import {expect,test} from "nsh/test";
import {bench,fixture} from "./lab.ts";
import {take,equip} from "./position.ts";
import {damageFace,decideStop,decisionPhase,edgeTarget,resumeStop,rouse,yuanGaoShun} from "../engine/abilities/msgs-16607.ts";

const owner={actor:0,versionKey:yuanGaoShun.versionKey};
function preparation(){
  const g=bench(["张飞","赵云","吕布"],[["桃","闪","杀","火攻","决斗","闪电","万箭齐发","南蛮入侵"],[],[]]);
  equip(g,0,"青龙偃月刀");
  const id=take(g,"无中生有");
  g.drawPile.push(id);
  return {g,s:decisionPhase(g,owner),id};
}

test("[msgs-16607-classic-sk-16657] 决止 atomic cancellation, wrong version, stale and self duel",()=>{
  const {g,s}=preparation(),saved=JSON.stringify([g,s]);
  expect(decideStop(g,s,g.sequence,null)).toBe(false);
  expect(decideStop(g,s,g.sequence-1,{kind:"recover"})).toBe(false);
  expect(decideStop(g,s,g.sequence,{kind:"duel",target:0})).toBe(false);
  expect(decideStop(g,{...s,versionKey:"msgs-16520-classic"},g.sequence,{kind:"recover"})).toBe(false);
  expect(JSON.stringify([g,s])).toBe(saved);
  g.turn.phase="end";
  expect(decideStop(g,s,g.sequence,{kind:"recover"})).toBe(false);
});

test("[msgs-16607-classic-sk-16657] 决止 draw, heal, discard damage hand only, independent budgets and replay",()=>{
  const {g,s,id}=preparation();
  g.players[0].hp=2;
  const seq=g.sequence,[copy,state]=JSON.parse(JSON.stringify([g,s]));
  for(const [x,y] of [[g,s],[copy,state]]){
    expect(decideStop(x,y,seq,{kind:"recover"})).toBe(true);
    expect(x.players[0].hp).toBe(2);
    expect(resumeStop(x,y)).toBe("recover");
    expect(x.players[0].hp).toBe(3);
    expect(resumeStop(x,y)).toBe("discard");
    expect(resumeStop(x,y)).toBe(undefined);
  }
  expect(JSON.stringify([g,s])).toBe(JSON.stringify([copy,state]));
  expect(g.players[0].hand.map(i=>g.scenario.cards[i].name)).toEqual(["桃","闪","无中生有"]);
  expect(g.players[0].equipment.weapon!==undefined).toBe(true);
  expect(g.events.some(e=>e.seq>seq && "card" in e && e.card===id)).toBe(false);
  g.prompt={kind:"play",actor:0};
  expect(decideStop(g,s,g.sequence,{kind:"recover"})).toBe(false);
  expect(decideStop(g,s,g.sequence,{kind:"duel",target:1})).toBe(true);
});

test("[msgs-16607-classic-sk-16657] 决止 virtual duel finishes before discarding all non-damage hand cards",()=>{
  const {g,s,id}=preparation(),hp=g.players[1].hp;
  expect(decideStop(g,s,g.sequence,{kind:"duel",target:1})).toBe(true);
  expect(g.players[0].hand.includes(id)).toBe(true);
  expect(resumeStop(g,s)).toBe("duel");
  expect(resumeStop(g,s)).toBe(undefined);
  expect(g.resolving.length).toBe(0);
  expect(g.stack.some(e=>e.kind==="target" && e.use.as==="决斗" && e.use.materials?.length===0)).toBe(true);
  const next=fixture(g,...g.stack.splice(s.pending!.depth).reverse());
  expect(next.players[1].hp).toBe(hp-1);
  next.prompt=null;
  expect(resumeStop(next,s)).toBe("discard");
  expect(next.players[0].hand.every(i=>damageFace(next.scenario.cards[i]))).toBe(true);
  expect(next.discardPile.includes(id)).toBe(true);
  expect(next.players[0].hand.length).toBe(6);
});

test("[msgs-16607-classic-sk-16608] 激刃 all users, weapon exception, limited and persistent",()=>{
  const {g,s}=preparation();
  const weapon=g.scenario.cards[g.players[0].equipment.weapon!],armor=g.scenario.cards.find(c=>c.name==="八卦阵")!;
  const peach=g.scenario.cards[g.players[0].hand[0]],seq=g.sequence;
  expect(rouse(g,s,seq,false)).toBe(false);
  expect(rouse(g,s,seq-1,true)).toBe(false);
  expect(edgeTarget(g,s,1,1,peach)).toBe(true);
  expect(rouse(g,s,seq,true)).toBe(true);
  const restored=JSON.parse(JSON.stringify(g));
  restored.turn.number++;
  expect(rouse(restored,decisionPhase(restored,owner),restored.sequence,true)).toBe(false);
  for(const p of restored.players){
    expect(edgeTarget(restored,owner,p.seat,p.seat,weapon)).toBe(true);
    expect(edgeTarget(restored,owner,p.seat,p.seat,armor)).toBe(false);
    expect(edgeTarget(restored,owner,p.seat,p.seat,peach)).toBe(false);
    expect(edgeTarget(restored,owner,p.seat,(p.seat+1)%3,peach)).toBe(true);
  }
});
