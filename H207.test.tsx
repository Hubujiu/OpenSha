import {open,expect,test} from "nsh/test";
import {encode} from "./engine/match.ts";
import {at07} from "./tests/h207.ts";
import {ma,riders} from "./tests/h207.ts";
import {load,SAVE_KEY} from "./standard/archive-session.ts";

for(const {versionKey:key,name} of riders)test(name+" · resume a drafted table and confirm its own skill",async()=>{
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(at07(key,7))}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(app.texts().some(text=>text.replaceAll("\n","")===name)).toBe(true);
  await app.press("id:choice-0");
  if(key===ma)await app.press("id:choice-1");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=(key===ma?10:8));
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.players[0].general?.versionKey).toBe(key);
  expect(g.events.some(e=>e.type==="skill" && e.origin?.versionKey===key &&
    e.origin.skillId===(key===ma?"sk-3523":"sk-3527"))).toBe(true);
});

import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
for(const {versionKey:key,name} of riders)if(enableHeroPilot && String(pilotVersion)===key)
test(name+" · opt-in standard identity draft and reopen",async()=>{
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1}});
  await app.press("启动游戏");
  await app.waitFor("id:new");
  await app.press("id:new");
  await app.waitFor("id:general-2");
  expect(app.texts().some(text=>text.replaceAll("\n","")===name)).toBe(true);
  await app.press("id:general-2");
  await app.waitFor("id:board");
  expect(load(app.storage()[SAVE_KEY]).state.players[0].general?.versionKey).toBe(key);
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(app.texts().some(text=>text.replaceAll("\n","")===name)).toBe(true);
});
