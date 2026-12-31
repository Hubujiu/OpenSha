import {open,expect,test} from "nsh/test";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {wuBan} from "./content/wu-skill-library.ts";
import {encode} from "./engine/match.ts";
import {load,SAVE_KEY} from "./standard/archive-session.ts";
import {at07,decide07} from "./tests/h207.ts";

if(enableHeroPilot && String(pilotVersion)===wuBan)test("吴班 · draft and load",async()=>{
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1}});
  await app.press("启动游戏");
  await app.waitFor("id:new");
  await app.press("id:new");
  await app.waitFor("id:general-2");
  expect(app.texts().includes("吴班")).toBe(true);
  await app.press("id:general-2");
  await app.waitFor("id:board");
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  expect(load(app.storage()[SAVE_KEY]).state.players[0].general?.versionKey).toBe(wuBan);
});

test("[sk-13408] 吴班 · restore and commit the first Slash",async()=>{
  const m=at07(wuBan,6),a=decide07(m.state,wuBan);
  if(a.type!=="play" || a.target!==1)throw Error("Missing Slash");
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:card-"+a.card);
  await app.press("id:card-"+a.card);
  await app.press("id:seat-1");
  await app.press("id:confirm");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>6);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.actor===0 &&
    e.origin?.versionKey===wuBan && e.origin.skillId==="sk-13408")).toBe(true);
  expect(g.players[1].hp).toBe(m.state.players[1].hp-1);
});
