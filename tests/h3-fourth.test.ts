import {expect,test} from "nsh/test";
import {encode,submit,trySubmit,perspective} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {cases,fourthAt,decideFourth} from "./h3-fourth.ts";
import {seasonPool} from "../engine/contest/s12.ts";
import {rankedFourthPilot} from "../standard/contest.ts";

test("S12 · only two fourth-batch versions enter separate trials",()=>{
  const modes=cases.filter(c=>c.pairs);
  expect(modes.map(c=>c.versionKey).sort()).toEqual(["msgs-2325-classic","msgs-2593-classic"]);
  for(const c of modes)expect(seasonPool(c.mode).filter(h=>h.versionKey).map(h=>h.name)).toEqual([c.name]);
  for(const c of cases)if(!modes.some(m=>m.versionKey===c.versionKey))
    expect(()=>rankedFourthPilot(c.versionKey)).toThrow();
});
for(const [id,pairs,seed,rev,variant] of [
  [3300,false,1,7,0],[2846,false,1,184,0],[1642,false,1,8,0],[3338,false,1,47,0],
  [2731,false,1,106,0],[3170,false,1,159,0],[2325,false,1,6,0],[2325,true,0,5,0],
  [2593,false,1,22,0],[2593,true,0,11,0],[1532,false,1,7,0]
] as const){
  const key="msgs-"+id+"-classic";
  test(key+(pairs?" ranked":" identity")+" · nonacting seat, cold restore",()=>{
    const m=fourthAt(key,pairs,seed,rev,variant),before=encode(m),other=perspective(m.state,1);
    if(id!==2846)expect(other.prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
    expect(other.actions).toEqual([]);
    const a=decideFourth(m.state,key,variant);
    expect(a.actor).toBe(0);
    expect(trySubmit(m,{...a,actor:1}).accepted).toBe(false);
    expect(encode(m)).toBe(before);
    const restored=load(before);
    expect(restored.state).toEqual(m.state);
    expect(encode(submit(restored,a))).toBe(encode(submit(m,a)));
  });
}
