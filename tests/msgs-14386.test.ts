import {test,expect} from "nsh/test";
import {bench} from "./lab.ts";
import {emit} from "../engine/zones.ts";
import {resolveEffect} from "../engine/effects.ts";
import type {Game} from "../engine/model.ts";
import type {Admire} from "../engine/abilities/msgs-14386.ts";
import {youShiTao,restrict,beginAdmire,admire,debate,offerAdmire,answerAdmire,finishAdmire} from "../engine/abilities/msgs-14386.ts";

function scene(){
  const g=bench(["张飞","赵云","黄盖"],[["桃","闪"],["桃","决斗"]]);
  const s:Admire={owner:0,versionKey:youShiTao.versionKey};
  g.turn.number=0;
  return {g,s};
}
function start(){
  const {g,s}=scene();
  expect(restrict(g,s,g.sequence,[true,false,false],["锦囊"])).toBe(true);
  g.turn.number=1;
  expect(beginAdmire(g,s,g.sequence)).toBe(true);
  return {g,s};
}
test("[msgs-14386-classic-sk-14406] 共砺 rejects duplicate, wrong version and repeated setup",()=>{
  const {g,s}=scene(),f=[true,true,false];
  expect(restrict(g,s,g.sequence,f,["装备","装备"])).toBe(false);
  expect(restrict(g,{...s,versionKey:"msgs-14380-classic"},g.sequence,f,["装备","锦囊"])).toBe(false);
  expect(restrict(g,s,g.sequence,f,["装备","锦囊"])).toBe(true);
  expect(restrict(g,s,g.sequence,f,["装备","基本"])).toBe(false);
});
test("[msgs-14386-classic-sk-14388] 钦英 cancellation, self, stale and duplicate materials",()=>{
  const {g,s}=start(),id=g.players[0].hand[0],before=JSON.stringify([g,s]);
  expect(admire(g,s,g.sequence,1,null)).toBe(false);
  expect(admire(g,s,g.sequence,0,[id])).toBe(false);
  expect(admire(g,s,g.sequence-1,1,[id])).toBe(false);
  expect(admire(g,s,g.sequence,1,[id,id])).toBe(false);
  expect(JSON.stringify([g,s])).toBe(before);
});
function run(g:Game,s:Admire){
  const depth=s.duel?.depth;
  if(depth===undefined)throw Error("missing use");
  while(!g.prompt && g.stack.length>depth){
    const e=g.stack.pop()!;
    if(e.kind==="duel" && offerAdmire(g,s,e))break;
    if(e.kind==="phase" || e.kind==="phaseBody" || e.kind==="skip" || e.kind==="start" ||
       e.kind==="resume" || e.kind==="next" || e.kind==="extraTurn")throw Error("unexpected turn effect");
    resolveEffect(g,e);
  }
  return g.prompt;
}
test("[msgs-14386-classic-sk-14388] 钦英 recast, shared cap, real response, replay",()=>{
  const {g,s}=start(),[id]=g.players[0].hand,[basic,trick]=g.players[1].hand;
  const [copy,state]=JSON.parse(JSON.stringify([g,s]));
  function act(g:Game,s:Admire){
    expect(admire(g,s,g.sequence,1,[id])).toBe(true);
    expect(g.players[0].hand.length).toBe(2);
    expect(finishAdmire(g,s)).toBe(false);
    expect(run(g,s)?.kind).toBe("duel");
    expect(answerAdmire(g,s,g.sequence,1,trick)).toBe(false);
    expect(answerAdmire(g,s,g.sequence,1,null)).toBe(false);
    expect(answerAdmire(g,s,g.sequence,1,basic)).toBe(true);
    expect(g.discardPile.includes(basic)).toBe(true);
    expect(s.duel?.left).toBe(0);
    expect(g.events.some(e=>e.type==="respond" && e.as==="杀" && e.actor===1)).toBe(true);
    expect(offerAdmire(g,s,{kind:"duel",source:1,target:0,card:s.duel!.card})).toBe(false);
    expect(s.play?.used).toBe(true);
  }
  act(g,s);act(copy,state);
  expect(JSON.stringify([g,s])).toBe(JSON.stringify([copy,state]));
});
test("[msgs-14386-classic-sk-14405] 论雄 unique high, both sides, declined window, private draw and increasing floor",()=>{
  const {g,s}=start(),p=g.players[0];
  g.prompt=null;
  function hit(actor:number,source:number){
    emit(g,{type:"damage",actor,source,amount:1,nature:"normal"});
    return g.sequence;
  }
  function deal(...ranks:number[]){
    g.drawPile.push(...p.hand);
    p.hand=ranks.map(r=>g.drawPile.splice(g.drawPile.findIndex(id=>g.scenario.cards[id].rank===r),1)[0]);
    return p.hand[0];
  }
  let id=deal(8,8);
  expect(debate(g,s,hit(0,1),id)).toBe(false);
  id=deal(8,2);
  expect(debate(g,s,hit(2,1),id)).toBe(false);
  expect(debate(g,s,hit(0,1),null)).toBe(false);
  expect(debate(g,s,g.sequence,id)).toBe(false);
  const seq=hit(1,0);
  expect(debate(g,s,seq,id)).toBe(true);
  expect(p.hand.length).toBe(4);
  expect(g.events.some(e=>e.seq>seq && "card" in e && e.card!==null && p.hand.includes(e.card))).toBe(false);
  id=deal(7,3);
  expect(debate(g,s,hit(0,1),id)).toBe(false);
  id=deal(10,3);
  expect(debate(g,s,hit(0,1),id)).toBe(true);
  expect(s.floor).toBe(10);
});
test("[msgs-14386-classic-sk-14388] 钦英 exhausting a real duel clears conversion but not phase cost",()=>{
  const {g,s}=start(),[id]=g.players[0].hand;
  s.blocked=["基本","装备","锦囊"];
  expect(admire(g,s,g.sequence,1,[id])).toBe(true);
  const hp=g.players[1].hp;
  run(g,s);
  expect(g.players[1].hp).toBe(hp-1);
  expect(finishAdmire(g,s)).toBe(true);
  g.prompt={kind:"play",actor:0};
  expect(admire(g,s,g.sequence,1,[g.players[0].hand[0]])).toBe(false);
});
