import {expect,test} from "nsh/test";
import {encode,submit,trySubmit,perspective} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {cases,fifthAt,decideFifth} from "./h3-fifth.ts";
import {seasonPool} from "../engine/contest/s12.ts";
import {rankedFourthPilot} from "../standard/contest.ts";

test("S12 · only Shi Deng Ai enters the fifth trial",()=>{
  const modes=cases.filter(c=>c.pairs);
  expect(modes.map(c=>c.versionKey).sort()).toEqual(["msgs-16130-classic"]);
  for(const c of modes)expect(seasonPool(c.mode).filter(h=>h.versionKey).map(h=>h.name)).toEqual([c.name]);
  for(const c of cases)if(!modes.some(m=>m.versionKey===c.versionKey))
    expect(()=>rankedFourthPilot(c.versionKey)).toThrow();
});
for(const [id,pairs,seed,rev,variant] of [
  [2889,false,1,7,0],[2494,false,1,13,0],[2494,false,220,73,0],[2752,false,1,9,0],
  [14304,false,9,38,77],[14393,false,1,6,0],[16130,false,1,8,0],[16130,true,4,7,0]
] as const){
  const key="msgs-"+id+"-classic";
  test(key+(pairs?" ranked":" identity")+" · nonacting seat, cold restore",()=>{
    const m=fifthAt(key,pairs,seed,rev,variant),before=encode(m),other=perspective(m.state,1);
    expect(other.prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
    expect(other.actions).toEqual([]);
    const a=decideFifth(m.state,key,variant);
    expect(a.actor).toBe(0);
    expect(trySubmit(m,{...a,actor:1}).accepted).toBe(false);
    expect(encode(m)).toBe(before);
    const restored=load(before);
    expect(restored.state).toEqual(m.state);
    expect(encode(submit(restored,a))).toBe(encode(submit(m,a)));
  });
}
