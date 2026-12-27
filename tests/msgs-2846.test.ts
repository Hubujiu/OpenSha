import {expect,test} from "nsh/test";
import {setup} from "./position.ts";
import {commit} from "../engine/use.ts";
import {emit} from "../engine/zones.ts";
import {guo2846,record2846,canJingce,jingce} from "../engine/abilities/msgs-2846.ts";

function start(){
  const g=setup([["杀","决斗","闪"],["闪"],[],[],[]]);
  g.players[0].general=guo2846;
  g.players[0].hp=2;
  g.prompt=null;
  return g;
}
test("[sk-2847] 精策 two real uses, one count per use and two private draws after replay",()=>{
  const g=start();
  for(const id of g.players[0].hand.slice(0,2)){
    expect(canJingce(g,0)).toBe(false);
    commit(g,{actor:0,card:id,target:1},false);
    record2846(g);
    record2846(g);
  }
  const saved=JSON.parse(JSON.stringify(g));
  for(const state of [g,saved]){
    expect(jingce(state,0,state.revision+1,true)).toBe(false);
    expect(jingce(state,0,state.revision,true)).toBe(true);
    expect(state.players[0].hand).toHaveLength(3);
    expect(state.events.at(-1)).toMatchObject({type:"draw",amount:2});
    expect("card" in state.events.at(-1)).toBe(false);
    expect(jingce(state,0,state.revision,true)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(saved));
});
test("[sk-2847] 精策 excludes others, responses with Slash, recasts and out-of-phase uses; decline closes",()=>{
  const g=start(),[card,,dodge]=g.players[0].hand;
  g.players[0].hp=1;
  emit(g,{type:"respond",actor:0,card});record2846(g);
  emit(g,{type:"respond",actor:1,card:g.players[1].hand[0]});record2846(g);
  emit(g,{type:"recast",actor:0,card});record2846(g);
  g.turn.phase="end";
  emit(g,{type:"play",actor:0,card,target:1});record2846(g);
  g.turn.phase="play";
  expect(canJingce(g,0)).toBe(false);
  emit(g,{type:"respond",actor:0,card:dodge});record2846(g);
  expect(canJingce(g,0)).toBe(true);
  const seq=g.sequence;
  jingce(g,0,g.revision,false);
  expect(canJingce(g,0)).toBe(false);
  expect(g.sequence).toBe(seq);
});
