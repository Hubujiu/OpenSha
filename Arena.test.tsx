import { open,expect,test } from "nsh/test";
import { load,SAVE_KEY,lineup,automatic,startTable,serialize } from "./tests/fixture-session.ts";
import { perspective } from "./engine/view.ts";
import { unifiedIdentity } from "./standard/unified-identity.ts";

function draftedTable(index:number,seed:number,opening=0) {
  let m=startTable(index,seed,opening);
  while(m.state.draft)m=automatic(m);
  return m;
}

test("a saved auction resumes without changing the five-player new-game mode",async()=>{
  const dimensions={width:320,height:568,clock:{time:1}};
  const previous=draftedTable(6+lineup.indexOf("auction"),1,3);
  const app=await open("./tests/FixtureTable.tsx",{...dimensions,storage:{[SAVE_KEY]:serialize(previous)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  const text=app.storage()[SAVE_KEY],m=load(text);
  expect(m.state.first).toBe(0);
  expect(m.state.contest!.offers).toEqual([3]);
  expect(m.state.scenario.contest).toBe("auction");
  const second=await open("./tests/FixtureTable.tsx",{...dimensions,storage:{[SAVE_KEY]:text}});
  await second.press("启动游戏");
  await second.waitFor("id:new");
  await second.press("id:new");
  await second.press("id:replace");
  await second.press("id:general-0");
  await second.waitFor("id:board");
  const pool=unifiedIdentity();
  await second.waitUntil(()=>load(second.storage()[SAVE_KEY]).state.scenario.id===pool.id);
  expect(load(second.storage()[SAVE_KEY]).state.players).toHaveLength(5);
});

for(const [width,height] of [[844,390],[390,844]]){
  test("grid selection and restored attack distance at "+width,async()=>{
    let m=startTable(6+lineup.indexOf("chess"),1980);
    while(m.state.draft)m=automatic(m);
    const options={width,height,clock:{time:1},storage:{[SAVE_KEY]:serialize(m)}};
    const app=await open("./tests/FixtureTable.tsx",options);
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
  test("a saved paired contest resumes at "+width,async()=>{
    const previous=draftedTable(6+lineup.indexOf("tandem"),1);
    const app=await open("./tests/FixtureTable.tsx",{width,height,clock:{time:1},storage:{[SAVE_KEY]:serialize(previous)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:board");
    await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
    const text=app.storage()[SAVE_KEY],m=load(text);
    expect(m.state.scenario.contest).toBe("tandem");
    expect(m.state.players.every(p=>p.partner && p.general)).toBe(true);
    expect(m.state.events.filter(e=>e.type==="selected")).toHaveLength(10);
    expect(m.moves.filter(a=>a.actor===0)).toHaveLength(5);
    const resumed=await open("./tests/FixtureTable.tsx",{width,height,clock:{time:1},storage:{[SAVE_KEY]:text}});
    await resumed.press("启动游戏");
    await resumed.waitFor("id:resume");
    await resumed.press("id:resume");
    await resumed.waitFor("id:board");
  });
}

test("a cancelled five-player draft preserves a saved duel",async()=>{
  const previous=draftedTable(6+lineup.indexOf("duel"),1);
  const text=serialize(previous);
  const app=await open("./tests/FixtureTable.tsx",{width:844,height:390,clock:{time:1},storage:{[SAVE_KEY]:text}});
  await app.press("启动游戏");
  await app.waitFor("id:new");
  await app.press("id:new");
  await app.press("id:replace");
  await app.press("id:draft-back");
  expect(app.storage()[SAVE_KEY]).toBe(text);
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(load(app.storage()[SAVE_KEY]).state.scenario.contest).toBe("duel");
});
