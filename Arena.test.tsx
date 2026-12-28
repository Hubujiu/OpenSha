import { open,expect,test } from "nsh/test";
import { load,SAVE_KEY,lineup,automatic,startTable,serialize } from "./ui/session.ts";
import { perspective } from "./engine/view.ts";

test("a binding third bid wins the local auction and survives a cold start",async()=>{
  const dimensions={width:320,height:568,clock:{time:1}};
  const app=await open("./App.tsx",dimensions);
  await app.press("启动游戏");
  await app.press("id:group-5");
  await app.press("id:new");
  await app.press("id:bid-back");
  await app.press("id:new");
  await app.press("id:bid-3");
  await app.press("id:general-0");
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  const text=app.storage()[SAVE_KEY],m=load(text);
  expect(m.state.first).toBe(0);
  expect(m.state.contest!.offers).toEqual([3]);
  const second=await open("./App.tsx",{...dimensions,storage:{[SAVE_KEY]:text}});
  await second.press("启动游戏");
  await second.waitFor("id:mode-30");
  await second.press("id:resume");
  await second.waitFor("id:board");
});

for(const [width,height] of [[844,390],[390,844]]){
  test("grid selection and restored attack distance at "+width,async()=>{
    let m=startTable(6+lineup.indexOf("chess"),1980);
    while(m.state.draft)m=automatic(m);
    const options={width,height,clock:{time:1},storage:{[SAVE_KEY]:serialize(m)}};
    const app=await open("./App.tsx",options);
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.press("id:map");
    expect(app.shows("id:unit-0")).toBe(true);
    expect(app.shows("id:cell-7")).toBe(false);
    await app.press("id:close");
    await app.press("id:skill-行军");
    expect(app.shows("id:cell-9")).toBe(false);
    expect(app.shows("id:cell-10")).toBe(false);
    await app.press("id:march-cancel");
    await app.press("id:skill-行军");
    await app.press("id:cell-7");
    expect(app.shows("id:skill-行军")).toBe(false);
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===m.moves.length+4);
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.contest!.cells[0]).toBe(7);
    expect(perspective(g,0).players[1].distance).toBe(1);
    expect(perspective(m.state,0).players[1].distance).toBe(3);
  });
}

for(const [width,height] of [[1280,720],[844,390],[390,844],[320,568]]){
  test("contest lobby, blind draft, pair and cold resume at "+width,async()=>{
    const app=await open("./App.tsx",{width,height,clock:{time:1}});
    await app.press("启动游戏");
    await app.waitFor("id:group-1");
    await app.press("id:group-1");
    await app.press("id:mode-8");
    await app.press("id:new");
    for(let i=0;i<3;i++){
      expect(app.shows("id:draft-owned")).toBe(true);
      await app.press("id:general-0");
    }
    expect(app.shows("id:draft-owned")).toBe(false);
    await app.press("id:general-5");
    await app.press("id:general-4");
    await app.waitFor("id:board");
    await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
    const text=app.storage()[SAVE_KEY],m=load(text);
    expect(m.state.scenario.contest).toBe("tandem");
    expect(m.state.players.every(p=>p.partner && p.general)).toBe(true);
    expect(m.state.events.filter(e=>e.type==="selected")).toHaveLength(10);
    expect(m.moves.filter(a=>a.actor===0)).toHaveLength(5);
    const resumed=await open("./App.tsx",{width,height,clock:{time:1},storage:{[SAVE_KEY]:text}});
    await resumed.press("启动游戏");
    await resumed.waitFor("id:resume");
    await resumed.press("id:resume");
    await resumed.waitFor("id:board");
  });
}

test("a cancelled draft keeps the old save, including a partially selected bench",async()=>{
  const app=await open("./App.tsx",{width:844,height:390,clock:{time:1}});
  await app.press("启动游戏");
  await app.press("id:group-1");
  await app.press("id:mode-6");
  // Keep the same opening hand regardless of entrance animation duration.
  app.clock!.setSystemTime(1);
  await app.press("id:new");
  await app.press("id:general-0");
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  const text=app.storage()[SAVE_KEY];
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:mode-7");
  await app.press("id:new");
  await app.press("id:replace");
  for(let n=0;n<5;n++)await app.press("id:general-0");
  await app.press("id:draft-back");
  expect(app.storage()[SAVE_KEY]).toBe(text);
  await app.press("id:resume");
  expect(app.shows("id:board")).toBe(true);
});
