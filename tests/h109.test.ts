import {yieldBetweenActions} from "./yield.ts";
import {expect,test} from "nsh/test";
import {encode,legalActions,newMatch,perspective,restoreAsync,submit,trySubmit} from "../engine/index.ts";
import {wuBan} from "../content/wu-skill-library.ts";
import {threatens,slashBudget} from "../engine/rules.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {at07,decide07} from "./h207.ts";

test("13406 identity requires its exact DSL and five seats",()=>{
  const s=pilotIdentity(5,wuBan);
  expect(()=>pilotIdentity(4,wuBan)).toThrow();
  expect(()=>pilotIdentity(5,wuBan,s.rulePack)).toThrow();
  expect(()=>newMatch({...s,rulePack:undefined},1)).toThrow();
});
test("13408 remote Slash only, no response despite Dodge, stale and self payments rejected",()=>{
  const m=at07(wuBan,6),g=m.state,a=decide07(g,wuBan);
  if(a.type!=="play")throw Error("Missing Slash");
  const p=g.players[0];
  expect(p.general?.versionKey).toBe(wuBan);
  expect(threatens(g,p,2)).toBe(false);
  expect(slashBudget(g,p).limit).toBe(2);
  expect(slashBudget(g,g.players[1]).limit).toBe(1);
  const before=encode(m);
  for(const bad of [{...a,target:0},{...a,at:5}]){
    expect(trySubmit(m,bad).accepted).toBe(false);
    expect(encode(m)).toBe(before);
  }
  const remote=submit(m,{...a,target:2}).state;
  expect(remote.players[2].hp).toBe(g.players[2].hp-1);
  expect(g.players[1].hand.some(i=>g.scenario.cards[i].name==="闪")).toBe(true);
  const t=submit(m,a).state;
  expect(t.players[1].hp).toBe(g.players[1].hp-1);
  expect(t.players[1].hand).toEqual(g.players[1].hand);
  const ev=perspective(t,2).events.find(e=>e.type==="skill" && e.origin);
  expect(ev?.type==="skill" && ev.origin).toEqual({versionKey:wuBan,sourceId:"printed",skillId:"sk-13408",branchId:"base"});
});
test("13408 next phase first thunder Slash, second Slash remains dodgeable and deals two after restore",async()=>{
  let m=at07(wuBan,5);
  while(m.state.revision<131){
    if(m.state.revision%12===0)await yieldBetweenActions();
    m=submit(m,decide07(m.state,wuBan));
  }
  const g=m.state;
  const first=submit(m,decide07(g,wuBan));
  expect(first.state.players[1].hp).toBe(g.players[1].hp-1);
  const second=submit(first,decide07(first.state,wuBan));
  await yieldBetweenActions();
  const resumed=await restoreAsync(pilotIdentity(5,wuBan),encode(second));
  expect(resumed.state).toEqual(second.state);
  const dodge=legalActions(resumed.state).find(a=>a.type==="respond")!;
  expect(submit(resumed,dodge).state.players[1].hp).toBe(first.state.players[1].hp);
  const pass=legalActions(resumed.state).find(a=>a.type==="pass")!;
  const hit=submit(resumed,pass).state;
  expect(hit.events.some(e=>e.seq>second.state.sequence && e.type==="damage" && e.actor===1 && e.amount===2)).toBe(true);
});
