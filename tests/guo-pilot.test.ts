import {expect,test} from "nsh/test";
import {encode,legalActions,perspective,submit,trySubmit} from "../engine/index.ts";
import {bique,guo} from "./gift-fixtures.ts";
import {load} from "../standard/archive-session.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {guoAt,guoDecision} from "./guo-pilot.ts";

test("[sk-17496] qualified activation, cancel before view, save in private gift",()=>{
  const m=guoAt(1,5),a=guoDecision(m.state),saved=encode(m);
  expect(m.state.players[0].general?.versionKey).toBe(guo);
  expect(()=>pilotIdentity(4,guo)).toThrow();
  expect(()=>pilotIdentity(5,guo,"{}")).toThrow();
  expect(a).toMatchObject({type:"activate",name:bique});
  const invalid=trySubmit(m,{...a,type:"activate",name:"裨阙"});
  expect(invalid.accepted).toBe(false);
  expect(encode(invalid.match)).toBe(saved);
  const opened=submit(m,a),cancel=submit(opened,legalActions(opened.state).at(-1)!);
  expect(cancel.state.events).toEqual(m.state.events);
  expect(guoDecision(cancel.state)).toMatchObject({name:bique});
  const gift=guoAt(1,8),before=encode(gift);
  expect(perspective(gift.state,2).prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
  expect(trySubmit(gift,{type:"choose",actor:0,at:8,index:999}).accepted).toBe(false);
  expect(encode(gift)).toBe(before);
  const restored=load(before);
  expect(restored.state).toEqual(gift.state);
  const stop=submit(restored,legalActions(restored.state).at(-1)!);
  expect(stop.state.players[0].hand).toEqual(m.state.players[0].hand);
  expect(legalActions(stop.state).some(x=>x.type==="activate" && x.name===bique)).toBe(false);
  expect(publicVoiceEvents("guo",perspective(stop.state,2).events).filter(e=>e.address).map(e=>e.address))
    .toEqual([{versionKey:guo,skillId:"sk-17496",sourceId:"printed",branchId:"view",kind:"skill"}]);
});
test("[sk-17498] returned card use belongs only to current seat and survives save",()=>{
  const m=guoAt(1,26),g=m.state;
  expect(g.prompt?.kind).toBe("pick");
  if(g.prompt?.kind!=="pick")throw Error("Missing returned-card menu");
  expect(g.prompt.options.length>0).toBe(true);
  for(const o of g.prompt.options)expect(o.steps[0]).toMatchObject({kind:"donate",stage:"use",actor:1,card:121});
  expect(perspective(g,0).prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
  const a=guoDecision(g),encoded=encode(m);
  expect(trySubmit(m,{...a,actor:0}).accepted).toBe(false);
  expect(encode(m)).toBe(encoded);
  expect(encode(submit(load(encoded),a))).toBe(encode(guoAt(1,27)));
  const skip=submit(m,legalActions(g).at(-1)!);
  expect(skip.state.players[1].hand.includes(121)).toBe(true);
  expect(skip.state.prompt?.kind==="pick"&&skip.state.prompt.options.some(o=>o.steps.some(
    e=>e.kind==="donate"&&e.stage==="use"&&e.card===121))).toBe(false);
  expect(publicVoiceEvents("guo",perspective(g,3).events).some(e=>e.address?.branchId==="return")).toBe(true);
});
