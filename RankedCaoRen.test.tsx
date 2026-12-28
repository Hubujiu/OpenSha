import {expect,open,test} from "nsh/test";
import {newMatch,submit,encode} from "./engine/index.ts";
import {renDecision} from "./tests/h4b-ren-policy.ts";
import {rankedPairs} from "./standard/ranked.ts";
import {load,SAVE_KEY} from "./ui/session.ts";

test("S12 曹仁 · resume and use 据守",async()=>{
  let m=newMatch(rankedPairs("msgs-1990-classic"),0);
  for(const step of [14,57]){
    while(m.state.revision<step)m=submit(m,renDecision(m.state));
    expect(m.state.prompt).toMatchObject({kind:"pick",actor:0,title:"据守 · 摸三张并翻面"});
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:18},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-0");
    await app.press("id:choice-0");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const saved=load(app.storage()[SAVE_KEY]).state;
    expect(saved.scenario.id).toBe(m.state.scenario.id);
    expect(saved.events.filter(e=>e.seq>m.state.sequence && e.type==="skill" && e.origin?.versionKey==="msgs-1990-classic")[0]).toMatchObject({
      actor:0,origin:{versionKey:"msgs-1990-classic",skillId:"sk-1991",sourceId:"printed"},
    });
    expect(saved.players[0].faceDown).toBe(true);
  }
});
