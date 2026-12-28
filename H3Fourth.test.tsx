import {open,expect,test} from "nsh/test";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {cases,fourthAt} from "./tests/h3-fourth.ts";
import {encode} from "./engine/match.ts";
import {load,SAVE_KEY} from "./ui/session.ts";

for(const {versionKey:key,name,pairs} of cases){
  if(enableHeroPilot && String(pilotVersion)===key)test(name+(pairs?" 排位":" 身份")+" · draft and load",async()=>{
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:pairs?4:1}});
    await app.press("启动游戏");
    await app.waitFor("id:new");
    if(pairs){
      await app.press("id:group-1");
      await app.press("id:mode-10");
    }
    await app.press("id:new");
    await app.waitFor("id:general-2");
    expect(app.texts().includes(name)).toBe(true);
    await app.press("id:general-2");
    await app.waitFor("id:board");
    await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
    expect(load(app.storage()[SAVE_KEY]).state.players[0].general?.versionKey).toBe(key);
  });
}

// Each row resumes an actual seeded match immediately before an explicit choice.
for(const [id,pairs,seed,variant,rev,path,skill,branch] of [
  [2161, false, 1, 0, 5, ["skill-msgs-2161-classic/sk-2162","choice-0","choice-0"], 2162, "dismantle"],
  [2161, false, 1, 0, 27, ["choice-0"], 2163, "discard"],
  [2161, false, 1, 0, 65, ["choice-0"], 2163, "mixed"],
  [2161, false, 1, 0, 92, ["choice-0"], 2163, "unavailable"],
  [2217, false, 1, 0, 5, ["choice-0"], 2220, "order"],
  [2217, false, 1, 0, 15, ["choice-0"], 2221, "dealt"],
  [2217, false, 1, 2, 44, ["choice-0"], 2221, "received"],
  [1983, false, 1, 0, 5, ["skill-msgs-1983-classic/sk-15408","choice-0","choice-1"], 15408, "armor"],
  [1983, false, 1, 0, 9, ["skill-msgs-1983-classic/sk-15409","choice-0","choice-1"], 15409, "offensive"],
  [1983, false, 1, 0, 54, ["choice-0","choice-1"], 15408, "weapon"],
  [2224, false, 1, 0, 26, ["choice-0"], 2227, "equip"],
  [2224, false, 1, 92, 25, ["choice-0"], 2227, "damage"],
  [3300, false, 1, 0, 7, ["choice-0"], 3301, "discard"],
  [3300, false, 1, 0, 54, ["choice-0"], 3302, "discard"],
  [2846, false, 1, 0, 184, ["skill-msgs-2846-classic/sk-2847"], 2847, "draw"],
  [1642, false, 1, 0, 8, ["choice-0"], 1664, "store"],
  [3338, false, 1, 0, 47, ["choice-0"], 3339, "judge"],
  [3338, false, 1, 0, 48, ["choice-0"], 3340, "flip"],
  [2731, false, 1, 0, 106, ["choice-0"], 2747, "slash"],
  [2731, false, 1, 0, 210, ["choice-0"], 2746, "base"],
  [3170, false, 1, 0, 166, ["choice-0"], 3173, "base"],
  [3170, false, 1, 0, 159, ["choice-0"], 3174, "boost"],
  [2325, false, 1, 0, 6, ["choice-0"], 2348, "gift"],
  [2325, false, 1, 0, 22, ["choice-0"], 2347, "black"],
  [2325, false, 1, 0, 173, ["choice-0"], 2349, "summon"],
  [2325, true, 0, 0, 5, ["choice-0"], 2348, "gift"],
  [2325, true, 0, 0, 16, ["choice-0"], 2347, "black"],
  [2593, false, 1, 0, 5, ["card-149", "variant", "variant-4", "confirm"], 2658, "wine"],
  [2593, false, 1, 0, 22, ["choice-0"], 2659, "draw"],
  [2593, true, 0, 0, 4, ["card-86", "variant", "variant-4", "confirm"], 2658, "wine"],
  [2593, true, 0, 0, 11, ["choice-0"], 2659, "draw"],
  [1532, false, 1, 0, 7, ["choice-0"], 1550, "lock"],
  [1532, false, 1, 4, 8, ["choice-0"], 1549, "draw"],
] as const){
  const key="msgs-"+id+"-classic";
  if(enableHeroPilot && String(pilotVersion)!==key)continue;
  test("[sk-"+skill+"] "+key+(pairs?" 排位":" 身份")+" · "+branch,async()=>{
    const m=fourthAt(key,pairs,seed,rev,variant);
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    for(const control of path){
      await app.waitFor("id:"+control);
      await app.press("id:"+control);
    }
    await app.waitUntil(()=>{
      const save=app.storage()[SAVE_KEY];
      return JSON.parse(save).moves.length>rev && load(save).state.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.actor===0 && e.origin?.skillId==="sk-"+skill);
    });
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.actor===0 &&
      e.origin?.skillId==="sk-"+skill && e.origin.versionKey===key && e.origin.branchId===branch)).toBe(true);
  });
}

if(enableHeroPilot && String(pilotVersion)==="msgs-2217-classic")
  test("[sk-2220] 恂恂 · 读档后完成牌序并正常摸牌",async()=>{
    const m=fourthAt("msgs-2217-classic",false,1,7);
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    for(const rev of [7,8,9]){
      await app.waitFor("id:choice-0");
      await app.press("id:choice-0");
      await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>rev);
    }
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.players[0].hand.slice(-2)).toEqual([123,46]);
    expect(g.drawPile.slice(0,2)).toEqual([132,2]);
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.origin?.skillId==="sk-2220")).toBe(false);
  });
