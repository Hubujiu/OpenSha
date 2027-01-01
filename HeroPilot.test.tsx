import {wangJun} from "./tests/set-trials.ts";
import {windowAt,loyaltyMode,raidMode} from "./tests/window-pilot.ts";
import {rongAt} from "./tests/rong-pilot.ts";
import {atlasAt} from "./tests/atlas-pilot.ts";
import {open,expect,test} from "nsh/test";
import {newMatch,encode,submit} from "./engine/match.ts";
import {pilotIdentity} from "./standard/hero-pilot.ts";
import {pilotDecision} from "./tests/hero-pilot.ts";
import {load,SAVE_KEY} from "./tests/fixture-session.ts";

test("[sk-4744] 王濬 · resume a real five-seat deal, choose self and another owner and persist 筑舰",async()=>{
  let m=newMatch(pilotIdentity(5,wangJun.versionKey),1);
  while(m.state.revision<42)m=submit(m,pilotDecision(m.state));
  const app=await open("./tests/FixtureTable.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(app.texts().includes("筑舰")).toBe(true);
  await app.press("id:skill-msgs-4743-classic/sk-4744");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.press("id:choice-2");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===46);
  const after=load(app.storage()[SAVE_KEY]).state;
  expect(after.players.map(p=>p.hand.length-m.state.players[p.seat].hand.length)).toEqual([1,1,0,0,0]);
  expect(after.events.filter(e=>e.type==="skill" && e.origin?.skillId==="sk-4744")).toHaveLength(1);
  expect(app.shows("id:skill-msgs-4743-classic/sk-4744")).toBe(false);
});


test("[sk-4368] 裴秀 · resume a deal and save the confirmed 爵制 payment",async()=>{
  const m=atlasAt(1,17);
  const app=await open("./tests/FixtureTable.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  expect(app.texts().includes("爵制")).toBe(true);
  await app.press("id:skill-msgs-4367-classic/sk-4368");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.press("id:choice-1");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===21);
  const saved=load(app.storage()[SAVE_KEY]);
  expect(encode(saved)).toBe(encode(atlasAt(1,21)));
  expect(saved.state.players[0].hand).toEqual([105]);
  expect(saved.state.atlasRank).toBe(8);
});

test("[sk-13244] 界张嶷 · resume after sealed choices and complete the blind exchange",async()=>{
  const m=rongAt(1,9,2);
  const app=await open("./tests/FixtureTable.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===12);
  const saved=load(app.storage()[SAVE_KEY]);
  expect(saved.state.players[1].hand.length).toBe(5);
  expect(saved.state.events.filter(e=>e.type==="skill" && e.origin?.branchId==="exchange")).toHaveLength(1);
});

test("[sk-3676] 羊祜 · resume a real draft and equip through 戎备",async()=>{
  const app=await open("./tests/FixtureTable.tsx",{width:1280,height:720,clock:{time:1},
    storage:{[SAVE_KEY]:encode(windowAt(1,5))}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  await app.press("id:skill-msgs-3670-classic/sk-3676");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===7);
  const saved=load(app.storage()[SAVE_KEY]);
  expect(Object.keys(saved.state.players[0].equipment)).toHaveLength(5);
  expect(app.shows("id:skill-msgs-3670-classic/sk-3676")).toBe(false);
});

test("[sk-4835] 界周仓 · recover the physical dodge and give the slash to a non-target",async()=>{
  const m=windowAt(1,8,0,loyaltyMode);
  const app=await open("./tests/FixtureTable.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  await app.press("id:choice-1");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===9);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.players[2].hand).toContain(28);
  expect(g.useRecord?.ban.cards).toEqual([61]);
});

test("[sk-12410] 界吴懿 · resume at optional targets and preserve the added seat",async()=>{
  const m=windowAt(1,9,1,raidMode);
  const app=await open("./tests/FixtureTable.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===10);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.expansion?.added).toEqual([{seat:2}]);
  expect(g.expansion?.choices.some(a=>a.seat===2)).toBe(false);
});
