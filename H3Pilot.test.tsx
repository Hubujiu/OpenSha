import {caoAt} from "./tests/cao-pilot.ts";
import {caiMode} from "./tests/cai-pilot.ts";
import {open,expect,test} from "nsh/test";
import {encode} from "./engine/match.ts";
import {load,SAVE_KEY} from "./ui/session.ts";
import {simaAt} from "./tests/sima-pilot.ts";
import {caiAt} from "./tests/cai-pilot.ts";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";

test("[sk-3610] 司马朗 · resume, pay, heal, verify saved result",async()=>{
  const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(simaAt(1,57))}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  await app.press("id:skill-msgs-3602-classic/sk-3610");
  for(let i=0;i<3;i++)await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===61);
  expect(encode(load(app.storage()[SAVE_KEY]))).toBe(encode(simaAt(1,61)));
});

test("[sk-3808] SP蔡文姬 · resume helper private choice and rescue",async()=>{
  const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(caiAt(17,49))}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:choice-0");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=50);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.events.some(e=>e.type==="skill" && e.origin?.branchId==="peach")).toBe(true);
});

for(const [name,key,seed] of [["司马朗","msgs-3602-classic",1],["SP曹仁","msgs-3833-classic",1],["SP蔡文姬","msgs-3807-classic",1],["SP蔡文姬","msgs-3807-classic",4]] as const){
  if(enableHeroPilot && String(pilotVersion)===key)test(name+(seed===4?" 排位":" 身份")+" · opt-in new draft and cold save",async()=>{
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:seed}});
    await app.press("启动游戏");
    await app.waitFor("id:new");
    if(seed===4){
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

for(const [title,m,path,skillId] of [
  ["伪溃",caoAt(1,5),["skill-msgs-3833-classic/sk-3845","choice-0","choice-0"],"sk-3845"],
  ["励战",caoAt(1,24),["choice-0"],"sk-3848"],
  ["默识身份",caiAt(1,17,caiMode),["choice-0"],"sk-3809"],
  ["陈情身份",caiAt(1,19,caiMode),["choice-0"],"sk-3808"],
  ["默识排位",caiAt(4,13),["choice-0"],"sk-3809"],
  ["郡兵",simaAt(1,62),["choice-0"],"sk-3609"],
] as const){
  test("["+skillId+"] "+title+" · live decision and public origin",async()=>{
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    for(const id of path){
      await app.waitFor("id:"+id);
      await app.press("id:"+id);
    }
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=m.state.revision+path.length);
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.origin?.skillId===skillId &&
      e.origin.versionKey===m.state.players[0].general?.versionKey)).toBe(true);
  });
}
