import {expect,test} from "nsh/test";
import {encode,legalActions,submit,trySubmit,perspective} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {cases,thirdAt,decideThird} from "./h3-third.ts";
import {seasonPool} from "../engine/contest/s12.ts";
import {discardOptions} from "../engine/rules.ts";
import {expel} from "../engine/abilities/h3-third.ts";

test("S12 · only the verified classic Cheng Yu pilot enters this season subset",()=>{
  const modes=cases.filter(c=>c.pairs);
  expect(modes.map(c=>c.versionKey)).toEqual(["msgs-3998-classic"]);
  expect(seasonPool(modes[0].mode).filter(h=>h.versionKey).map(h=>h.name)).toEqual(["程昱"]);
});
test("[sk-4086] protected pair of attacks cannot create a discard debt",()=>{
  const key="msgs-4084-classic",m=thirdAt(key,false,0,79);
  const g=m.state,p=g.players[3];
  expect(p.hand).toEqual([27,16]);
  expect(g.turn.flags.includes(key+"/sk-4086/9/3/basic")).toBe(true);
  expect(discardOptions(g,p)).toEqual({choices:[],allowance:2});
  const after=submit(m,decideThird(g,key));
  expect(after.state.turn.number>g.turn.number).toBe(true);
  expect(after.state.players[3].hand).toEqual(p.hand);
});
test("[sk-273] awakening provenance required before expulsion",()=>{
  const m=thirdAt("msgs-263-classic",false,139,146,1),before=encode(m);
  expect(trySubmit(m,{actor:0,at:146,type:"activate",name:expel}).accepted).toBe(false);
  expect(encode(m)).toBe(before);
  const g=thirdAt("msgs-263-classic",false,139,147,1).state;
  expect(legalActions(g).some(a=>a.type==="activate" && a.name===expel)).toBe(true);
  expect(perspective(g,1).players[0].fields).toBe(undefined);
});
for(const [id,pairs,seed,rev,variant] of [
  [3990,false,1,64,0],[3998,false,1,25,0],[3998,true,4,21,0],
  [3956,false,1,12,1],[4084,false,1,64,1],[3776,false,1,50,0],[263,false,139,148,1]
] as const){
  const key="msgs-"+id+"-classic";
  test(key+(pairs?" ranked":" identity")+" · hidden prompt, wrong seat, cold restore",()=>{
    const m=thirdAt(key,pairs,seed,rev,variant),before=encode(m),other=perspective(m.state,1);
    expect(other.prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
    expect(other.actions).toEqual([]);
    if(id===3998){
      expect(other.players[0].fields).toBe(undefined);
      expect("lcTraps" in other).toBe(false);
    }
    const a=decideThird(m.state,key,variant);
    expect(trySubmit(m,{...a,actor:1}).accepted).toBe(false);
    expect(encode(m)).toBe(before);
    const restored=load(before);
    expect(restored.state).toEqual(m.state);
    expect(encode(submit(restored,a))).toBe(encode(submit(m,a)));
  });
}
