import {open,expect,test} from "nsh/test";
import {encode} from "./engine/match.ts";
import {guoAt} from "./tests/guo-pilot.ts";
import {load,SAVE_KEY} from "./standard/archive-session.ts";

test("[sk-17496] 谋郭攸之 · resume, pay 裨阙 and save a public result",async()=>{
  const m=guoAt(1,5);
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(app.texts().includes("裨阙")).toBe(true);
  await app.press("id:skill-msgs-17464-classic/sk-17496");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=8);
  const after=load(app.storage()[SAVE_KEY]).state;
  if(after.prompt?.kind!=="pick")throw Error("Missing inspection window");
  expect(after.prompt.options.length>0).toBe(true);
  for(const o of after.prompt.options)expect(o.steps[0]).toMatchObject({kind:"donate",id:1100006,target:1});
  expect(after.events.filter(e=>e.type==="skill" && e.origin?.skillId==="sk-17496")).toHaveLength(1);
});

import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {guo} from "./tests/gift-fixtures.ts";

if(enableHeroPilot && String(pilotVersion)===guo)test("[sk-17496] 谋郭攸之 · opt-in new game, draft, play and reopen",async()=>{
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1}});
  await app.press("启动游戏");
  await app.waitFor("id:new");
  await app.press("id:new");
  await app.waitFor("id:general-2");
  expect(app.texts().includes("谋郭攸之")).toBe(true);
  await app.press("id:general-2");
  await app.waitFor("id:board");
  await app.press("id:skill-msgs-17464-classic/sk-17496");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=8);
  const after=load(app.storage()[SAVE_KEY]).state;
  if(after.prompt?.kind!=="pick")throw Error("Missing inspection window");
  expect(after.prompt.options.length>0).toBe(true);
  for(const o of after.prompt.options)expect(o.steps[0]).toMatchObject({kind:"donate",id:1100006,target:1});
  expect(after.events.filter(e=>e.type==="skill" && e.origin?.skillId==="sk-17496")).toHaveLength(1);
  await app.press("id:choice-3");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===10);
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(load(app.storage()[SAVE_KEY]).state.players[0].hand.length).toBe(5);
});
