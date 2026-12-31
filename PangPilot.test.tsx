import {open,expect,test} from "nsh/test";
import {encode} from "./engine/match.ts";
import {pangAt} from "./tests/pang-pilot.ts";
import {load,SAVE_KEY} from "./standard/archive-session.ts";

test("[sk-2202] SP庞德 · resume, pay 决死 and save a public result",async()=>{
  const m=pangAt(1,5);
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(app.texts().includes("决死")).toBe(true);
  await app.press("id:skill-msgs-2200-classic/sk-2202");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=9);
  const after=load(app.storage()[SAVE_KEY]).state;
  expect(after.players[0].hand.includes(28)).toBe(false);
  expect(after.events.filter(e=>e.type==="skill" && e.origin?.skillId==="sk-2202")).toHaveLength(1);
});

import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {pang} from "./tests/offer-trials.ts";

if(enableHeroPilot && String(pilotVersion)===pang)test("[sk-2202] SP庞德 · opt-in new game, draft, play and reopen",async()=>{
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1}});
  await app.press("启动游戏");
  await app.waitFor("id:new");
  await app.press("id:new");
  await app.waitFor("id:general-2");
  expect(app.texts().includes("SP庞德")).toBe(true);
  await app.press("id:general-2");
  await app.waitFor("id:board");
  await app.press("id:skill-msgs-2200-classic/sk-2202");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=9);
  const after=load(app.storage()[SAVE_KEY]).state;
  expect(after.players[0].general?.versionKey).toBe(pang);
  expect(after.events.filter(e=>e.type==="skill" && e.origin?.skillId==="sk-2202")).toHaveLength(1);
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(load(app.storage()[SAVE_KEY]).state.players[0].hand.includes(28)).toBe(false);
});
