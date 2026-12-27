import { expect,test } from "nsh/test";
import { bindMa,cues,finishTieqi,maDistance,mouMachao,openTieqi,pickTieqi,takeTieqi,
  tieqiChoices,tieqiLoot,tieqiMuted,tieqiNoDodge,type MaState } from "../engine/abilities/msgs-3521.ts";
import { checkState } from "../engine/invariants.ts";
import { bench } from "./lab.ts";
import { take } from "./position.ts";

function start(){
  const g=bench(["孙权","黄盖","刘备"],[["杀","桃"],["闪","杀"]]);
  const s=bindMa(mouMachao.versionKey,0);
  const u={actor:0,card:g.players[0].hand[0],target:1};
  return {g,s,u,at:g.revision};
}

test("[sk-3522] 马术 is directional, locked and silent; suppression and version boundaries",()=>{
  const {g,s,u,at}=start(),seq=g.sequence;
  expect(()=>bindMa("msgs-363-classic",0)).toThrow();
  g.players[0].pressure=1;
  expect(maDistance(g,s,0,1,3)).toBe(2);
  expect(maDistance(g,s,0,1,1)).toBe(1);
  expect(maDistance(g,s,1,0,3)).toBe(3);
  expect(maDistance(g,s,0,0,0)).toBe(0);
  expect(g.sequence).toBe(seq);
  expect(openTieqi(g,s,at,1,u,true)).toBe(false);
  g.players[0].withheld="马术";
  expect(maDistance(g,s,0,1,3)).toBe(3);
});

test("[sk-3523] only confirmed Slash targets; decline and per-target restrictions survive failed plan",()=>{
  const {g,s,u,at}=start(),seq=g.sequence;
  expect(openTieqi(g,s,at-1,2,u,true)).toBe(false);
  expect(openTieqi(g,s,at,2,{...u,card:g.players[0].hand[1]},true)).toBe(false);
  expect(openTieqi(g,s,at,2,{...u,actor:2},true)).toBe(false);
  expect(openTieqi(g,s,at,2,u,false)).toBe(false);
  expect(openTieqi(g,s,at,2,u,true)).toBe(false);
  expect(g.sequence).toBe(seq);
  expect(openTieqi(g,s,at,2,{...u,target:2},true)).toBe(true);
  expect(tieqiNoDodge(g,s,2,1)).toBe(false);
  expect(tieqiNoDodge(g,s,2,2)).toBe(true);
  expect(tieqiNoDodge(g,s,3,2)).toBe(false);
  expect(tieqiMuted(g,s,2,true)).toBe(false);
  expect(finishTieqi(g,s,2)).toBe(false);
  expect(pickTieqi(g,s,at,2,"draw")).toEqual({});
  expect(pickTieqi(g,s,at,0,"draw")?.event?.address).toEqual(cues.blocked);
  expect(g.players[0].hand).toHaveLength(2);
  expect(tieqiNoDodge(g,s,2,2)).toBe(true);
  expect(finishTieqi(g,s,2)).toBe(true);
  expect(tieqiNoDodge(g,s,2,2)).toBe(false);
  expect(tieqiMuted(g,s,2,false)).toBe(true);
  expect(openTieqi(g,s,at,2,u,true)).toBe(false);
  g.turn.number++;
  expect(tieqiMuted(g,s,2,false)).toBe(false);
});

test("[sk-3523] private plans, random hand loot, recovery at both decision boundaries",()=>{
  function run(restore:boolean){
    const {g,s,u,at}=start(),seq=g.sequence;
    const copy=(state:MaState):MaState=>restore?JSON.parse(JSON.stringify(state)):state;
    openTieqi(g,s,at,4,u,true);
    expect(tieqiChoices(g,s,2)).toEqual([]);
    expect(pickTieqi(g,s,at,0,"raid")).toEqual({});
    expect(pickTieqi(g,s,at,0,"draw")).toBe(undefined);
    expect(g.sequence).toBe(seq);
    const pending=copy(s);
    expect(tieqiChoices(g,pending,1)).toEqual(["raid","draw"]);
    expect(pickTieqi(g,pending,at,1,"draw")?.event).toEqual({address:cues.raid,
      seq:seq+1,committed:true,visibility:"public"});
    const result=copy(pending);
    expect(tieqiLoot(g,result,1)).toEqual([]);
    expect(tieqiLoot(g,result,0)).toEqual([null]);
    expect(takeTieqi(g,result,at,0,g.players[1].hand[0])).toBe(false);
    expect(takeTieqi(g,result,at,0,null)).toBe(true);
    expect(takeTieqi(g,result,at,0,null)).toBe(false);
    expect(g.events.at(-1)).toMatchObject({type:"take",actor:0,target:1,card:null,obtain:true});
    expect(g.players[0].hand).toHaveLength(3);
    expect(g.players[1].hand).toHaveLength(1);
    checkState(g);
    return {result,players:g.players,rng:g.rng,events:g.events};
  }
  expect(run(true)).toEqual(run(false));
});

test("[sk-3523] equipment is selectable; other strategy draws two; empty raid grants no fallback",()=>{
  const {g,s,u,at}=start(),armor=take(g,"八卦阵");
  g.players[1].equipment.armor=armor;
  openTieqi(g,s,at,1,u,true);
  pickTieqi(g,s,at,1,"draw");
  pickTieqi(g,s,at,0,"raid");
  expect(tieqiLoot(g,s,0)).toEqual([null,armor]);
  expect(takeTieqi(g,s,at,0,armor)).toBe(true);
  expect(g.players[0].hand).toContain(armor);
  finishTieqi(g,s,1);
  openTieqi(g,s,at,2,u,true);
  pickTieqi(g,s,at,1,"raid");
  expect(pickTieqi(g,s,at,0,"draw")?.event?.address).toEqual(cues.draw);
  expect(g.players[0].hand).toHaveLength(5);
  finishTieqi(g,s,2);
  openTieqi(g,s,at,3,{...u,target:2},true);
  pickTieqi(g,s,at,0,"raid");
  pickTieqi(g,s,at,2,"draw");
  expect(g.players[0].hand).toHaveLength(5);
  expect(finishTieqi(g,s,3)).toBe(true);
  checkState(g);
});
