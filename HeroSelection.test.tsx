import {expect,open,test} from "nsh/test";
import {productCards} from "./standard/product-table.ts";
import {productHeroes} from "./standard/product-heroes.ts";
import {automatic,load,SAVE_KEY,serialize,startChosenProductTable,startProductTable} from "./ui/session.ts";

for(const [width,height] of [[1280,720],[390,844]])test("all reviewed heroes have a visible product choice at "+width,async()=>{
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

// Keep the 30 s simulated finish limit. Software-rendered browsers need
// additional wall time for two cold starts and painting every turn.
test("a chosen hero can be played, saved, cold resumed and finished",async()=>{
  const options={width:1080,height:680,clock:{time:1}};
  const legacy="opensha.identity.reviewed.v1", original=serialize(startChosenProductTable("msgs-351-classic",3));
  const app=await open("./App.tsx",{...options,storage:{[legacy]:original}});
  await app.press("启动游戏");
  await app.waitFor("id:choose-hero");
  expect(app.shows("id:resume")).toBe(false);
  await app.press("id:choose-hero");
  await app.press("id:hero-option-msgs-351-classic");
  await app.press("id:hero-play");
  await app.waitFor("id:board");
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  // End the human's play phase through the ordinary table controls.
  const initial=load(app.storage()[SAVE_KEY]);
  expect(initial.state.players[0].general?.name).toBe("张飞");
  await app.waitFor("id:pass");
  await app.press("id:pass");
  await app.press("id:menu");
  await app.waitUntil(()=>load(app.storage()[SAVE_KEY]).moves.length>initial.moves.length);
  const text=app.storage()[SAVE_KEY];
  expect(app.storage()[legacy]).toBe(original);
  const resumed=await open("./App.tsx",{...options,storage:{[SAVE_KEY]:text,[legacy]:original}});
  await resumed.press("启动游戏");
  await resumed.waitFor("id:resume");
  await resumed.press("id:resume");
  await resumed.waitFor("id:board");
  expect(load(resumed.storage()[SAVE_KEY]).state.players[0].general?.name).toBe("张飞");
  await resumed.press("id:auto");
  await resumed.waitFor("id:finish",{timeout:30000});
  await resumed.waitUntil(()=>!resumed.storage()[SAVE_KEY]);
  expect(resumed.storage()[legacy]).toBe(original);
  await resumed.press("id:finish");
  await resumed.waitFor("id:choose-hero");
  expect(resumed.shows("id:resume")).toBe(false);
},240000);

test("catalog cancellation preserves an old game and a new choice is always five players",async()=>{
  let old=startProductTable(1);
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
  const saved=startChosenProductTable("msgs-351-classic",1);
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

for (const [seed,role,count] of [[1,"主公",3],[5,"反贼",3],[425,"忠臣",4],[2,"内奸",5]] as const)
  for (const [width,height] of [[390,844],[844,390],[1280,720]])
    test("the last private offer can be chosen · "+role+" · "+width,async()=>{
      const app=await open("./App.tsx",{width,height,clock:{time:seed}});
      await app.press("启动游戏");
      await app.waitFor("id:new");
      await app.press("id:new");
      await app.waitFor("id:general-0");
      expect(app.texts().some(t=>t.includes("你的身份 · "+role))).toBe(true);
      for(let i=0;i<count;i++)expect(app.shows("id:general-"+i)).toBe(true);
      expect(app.shows("id:general-"+count)).toBe(false);
      const first=startProductTable(seed);
      const wanted=first.state.draft!.pool[0][count-1];
      await app.press("id:general-"+(count-1));
      await app.waitFor("id:board");
      await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
      const game=load(app.storage()[SAVE_KEY]).state;
      expect(game.players[0].general?.versionKey).toBe(wanted.versionKey);
      expect(new Set(game.players.map(p=>p.general?.versionKey)).size).toBe(5);
    });

test("the player gallery and table publish the same approved cards and heroes",async()=>{
  const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1}});
  await app.press("启动游戏");
  await app.waitFor("id:gallery-open");
  await app.press("id:gallery-open");
  expect(app.shows("id:tab-3")).toBe(false);
  expect(app.texts()).toContain("1 / "+new Set(productCards.map(card=>card.name)).size);
  await app.press("id:tab-1");
  expect(app.texts()).toContain("1 / "+productHeroes.length);
  for(let i=0;i<productHeroes.length;i++){
    if(i && i%12===0)await app.press("id:next-page");
    await app.press("id:tile-"+i);
    expect(app.texts()).toContain(productHeroes[i].general.name);
  }
  expect(app.shows("id:tile-"+productHeroes.length)).toBe(false);
  await app.press("id:tab-2");
  expect(app.texts()).toContain("1 / "+productCards.length);
  for(let i=12;i<productCards.length;i+=12)await app.press("id:next-page");
  await app.press("id:tile-"+(productCards.length-1));
  expect(app.texts()).toContain(productCards.length+" / "+productCards.length);
  expect(app.shows("id:tile-"+productCards.length)).toBe(false);
  await app.press("id:gallery-exit");
  expect(app.shows("id:new")).toBe(true);
});
