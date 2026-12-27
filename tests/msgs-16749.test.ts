import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {take} from "./position.ts";
import {perspective} from "../engine/view.ts";
import {resolveEffect} from "../engine/effects.ts";
import {answer} from "../engine/responses.ts";
import {responses} from "../engine/rules.ts";
import type {Game} from "../engine/model.ts";
import type {ChangeState} from "../engine/abilities/msgs-16749.ts";
import {change,changeRank,launchChange,offerChange,revealChange,seal,slashChange,yiLiuBei} from "../engine/abilities/msgs-16749.ts";

function setup(a=7,b=6){
  const g=bench(["张飞","黄盖","赵云"],[["闪"],["闪","桃"]]);
  const s:ChangeState={versionKey:yiLiuBei.versionKey,owner:0};
  const [mine,theirs]=[a,b].map((rank,i)=>{
    const [card]=g.drawPile.splice(g.drawPile.findIndex(id=>g.scenario.cards[id].rank===rank),1);
    g.players[i].hand.push(card);
    return card;
  });
  g.drawPile.unshift(take(g,"闪"));
  g.turn.phase="prepare";g.prompt=null;
  return {g,s,mine,theirs};
}
function start(x:ReturnType<typeof setup>){
  const {g,s,mine,theirs}=x;
  expect(change(g,s,g.sequence,1)).toBe(true);
  expect(seal(g,s,g.sequence,0,mine)).toBe(true);
  expect(seal(g,s,g.sequence,1,theirs)).toBe(true);
  expect(launchChange(g,s)).toBe(true);
}
function run(g:Game,s:ChangeState){
  const depth=s.pending?.depth;
  if(depth===undefined)throw Error("missing use");
  while(!g.prompt && g.stack.length>depth){
    const e=g.stack.pop()!;
    if(e.kind==="duel" && offerChange(g,s,e))break;
    if(e.kind==="phase" || e.kind==="phaseBody" || e.kind==="skip" || e.kind==="start" ||
       e.kind==="resume" || e.kind==="next" || e.kind==="extraTurn")throw Error("unexpected turn effect");
    resolveEffect(g,e);
  }
  return g.prompt;
}

test("[msgs-16749-classic-sk-16759] 乘变 version, timing, stale, refusal and sealed selection privacy",()=>{
  const {g,s,mine,theirs}=setup();
  const before=JSON.stringify([g,s]);
  expect(change(g,{...s,versionKey:"msgs-14010-classic"},g.sequence,1)).toBe(false);
  for(const target of [0,2,99])expect(change(g,s,g.sequence,target)).toBe(false);
  expect(change(g,s,g.sequence-1,1)).toBe(false);
  expect(JSON.stringify([g,s])).toBe(before);
  expect(change(g,s,g.sequence,null)).toBe(false);
  expect(change(g,s,g.sequence,1)).toBe(false);
  g.turn.phase="play";
  expect(change(g,s,g.sequence,1)).toBe(false);
  g.turn.phase="end";
  expect(change(g,s,g.sequence,1)).toBe(true);
  expect(g.players[0].hand.length).toBe(3);
  const hidden=JSON.stringify(perspective(g,1));
  expect(seal(g,s,g.sequence,1,theirs)).toBe(false);
  expect(seal(g,s,g.sequence-1,0,mine)).toBe(false);
  expect(seal(g,s,g.sequence,0,mine)).toBe(true);
  expect(JSON.stringify(perspective(g,1))).toBe(hidden);
  expect(seal(g,s,g.sequence,1,mine)).toBe(false);
  expect(seal(g,s,g.sequence,1,theirs)).toBe(true);
  expect(g.resolving).toEqual([mine,theirs]);
  expect(g.events.some(e=>e.type==="reveal")).toBe(false);
});
test("[msgs-16749-classic-sk-16759] 乘变 real duel, independent quotas, delayed reveal and save replay",()=>{
  const x=setup();
  start(x);
  expect(revealChange(x.g,x.s)).toBe(undefined);
  expect(run(x.g,x.s)?.actor).toBe(1);
  const copy:typeof x=JSON.parse(JSON.stringify(x));
  for(const {g,s,mine,theirs} of [x,copy]){
    const hp=g.players[1].hp;
    for(const actor of [1,0]){
      const card=g.players[actor].hand[0];
      expect(slashChange(g,s,g.sequence-1,actor,card)).toBe(false);
      expect(slashChange(g,s,g.sequence,actor,mine)).toBe(false);
      expect(slashChange(g,s,g.sequence,actor,card)).toBe(true);
      expect(slashChange(g,s,g.sequence,actor,card)).toBe(false);
      run(g,s);
    }
    expect(g.players[1].hp).toBe(hp-1);
    expect(s.pending?.left).toEqual([0,0]);
    expect(g.events.filter(e=>e.type==="reveal").length).toBe(0);
    expect(revealChange(g,s)).toBe("owner-win");
    expect(g.players[0].hand.length).toBe(g.players[0].maxHp);
    expect(g.discardPile.slice(-2)).toEqual([mine,theirs]);
    expect(g.events.filter(e=>e.type==="reveal").length).toBe(2);
    expect(revealChange(g,s)).toBe(undefined);
  }
  expect(JSON.stringify(x)).toBe(JSON.stringify(copy));
});
test("[msgs-16749-classic-sk-16759] 乘变 countered duel still reveals, round cap, tie and opponent reward",()=>{
  expect(changeRank(12,8)).toBe(16);
  for(const b of [7,8]){
    const x=setup(3,b),{g,s}=x;
    g.turn.round=6;
    const counter=take(g,"无懈可击");
    g.players[1].hand.push(counter);
    start(x);
    const q=run(g,s);
    if(q?.kind!=="counter" || q.actor!==1)throw Error("expected counter window");
    const reply=responses(g,q).find(a=>a.type==="respond" && a.card===counter);
    if(reply?.type!=="respond")throw Error("no counter");
    g.prompt=null;
    answer(g,q,reply);
    expect(run(g,s)).toBe(null);
    expect(g.events.some(e=>e.type==="damage")).toBe(false);
    expect(revealChange(g,s)).toBe(b===7?"tie":"target-win");
    expect(g.players[1].hand.length).toBe(b===7?2:g.players[1].maxHp);
  }
});
