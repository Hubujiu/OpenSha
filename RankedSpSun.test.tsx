import {expect,open,test} from "nsh/test";
import {newMatch,submit,encode} from "./engine/index.ts";
import {sun,sunDecision} from "./tests/sun-pilot.ts";
import {rankedPairs} from "./standard/ranked.ts";
import {load,SAVE_KEY} from "./ui/session.ts";

test("S12 SP孙尚香 · resume the same real table at 良助 and post-awakening 枭姬",async()=>{
  let m=newMatch(rankedPairs(sun),18);
  for(const step of [11,116]){
    while(m.state.revision<step)m=submit(m,sunDecision(m.state));
    expect(m.state.prompt).toMatchObject({kind:"pick",actor:0,title:step===11?"良助":"枭姬"});
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:18},storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-0");
    await app.press("id:choice-0");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const saved=load(app.storage()[SAVE_KEY]).state;
    expect(saved.scenario.id).toBe(m.state.scenario.id);
    expect(saved.events.filter(e=>e.seq>m.state.sequence && e.type==="skill" && e.origin?.versionKey===sun)[0]).toMatchObject({
      actor:0,origin:{versionKey:sun,skillId:step===11?"sk-3641":"sk-3007",sourceId:step===11?"printed":"derived"},
    });
    if(step===116)expect(saved.players[0].maxHp).toBe(4);
  }
});
