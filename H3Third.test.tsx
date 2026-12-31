import {open,expect,test} from "nsh/test";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {cases,thirdAtAsync} from "./tests/h3-third.ts";
import {encode} from "./engine/match.ts";
import {load,loadAsync,SAVE_KEY} from "./standard/archive-session.ts";

for(const {versionKey:key,name} of cases){
  if(enableHeroPilot && String(pilotVersion)===key)test(name+" 身份"+" · draft and load",async()=>{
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

// Each row resumes an actual seeded match immediately before an explicit choice.
for(const [id,seed,variant,rev,choice,skill,branch] of [
  [3990,1,0,64,0,3991,"store"],
  [3998,1,0,25,0,3999,"cancel"],
  [3998,1,0,41,0,4000,"draw"],
  [3998,1,0,112,0,4000,"retaliate"],
  [3956,1,1,5,0,3963,"choose"],
  [3956,1,1,11,0,3964,"judge"],
  [3956,1,1,12,0,3962,"base"],
  [4084,1,1,64,1,4086,"trick"],
  [4084,1,1,132,0,4085,"base"],
  [3776,1,0,5,0,3778,"post"],
  [3776,1,0,50,0,3777,"inspect"],
  [263,139,1,35,0,264,"store"],
  [263,139,1,146,1,265,"heal"],
  [263,139,1,148,1,273,"strike"],
] as const){
  const key="msgs-"+id+"-classic";
  if(enableHeroPilot && String(pilotVersion)!==key)continue;
  test("[sk-"+skill+"] "+key+" 身份"+" · "+branch,async()=>{
    const m=await thirdAtAsync(key,seed,rev,variant);
    const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-"+choice);
    await app.press("id:choice-"+choice);
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>rev);
    const g=(await loadAsync(app.storage()[SAVE_KEY])).state;
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.actor===0 &&
      e.origin?.skillId==="sk-"+skill && e.origin.versionKey===key && e.origin.branchId===branch)).toBe(true);
  });
}
