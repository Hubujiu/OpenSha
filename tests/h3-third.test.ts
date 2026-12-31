import {expect,test} from "nsh/test";
import {encode,legalActions,submit,trySubmit,perspective} from "../engine/index.ts";
import {loadAsync} from "../standard/archive-session.ts";
import {thirdAtAsync,decideThird} from "./h3-third.ts";
import {discardOptions} from "../engine/rules.ts";
import {expel} from "./third-fixtures.ts";

test("[sk-4086] protected pair of attacks cannot create a discard debt",async()=>{
  const key="msgs-4084-classic",m=await thirdAtAsync(key,0,79);
  const g=m.state,p=g.players[3];
  expect(p.hand).toEqual([27,16]);
  expect(g.turn.flags.includes(key+"/sk-4086/9/3/basic")).toBe(true);
  expect(discardOptions(g,p)).toEqual({choices:[],allowance:2});
  const after=submit(m,decideThird(g,key));
  expect(after.state.turn.number>g.turn.number).toBe(true);
  expect(after.state.players[3].hand).toEqual(p.hand);
});
test("[sk-273] awakening provenance required before expulsion",async()=>{
  const m=await thirdAtAsync("msgs-263-classic",139,146,1),before=encode(m);
  expect(trySubmit(m,{actor:0,at:146,type:"activate",name:expel}).accepted).toBe(false);
  expect(encode(m)).toBe(before);
  const g=submit(m,decideThird(m.state,"msgs-263-classic",1)).state;
  expect(legalActions(g).some(a=>a.type==="activate" && a.name===expel)).toBe(true);
  expect(perspective(g,1).players[0].fields).toBe(undefined);
});
for(const [id,seed,rev,variant] of [
  [3990,1,64,0],[3998,1,25,0],
  [3956,1,12,1],[4084,1,64,1],[3776,1,50,0],[263,139,148,1]
] as const){
  const key="msgs-"+id+"-classic";
  test(key+" identity"+" · hidden prompt, wrong seat, cold restore",async()=>{
    const m=await thirdAtAsync(key,seed,rev,variant),before=encode(m),other=perspective(m.state,1);
    expect(other.prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
    expect(other.actions).toEqual([]);
    if(id===3998){
      expect(other.players[0].fields).toBe(undefined);
      expect("lcTraps" in other).toBe(false);
      expect("hiddenNames" in other).toBe(false);
    }
    const a=decideThird(m.state,key,variant);
    expect(trySubmit(m,{...a,actor:1}).accepted).toBe(false);
    expect(encode(m)).toBe(before);
    const restored=await loadAsync(before);
    expect(restored.state).toEqual(m.state);
    expect(encode(submit(restored,a))).toBe(encode(submit(m,a)));
  });
}

import {pilotSpeech} from "../ui/hero-voice.ts";
test("[sk-273] only an awakened printed source can announce Paiyi, never replay it",async()=>{
  const m=await thirdAtAsync("msgs-263-classic",139,148,1),a=decideThird(m.state,"msgs-263-classic",1);
  const g=submit(m,a).state,v=perspective(g,1),seq=m.state.sequence;
  const event=v.events.find(e=>e.seq>seq && e.type==="skill" && e.origin?.skillId==="sk-273");
  if(event?.type!=="skill" || !event.origin)throw Error("Missing Paiyi");
  const stream=pilotSpeech();
  stream.reset(g.scenario.id,seq);
  expect(stream.observe({...v,events:[event],players:v.players.map(p=>({...p,spent:[]}))},seq)).toEqual([]);
  stream.reset(g.scenario.id,seq);
  expect(stream.observe({...v,events:[{...event,origin:{...event.origin,sourceId:"printed"}}],players:v.players},seq)).toEqual([]);
  stream.reset(g.scenario.id,seq);
  expect(stream.observe({...v,events:[event],players:v.players},seq)).toEqual([
    {seq:event.seq,address:{kind:"skill",...event.origin},available:false}]);
  expect(stream.observe(v,seq)).toEqual([]);
  expect(stream.take()).toBe(undefined);
});
