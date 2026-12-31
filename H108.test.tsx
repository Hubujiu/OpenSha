import {replayUntil} from "./tests/replay-until.ts";
import {giftDecision} from "./tests/gifts.ts";
import {sun,sunMode,sunDecision} from "./tests/sun-pilot.ts";
import {newMatch,submit} from "./engine/index.ts";
import {deng} from "./tests/gift-fixtures.ts";
import {at07} from "./tests/h207.ts";
import {open,expect,test} from "nsh/test";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {load,loadAsync,SAVE_KEY} from "./standard/archive-session.ts";
import {brothersAt,brothersDecision,brothers} from "./tests/yizan-pilot.ts";
import {encode} from "./engine/match.ts";

for(const [key,name] of [["msgs-3986-classic","马忠"],["msgs-2762-classic","糜竺"],["msgs-2828-classic","毛玠"],[brothers,"赵统赵广"],[sun,"SP孙尚香"],[deng,"邓芝"]] as const){
  if(enableHeroPilot && String(pilotVersion)===key)test(name+" · draft and load",async()=>{
    const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1}});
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
  const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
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
  expect(g.paymentTracks).toEqual([{owner:0,program:1400003,uses:1,discount:0}]);
  expect(g.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-2469")).toBe(true);
});

for(const [key,name,step,id] of [[sun,"良助",21,"sk-3641"],[sun,"枭姬",140,"sk-3007"],[deng,"急盟",5,"sk-2833"]] as const){
  if(enableHeroPilot && String(pilotVersion)!==key)continue;
  test(key+" · "+name+" from a real saved prompt",async()=>{
    let m=key===sun?newMatch(sunMode,1):at07(deng,step);
    if(key===sun)m=await replayUntil(m,step,sunDecision);
    const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-0");
    await app.press("id:choice-0");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const g=(await loadAsync(app.storage()[SAVE_KEY])).state;
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" &&
      e.origin?.versionKey===key && e.origin.skillId===id)).toBe(true);
  });
}

for(const [key,step,id] of [["msgs-3986-classic",7,"sk-3987"],["msgs-2762-classic",9,"sk-2772"],["msgs-2762-classic",18,"sk-2772"],
    ["msgs-2828-classic",11,"sk-2829"]] as const){
  if(enableHeroPilot && String(pilotVersion)!==key)continue;
  test(key+" · resume and confirm "+id+" at "+step,async()=>{
    let m=at07(key,5);
    while(m.state.revision<step)m=submit(m,giftDecision(m.state,key,step===18?1:0));
    const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-0");
    await app.press("id:choice-0");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const g=(await loadAsync(app.storage()[SAVE_KEY])).state;
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" &&
      e.origin?.versionKey===key && e.origin.skillId===id)).toBe(true);
    if(step===18)expect(g.players[1].hp).toBe(3);
  });
}

if(!enableHeroPilot || String(pilotVersion)==="msgs-2828-classic"){
  test("毛玠 · restore a blind discard without revealing the other hand",async()=>{
    const key="msgs-2828-classic";
    let m=at07(key,5);
    while(m.state.revision<14)m=submit(m,giftDecision(m.state,key));
    const a=giftDecision(m.state,key);
    if(a.type!=="choose")throw Error("Missing discard prompt");
    const expected=submit(m,a).state;
    const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-"+a.index);
    await app.press("id:choice-"+a.index);
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>14);
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.players[4].hand).toEqual(expected.players[4].hand);
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" &&
      e.origin?.versionKey===key && e.origin.branchId==="discard")).toBe(true);
  });
}
