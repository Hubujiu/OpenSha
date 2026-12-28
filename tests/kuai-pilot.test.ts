import {test,expect} from "nsh/test";
import {newMatch,encode,submit,restore,trySubmit,legalActions,perspective} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {kuaiDecision} from "./kuai.ts";

const key="msgs-3101-classic",mode=pilotIdentity(5,key);
test("蒯越蒯良 · 限定规则与修订",()=>{
  expect(()=>pilotIdentity(6,key)).toThrow();
  expect(()=>pilotIdentity(5,key,"{}")).toThrow();
  expect(()=>pilotIdentity(5,"msgs-17025-classic-alt")).toThrow();
  const wrong=pilotIdentity(5,"msgs-17025-classic");
  expect(()=>restore(wrong,encode(newMatch(mode,1)))).toThrow();
  const config=mode.identity!,list=config.generals,changed={...list.at(-1)!,revision:35828};
  expect(()=>newMatch({...mode,identity:{...config,generals:[...list.slice(0,-1),changed]}},1)).toThrow();
});
test("审时 · 阴先同意再查看，查看后恢复仍须赠牌",()=>{
  let m=newMatch(mode,1);
  while(m.state.revision<65)m=submit(m,kuaiDecision(m.state,1));
  const offer=perspective(m.state,0).prompt,a=legalActions(m.state);
  expect(offer?.kind==="pick" && offer.title).toBe("审时 · 阴");
  const no=submit(m,a.at(-1)!);
  expect(no.state.players[0].yin).toBe(true);
  expect(no.state.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.origin?.branchId==="yin")).toBe(false);
  m=restore(mode,encode(submit(m,a[0])));
  const q=perspective(m.state,0).prompt,other=perspective(m.state,1);
  expect(q?.kind==="pick" && q.title.startsWith("审时 · 阴 · 对方手牌 ")).toBe(true);
  expect(q?.kind==="pick" && q.options.every(o=>o.card!==undefined)).toBe(true);
  expect(other.prompt?.kind==="pick" && other.prompt.options).toEqual([]);
  const give=legalActions(m.state)[0],before=encode(m);
  expect(trySubmit(m,{...give,actor:1}).accepted).toBe(false);
  expect(encode(m)).toBe(before);
  const g=submit(m,give).state;
  expect(g.players[0].yin).toBe(false);
  for(let i=0;i<5;i++)expect("h4gift" in perspective(g,i).players[0]).toBe(false);
});
