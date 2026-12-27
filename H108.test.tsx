import {open,expect,test} from "nsh/test";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {load,SAVE_KEY} from "./ui/session.ts";
import {brothersAt,brothersDecision,brothers} from "./tests/yizan-pilot.ts";
import {encode} from "./engine/match.ts";

for(const [key,name] of [[brothers,"赵统赵广"]] as const){
  if(enableHeroPilot && String(pilotVersion)===key)test(name+" · draft and load",async()=>{
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1}});
    await app.press("启动游戏");
    await app.waitFor("id:new");
    await app.press("id:new");
    await app.waitFor("id:general-2");
    expect(app.texts().includes(name)).toBe(true);
    await app.press("id:general-2");
    await app.waitFor("id:board");
    await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
    expect(load(app.storage()[SAVE_KEY]).state.players[0].general?.versionKey).toBe(key);
  });
}
test("[sk-2469] 赵统赵广 · select a two-card wine conversion",async()=>{
  const m=brothersAt(1,5),a=brothersDecision(m.state);
  if(a.type!=="play")throw Error("Missing payment");
  const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:card-"+a.card);
  await app.press("id:card-"+a.card);
  await app.press("id:variant");
  await app.press("id:variant-4");
  await app.press("id:confirm");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===6);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.turn.wine).toBe(true);
  expect(g.h108c?.uses).toBe(1);
  expect(g.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-2469")).toBe(true);
});
