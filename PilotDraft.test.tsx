import {open,expect,test} from "nsh/test";
import {newMatch,encode} from "./engine/match.ts";
import {perspective} from "./engine/view.ts";
import {pilotIdentity,pilotKeys} from "./standard/hero-pilot.ts";
import {load,localDecision,SAVE_KEY} from "./tests/fixture-session.ts";

// Exercise each isolated version without changing the product draft.
// As in the app, persist only after all five seats have chosen.
for(const key of pilotKeys)test("Pilot draft and cold resume · "+key,async()=>{
  const draft=newMatch(pilotIdentity(5,key),1);
  const offer=perspective(draft.state,0);
  const index=offer.candidates.findIndex(hero=>hero.versionKey===key);
  expect(index).toBe(2);
  const pick=offer.actions.find(a=>a.type==="choose"&&a.index===index);
  if(!pick)throw Error("Missing selection");
  const result=localDecision(draft,pick);
  if(!result.accepted)throw Error(result.reason);
  expect(!!result.match.state.draft).toBe(false);
  const text=encode(result.match);
  const app=await open("./tests/FixtureTable.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:text}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(app.texts().some(t=>t.replaceAll("\n","")===offer.candidates[index].name)).toBe(true);
  const resumed=load(app.storage()[SAVE_KEY]);
  expect(resumed.state.players[0].general?.versionKey).toBe(key);
  expect(resumed.state.players.every(p=>!!p.general)).toBe(true);
});
