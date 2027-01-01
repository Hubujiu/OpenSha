import {open, expect, test} from "nsh/test";
import {automatic, load, SAVE_KEY, serialize, startChosenProductTable} from "./ui/session.ts";
import {classicPosition, classicSlot, lessons, openings} from "./tests/classic-seats.ts";
import {perspective} from "./engine/view.ts";

// Reach the prompt by replaying an ordinary draft, never by injecting state.
async function resume(seed:number, revision:number, width:number, height:number) {
  let m=startChosenProductTable("msgs-228-classic",seed);
  while(m.state.prompt && m.state.revision<revision)m=automatic(m);
  expect(m.state.revision).toBe(revision);
  expect(m.state.prompt?.actor).toBe(0);
  const storage={[SAVE_KEY]:serialize(m)};
  const app=await open("./App.tsx",{width,height,clock:{time:1},storage});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:skill-武圣");
  return app;
}

for(const [width,height] of [[844,390],[390,844]]){
  test("武圣 response can be cancelled without passing at "+width,async()=>{
    const app=await resume(129,13,width,height);
    const before=app.storage()[SAVE_KEY];
    await app.press("id:skill-武圣");
    expect(app.shows("id:pass")).toBe(false);
    await app.press("id:card-95");
    expect(app.texts().some(t=>t.includes("武圣") && t.includes("当杀"))).toBe(true);
    expect(app.texts().includes("顺手牵羊 → 杀")).toBe(true);
    await app.press("id:cancel-conversion");
    expect(app.shows("id:pass")).toBe(true);
    expect(app.shows("id:card-95")).toBe(true);
    expect(app.storage()[SAVE_KEY]).toBe(before);
    await app.press("id:skill-武圣");
    await app.press("id:card-95");
    await app.press("id:confirm");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=14);
    const m=load(app.storage()[SAVE_KEY]);
    expect(m.moves[13]).toMatchObject({type:"respond",actor:0,card:95,as:"杀"});
    expect(m.state.players[0].hand.includes(95)).toBe(false);
    expect(m.state.players[0].hand.includes(41)).toBe(true);
  });
}

test("武圣 targets use paid range and the fan variant records one command",async()=>{
  const app=await resume(4,5,1280,720);
  await app.press("id:skill-武圣");
  await app.press("id:card-145");
  expect(app.texts().filter(t=>t==="距离不够").length).toBe(2);
  await app.press("id:cancel-conversion");
  await app.press("id:card-145");
  await app.press("id:confirm");
  await app.press("id:skill-武圣");
  await app.press("id:card-67");
  expect(app.texts().includes("距离不够")).toBe(false);
  await app.press("id:variant");
  expect(app.texts().some(t=>t.includes("武圣 → 朱雀羽扇") && t.includes("火杀"))).toBe(true);
  await app.press("id:variant-1");
  await app.press("id:seat-1");
  await app.press("id:confirm");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=7);
  const m=load(app.storage()[SAVE_KEY]);
  expect(m.moves[6]).toMatchObject({type:"play",card:67,as:"火杀",target:1});
  expect(m.state.players[0].equipment.weapon).toBe(145);
  await app.press("id:log");
  for(const name of ["武圣","朱雀羽扇","火杀"])expect(app.texts().some(t=>t.includes(name))).toBe(true);
});

test("all five practice seats and both extra windows round-trip through the product save codec",()=>{
  const heroes=lessons.map(item=>item.hero).sort();
  for(const item of [...lessons,...openings]){
    const m=classicPosition(item),g=load(serialize(m)).state;
    expect(g.revision).toBe(item.at);
    expect(g.players.map(p=>p.general?.versionKey).sort()).toEqual(heroes);
    expect(g.players[0].general?.versionKey).toBe(item.hero);
    const v=perspective(g,0);
    if(item.key==="full"){
      expect(g.prompt).toMatchObject({kind:"play",actor:2});
      continue;
    }
    expect(v.prompt?.actor).toBe(0);
    switch(item.key){
      case "slash": expect(v.actions).toContainEqual({type:"play",actor:0,at:60,card:44,as:"杀",target:1});break;
      case "dodge": expect(v.response).toEqual({key:"无双",total:2,remaining:2});break;
      case "remove": expect(v.actions).toContainEqual({type:"play",actor:0,at:32,card:152,as:"过河拆桥",target:1});break;
      case "heal": expect(v.actions.some(a=>a.type==="activate" && a.name==="青囊")).toBe(true);break;
      case "double": expect(v.actions).toContainEqual({type:"play",actor:0,at:18,card:9,target:1});break;
      case "invasion": expect(v.prompt).toMatchObject({kind:"duel",invasion:true});break;
      case "rescue": expect(v.actions).toContainEqual({type:"respond",actor:0,at:37,card:88,as:"桃"});break;
    }
  }
});

test("practice picker resumes the second 无双 response and keeps the normal game intact",async()=>{
  const saved=serialize(startChosenProductTable("msgs-228-classic",602));
  const app=await open("./tests/ClassicTable.tsx",{width:1120,height:670,clock:{time:1},storage:{[SAVE_KEY]:saved}});
  await app.press("启动游戏");
  await app.waitFor("id:classic-picker");
  expect(app.shows("id:resume")).toBe(false);
  await app.press("id:practice-dodge");
  expect(app.texts().some(t=>t.includes("第 1/2 张闪"))).toBe(true);
  await app.press("id:skill-龙胆");
  expect(app.texts().some(t=>t.includes("龙胆") && t.includes("第 1/2 张闪"))).toBe(true);
  await app.press("id:card-12");
  expect(app.texts().some(t=>t.includes("当闪") && t.includes("第 1/2 张闪"))).toBe(true);
  await app.press("id:confirm");
  expect(app.texts().some(t=>t.includes("第 2/2 张闪"))).toBe(true);
  await app.waitUntil(()=>!!app.storage()[classicSlot] && JSON.parse(app.storage()[classicSlot]).moves.length===51);
  expect(app.storage()[SAVE_KEY]).toBe(saved);
  const restored=await open("./tests/ClassicTable.tsx",{width:390,height:844,clock:{time:1},storage:app.storage()});
  await restored.press("启动游戏");
  await restored.waitFor("id:resume");
  await restored.press("id:resume");
  expect(restored.texts().some(t=>t.includes("第 2/2 张闪"))).toBe(true);
  await restored.press("id:card-57");
  await restored.press("id:confirm");
  await restored.waitUntil(()=>JSON.parse(restored.storage()[classicSlot]).moves.length>=52);
  expect(load(restored.storage()[classicSlot]).state.players[0].hp).toBe(2);
  expect(restored.storage()[SAVE_KEY]).toBe(saved);
});

test("the five-seat exercise can finish on autopilot and clears only its own slot",async()=>{
  const original=serialize(startChosenProductTable("msgs-228-classic",129));
  const app=await open("./tests/ClassicTable.tsx",{width:1120,height:670,clock:{time:1},storage:{[SAVE_KEY]:original}});
  await app.press("启动游戏");
  await app.waitFor("id:practice-full");
  await app.press("id:practice-full");
  await app.waitUntil(()=>!!app.storage()[classicSlot]);
  await app.press("id:auto");
  await app.waitFor("id:finish",{timeout:400000});
  expect(app.texts().some(t=>t.includes("内奸获胜"))).toBe(true);
  await app.waitUntil(()=>!app.storage()[classicSlot]);
  await app.press("id:finish");
  await app.waitFor("id:classic-picker");
  expect(app.shows("id:resume")).toBe(false);
  expect(app.storage()[SAVE_KEY]).toBe(original);
},240000);
