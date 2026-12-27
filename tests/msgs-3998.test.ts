import {expect,test} from "nsh/test";
import {setup} from "./position.ts";
import {contest} from "../standard/contest.ts";
import {createGame} from "../engine/game.ts";
import {commit} from "../engine/use.ts";
import {resolveEffect} from "../engine/effects.ts";
import {locations} from "../engine/ledger.ts";
import {attached,trash} from "../engine/movement.ts";
import {cheng3998,traps3998,shefu,ambush3998,ambushNames,benyu} from "../engine/abilities/msgs-3998.ts";

function start(){
  const g=setup([["杀","闪","桃"],["南蛮入侵"],[],[],[]]);
  g.players[0].general=cheng3998;
  g.prompt=null;
  g.turn.phase="end";
  g.stack=[{kind:"phaseBody",phase:"end"}];
  return g;
}
function invade(g:ReturnType<typeof start>){
  g.turn.seat=1;
  g.turn.phase="play";
  g.stack=[];
  commit(g,{actor:1,card:g.players[1].hand[0],target:null},false);
}
test("[sk-3999] 设伏 private record, cancel every target, draw once and settle once through replay",()=>{
  const g=start(),card=g.players[0].hand[0],material=g.players[1].hand[0];
  const name="南蛮入侵";
  const cue=shefu(g,0,g.revision,{card,name});
  expect(cue?.address.branchId).toBe("set");
  expect(JSON.stringify(g.events.at(-1)).includes(name)).toBe(false);
  expect(traps3998(g,1)).toEqual([]);
  expect(traps3998(g,0)).toEqual([{actor:0,name,card}]);
  expect(locations(g)[card]).toBe(attached(0));
  g.stack=[{kind:"phaseBody",phase:"end"}];
  expect(ambushNames(g,0).includes(name)).toBe(false);
  const copy=JSON.parse(JSON.stringify(g));
  for(const state of [g,copy]){
    invade(state);
    expect(ambush3998(state,0,state.revision+1,true)).toBe(undefined);
    expect(ambush3998(state,0,state.revision,true)?.address.branchId).toBe("cancel");
    expect(state.players[0].hand).toHaveLength(3);
    while(state.stack.length){
      const e=state.stack.pop();
      if(e.kind!=="time" && e.kind!=="settle" && e.kind!=="bus")throw Error("target escaped "+e.kind);
      resolveEffect(state,e);
    }
    for(const id of [card,material])expect(locations(state)[id]).toBe(trash);
    expect(traps3998(state,0)).toEqual([]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[sk-3999] 设伏 requires end phase and non-equipment name; pass does not pay",()=>{
  const g=start(),card=g.players[0].hand[0],seq=g.sequence;
  expect(shefu(g,0,g.revision,{card,name:"八卦阵"})).toBe(undefined);
  expect(shefu(g,0,g.revision,{card:g.players[1].hand[0],name:"杀"})).toBe(undefined);
  expect(ambushNames(g,0).includes("乐不思蜀")).toBe(true);
  g.turn.phase="discard";
  expect(shefu(g,0,g.revision,{card,name:"杀"})).toBe(undefined);
  g.turn.phase="end";
  shefu(g,0,g.revision,null);
  expect(shefu(g,0,g.revision,{card,name:"杀"})).toBe(undefined);
  expect(g.sequence).toBe(seq);
});
test("[sk-3999] 设伏 off-turn only, decline preserves trap and all target windows",()=>{
  const g=start();
  shefu(g,0,g.revision,{card:g.players[0].hand[0],name:"南蛮入侵"});
  invade(g);
  g.turn.seat=0;
  expect(ambush3998(g,0,g.revision,true)).toBe(undefined);
  g.turn.seat=1;
  ambush3998(g,0,g.revision,false);
  expect(ambush3998(g,0,g.revision,true)).toBe(undefined);
  expect(traps3998(g,0)).toHaveLength(1);
  expect(g.stack.filter(e=>e.kind==="target")).toHaveLength(4);
});
test("[sk-3999] 设伏 S12 pairs only outside identity, hidden and mismatched versions rejected",()=>{
  for(const mode of ["pairs","factions"] as const){
    const g=createGame(contest(mode),9);
    g.draft=null;g.prompt=null;g.turn.seat=0;g.turn.phase="end";g.stack=[{kind:"phaseBody",phase:"end"}];
    const p=g.players[0];
    p.hand.push(g.drawPile.pop()!);
    p.general=cheng3998;p.concealed=true;
    expect(ambushNames(g,0)).toEqual([]);
    p.concealed=false;
    expect(ambushNames(g,0).length>0).toBe(mode==="pairs");
    const wrong={...cheng3998,versionKey:"msgs-3998-old"};
    p.general=wrong;
    expect(ambushNames(g,0)).toEqual([]);
  }
});
test("[sk-4000] 贲育 no source, equal, decline, cap at five and replay",()=>{
  const g=start(),p=g.players[0],t=g.players[1];
  g.stack=[{kind:"afterDamage",actor:0,amount:1,source:null}];
  expect(benyu(g,0,g.revision,[])).toBe(undefined);
  t.hand.push(...g.drawPile.splice(0,2));
  g.stack=[{kind:"afterDamage",actor:0,amount:1,source:1}];
  expect(benyu(g,0,g.revision,[])).toBe(undefined);
  t.hand.push(...g.drawPile.splice(0,4));
  benyu(g,0,g.revision,null);
  expect(benyu(g,0,g.revision,[])).toBe(undefined);
  g.stack=[{kind:"afterDamage",actor:0,amount:2,source:1}];
  const copy=JSON.parse(JSON.stringify(g));
  for(const state of [g,copy])expect(benyu(state,0,state.revision,[])?.address.branchId).toBe("draw");
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  expect(p.hand).toHaveLength(5);
});
test("[sk-4000] 贲育 at least X+1 distinct hand cards, actual one damage to source",()=>{
  const g=start(),p=g.players[0],hp=g.players[1].hp;
  g.stack=[{kind:"afterDamage",actor:0,amount:2,source:1}];
  for(const ids of [[p.hand[0]],[p.hand[0],p.hand[0]],[p.hand[0],g.drawPile[0]]])
    expect(benyu(g,0,g.revision,ids)).toBe(undefined);
  expect(benyu(g,0,g.revision,p.hand.slice())?.address.branchId).toBe("retaliate");
  expect(p.hand).toHaveLength(0);
  for(let n=0;n<100 && g.players[1].hp===hp;n++){
    const e=g.stack.pop();
    if(e?.kind!=="damage" && e?.kind!=="applyDamage" && e?.kind!=="bus")throw Error("missing retaliation "+e?.kind);
    resolveEffect(g,e);
  }
  expect(g.players[1].hp).toBe(hp-1);
});
