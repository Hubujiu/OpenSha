import {open,expect,test} from "nsh/test";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {cases,fifthAt} from "./tests/h3-fifth.ts";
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
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.players[0].general?.versionKey).toBe(key);
    if(key==="msgs-14304-classic"){
      expect(g.players[0].hand.slice(4,6)).toEqual([162,163]);
      expect(g.events.filter(e=>e.type==="skill" && e.actor===0 && e.turn===0 && e.origin?.versionKey===key &&
        e.origin.skillId==="sk-14287" && e.origin.sourceId==="printed" && e.origin.branchId==="opening").length).toBe(1);
    }
  });
}

// Each row resumes an actual seeded match immediately before an explicit choice.
for(const [id,pairs,seed,variant,rev,path,skill,branch] of [
  [2889,false,1,0,7,["choice-0"],2918,"nearest"],
  [2889,false,1,0,132,["choice-0"],2919,"trick"],
  [2494,false,1,0,13,["choice-0"],2507,"draw"],
  [2494,false,220,0,64,["choice-0"],2508,"inherit"],
  [2494,false,220,0,73,["choice-0"],2509,"draw"],
  [2752,false,1,0,5,["choice-0"],2765,"limit"],
  [2752,false,1,0,9,["choice-0"],2761,"draw"],
  [14304,false,9,77,10,["choice-0"],14287,"draw"],
  [14304,false,1,77,22,["choice-0"],14290,"extra"],
  [14393,false,1,0,6,["choice-0"],14395,"first"],
  [14393,false,1,0,7,["skill-msgs-14393-classic/sk-14394"],14394,"replace"],
  [16130,false,1,0,8,["choice-0"],16132,"spend"],
  [16130,false,1,0,24,["choice-0"],16133,"raid"],
  [16130,false,1,0,98,["choice-0"],16134,"draw"],
  [16130,true,4,0,7,["choice-0"],16132,"spend"],
  [16130,true,4,0,21,["choice-0"],16133,"raid"],
  [16130,true,4,0,100,["choice-0"],16134,"draw"],
] as const){
  const key="msgs-"+id+"-classic";
  if(enableHeroPilot && String(pilotVersion)!==key)continue;
  test("[sk-"+skill+"] "+key+(pairs?" 排位":" 身份")+" · "+branch,async()=>{
    const m=fifthAt(key,pairs,seed,rev,variant);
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
      e.origin?.skillId==="sk-"+skill && e.origin.versionKey===key && e.origin.sourceId===(skill===2509?"sk-2508":"printed") && e.origin.branchId===branch)).toBe(true);
  });
}
