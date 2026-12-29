import {expect,open,test} from "nsh/test";
import {productHeroes} from "./standard/product-heroes.ts";
import {automatic,load,SAVE_KEY,serialize,startChosenProductTable,startTable} from "./ui/session.ts";

for(const [width,height] of [[1280,720],[390,844]])test("all cumulative heroes have a visible product choice at "+width,async()=>{
  const app=await open("./App.tsx",{width,height,clock:{time:1}});
  await app.press("启动游戏");
  await app.waitFor("id:choose-hero");
  await app.press("id:choose-hero");
  await app.waitFor("id:hero-picker");
  expect(app.texts().some(s=>s.includes("四名 AI 从同一武将池选将"))).toBe(true);
  for(let i=0;i<productHeroes.length;i++){
    if(i && i%12===0)await app.press("id:heroes-next");
    await app.press("id:hero-option-"+productHeroes[i].versionKey);
    expect(app.texts().includes(productHeroes[i].general.name)).toBe(true);
  }
  await app.press("id:hero-play");
  await app.waitFor("id:board");
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  await app.press("id:menu");
  const chosen=load(app.storage()[SAVE_KEY]);
  expect(chosen.state.scenario.identity!.generals).toHaveLength(productHeroes.length);
  const last=productHeroes[productHeroes.length-1];
  expect(chosen.state.players[0].general?.versionKey).toBe(last.versionKey);
  expect(chosen.state.players[0].general?.name).toBe(last.general.name);
  expect(chosen.state.players.every(p=>!!p.general?.versionKey)).toBe(true);
  await app.press("id:exit");
  await app.press("id:resume");
  expect(app.shows("id:board")).toBe(true);
});

test("a chosen hero can be played, saved, cold resumed and finished",async()=>{
  const options={width:1080,height:680,clock:{time:1}};
  const app=await open("./App.tsx",options);
  await app.press("启动游戏");
  await app.waitFor("id:choose-hero");
  await app.press("id:choose-hero");
  await app.press("id:heroes-next");
  await app.press("id:heroes-next");
  await app.press("id:hero-option-msgs-2828-classic");
  await app.press("id:hero-play");
  await app.waitFor("id:board");
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  // End the human's play phase through the ordinary table controls.
  const initial=load(app.storage()[SAVE_KEY]);
  expect(initial.state.players[0].general?.name).toBe("毛玠");
  await app.waitFor("id:pass");
  await app.press("id:pass");
  await app.press("id:menu");
  await app.waitUntil(()=>load(app.storage()[SAVE_KEY]).moves.length>initial.moves.length);
  const text=app.storage()[SAVE_KEY];
  const resumed=await open("./App.tsx",{...options,storage:{[SAVE_KEY]:text}});
  await resumed.press("启动游戏");
  await resumed.waitFor("id:resume");
  await resumed.press("id:resume");
  await resumed.waitFor("id:board");
  expect(load(resumed.storage()[SAVE_KEY]).state.players[0].general?.name).toBe("毛玠");
  await resumed.press("id:auto");
  await resumed.waitFor("id:finish",{timeout:30000});
  await resumed.waitUntil(()=>!resumed.storage()[SAVE_KEY]);
  await resumed.press("id:finish");
  await resumed.waitFor("id:choose-hero");
  expect(resumed.shows("id:resume")).toBe(false);
},45000);

test("catalog cancellation preserves an old game and a new choice is always five players",async()=>{
  let old=startTable(0,1);
  while(old.state.draft)old=automatic(old);
  const text=serialize(old);
  const app=await open("./App.tsx",{width:1080,height:680,clock:{time:1},storage:{[SAVE_KEY]:text}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:choose-hero");
  await app.press("id:keep");
  expect(app.shows("id:choose-hero")).toBe(true);
  await app.press("id:choose-hero");
  await app.press("id:replace");
  await app.press("id:heroes-back");
  expect(app.storage()[SAVE_KEY]).toBe(text);
  await app.press("id:choose-hero");
  await app.press("id:replace");
  await app.press("id:hero-play");
  await app.waitUntil(()=>app.storage()[SAVE_KEY]!==text);
  expect(load(app.storage()[SAVE_KEY]).state.players).toHaveLength(5);
  expect(load(app.storage()[SAVE_KEY]).state.players[0].general?.name).toBe(productHeroes[0].general.name);
});

test("a random draft after a selected hero save uses the same version pool",async()=>{
  const saved=startChosenProductTable("msgs-3120-classic",1);
  const app=await open("./App.tsx",{clock:{time:1},storage:{[SAVE_KEY]:serialize(saved)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:new");
  await app.press("id:replace");
  await app.waitFor("id:general-0");
  await app.press("id:general-0");
  await app.waitUntil(()=>app.storage()[SAVE_KEY]!==serialize(saved));
  const next=load(app.storage()[SAVE_KEY]).state;
  expect(next.scenario.identity!.generals).toHaveLength(productHeroes.length);
  expect(next.players.every(p=>!!p.general?.versionKey)).toBe(true);
});
