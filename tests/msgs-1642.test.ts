import {expect,test} from "nsh/test";
import {setup} from "./position.ts";
import {emit} from "../engine/zones.ts";
import {locations} from "../engine/ledger.ts";
import {attached,trash} from "../engine/movement.ts";
import {cao1642,afterDodge,dodger1642,store1642,reduce1642,quota1642} from "../engine/abilities/msgs-1642.ts";

function start(){
  const g=setup([["闪"],["闪","杀"],[],[],[]]);
  g.players[0].general=cao1642;g.prompt=null;
  return g;
}
test("[sk-1664] 司敌 stores top privately from another dodge on own turn, replays and reduces phase allowance",()=>{
  const g=start(),id=g.drawPile.at(-1)!;
  emit(g,{type:"respond",actor:1,card:g.players[1].hand[0]});
  expect(dodger1642(g)).toBe(1);
  expect(store1642(g,0,g.sequence-1,1,true)).toBe(false);
  expect(store1642(g,0,g.sequence,1,true)).toBe(true);
  expect(locations(g)[id]).toBe(attached(0));
  expect("card" in g.events.at(-1)!).toBe(false);
  const saved=JSON.parse(JSON.stringify(g));
  for(const state of [g,saved]){
    state.turn.seat=1;state.turn.flags=[];
    state.stack=[{kind:"phaseBody",phase:"play"}];
    expect(reduce1642(state,0,state.revision,state.drawPile[0])).toBe(false);
    expect(reduce1642(state,0,state.revision,id)).toBe(true);
    expect(locations(state)[id]).toBe(trash);
    expect(quota1642(state,0)).toBe(0);
    expect(quota1642(state,1)).toBe(0);
    state.turn.phase="end";
    expect(quota1642(state,1)).toBe(1);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(saved));
});
test("[sk-1664] 司敌 owner off-turn dodge allowed, unrelated response and concealed owner rejected; cancel silent",()=>{
  const g=start();
  g.turn.seat=2;
  emit(g,{type:"respond",actor:1,card:g.players[1].hand[1]});
  expect(dodger1642(g)).toBe(undefined);
  expect(afterDodge(g,1)).toBe(undefined);
  emit(g,{type:"respond",actor:0,card:g.players[0].hand[0]});
  expect(afterDodge(g,0)).toBe(0);
  g.players[0].concealed=true;
  expect(afterDodge(g,0)).toBe(undefined);
  g.players[0].concealed=false;
  const seq=g.sequence;
  expect(store1642(g,0,seq,0,false)).toBe(false);
  expect(store1642(g,0,seq,0,true)).toBe(false);
  expect(g.sequence).toBe(seq);
  expect(g.players[0].fields).toBe(undefined);
});
