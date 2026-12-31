import {test,expect} from "nsh/test";
import {ma,huang,riders} from "./h207.ts";
import {encode,legalActions,perspective,submit,trySubmit} from "../engine/index.ts";
import {distance} from "../engine/rules.ts";
import {has} from "../engine/abilities/loadout.ts";
import {load} from "../standard/archive-session.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {at07,decide07} from "./h207.ts";

for(const {versionKey:key,name} of riders)test(name+" · draft, cancellation, private window and authenticated resume",()=>{
  const m=at07(key,7),g=m.state;
  expect(g.players[0].general).toMatchObject({versionKey:key,name,faction:"蜀"});
  expect(()=>pilotIdentity(5,key,"{}")).toThrow();
  expect(()=>pilotIdentity(4,key)).toThrow();
  const view=perspective(g,2);
  expect(view.prompt).toMatchObject({title:"选择中",options:[]});
  const saved=encode(m),a=decide07(g,key);
  for(const invalid of [{...a,actor:2},{...a,at:6},{type:"choose" as const,index:9,at:7,actor:0}]){
    const r=trySubmit(m,invalid);
    expect(r.accepted).toBe(false);
    expect(encode(r.match)).toBe(saved);
  }
  const declined=submit(m,legalActions(g)[1]).state;
  expect(declined.events.filter(e=>e.type==="skill" && e.origin)).toHaveLength(0);
  expect(declined.players[1].mountedSilence).toBe(undefined);
  expect(encode(submit(load(saved),a))).toBe(encode(at07(key,8)));
});
test("[sk-3522] riding modifies the owner's outgoing distance once",()=>{
  const g=at07(ma,5).state;
  expect([distance(g,0,2),distance(g,2,0)]).toEqual([1,2]);
});
test("[sk-3523] plan hidden until reply, two real cards, dodge and optional skill suppressed",()=>{
  const m=at07(ma,9),g=m.state;
  expect(perspective(g,0).prompt).toMatchObject({title:"选择中",options:[]});
  expect(g.events.some(e=>e.type==="skill" && e.origin)).toBe(false);
  expect(has(g.players[1],"倾国")).toBe(false);
  const saved=load(encode(m)),done=submit(saved,decide07(saved.state,ma)).state;
  expect(done.players[1].hp).toBe(g.players[1].hp-1);
  expect(done.players[1].hand).toEqual(g.players[1].hand);
  expect(done.players[0].hand.length).toBe(g.players[0].hand.length+2);
  expect(done.strikes?.listeners.find(s=>s.owner===0)?.targets).toHaveLength(0);
  expect(has(at07(ma,40).state.players[1],"倾国")).toBe(true);
});
test("[sk-3527] real suit record, reveal, diamond refusal, black conversion and cleanup",()=>{
  const m=at07(huang,8),g=m.state;
  expect(g.strikes?.listeners.find(s=>s.owner===0)?.marks).toEqual(["♣","♦"]);
  expect(g.events.filter(e=>e.type==="reveal" && e.actor===0)).toHaveLength(1);
  expect(g.players[1].hand.includes(61)).toBe(true);
  expect(trySubmit(m,{actor:1,at:8,type:"respond",card:61}).accepted).toBe(false);
  expect(decide07(g,huang)).toMatchObject({type:"respond",card:85,as:"闪"});
  expect(at07(huang,9).state.strikes?.listeners.find(s=>s.owner===0)?.marks).toEqual([]);
});
