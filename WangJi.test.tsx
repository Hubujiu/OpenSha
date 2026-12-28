import {open,expect,test} from "nsh/test";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {newMatch,submit,encode,trySubmit,legalActions,perspective} from "./engine/index.ts";
import {pilotIdentity} from "./standard/hero-pilot.ts";
import {load,SAVE_KEY} from "./ui/session.ts";
import {wangDecision} from "./tests/wangji.ts";

const key="msgs-17025-classic",name="界王基",id="sk-17041";
if(!enableHeroPilot || String(pilotVersion)===key){
  if(enableHeroPilot)test(name+" · draft and load",async()=>{
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1}});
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
  for(const step of [6,19])test(name+" · restore and confirm "+id+" at "+step,async()=>{
    let m=newMatch(pilotIdentity(5,key),1);
    while(m.state.revision<step)m=submit(m,wangDecision(m.state,step===19));
    const a=legalActions(m.state),before=encode(m);
    const other=perspective(m.state,1);
    expect(other.actions.length).toBe(0);
    expect(other.prompt?.kind==="pick" && other.prompt.options).toEqual([]);
    expect(trySubmit(m,{...a[0],actor:1}).accepted).toBe(false);
    if(step===6){
      const cancel=submit(m,a.at(-1)!);
      expect(cancel.state.events.some(e=>e.seq>m.state.sequence && e.type==="skill" &&
      e.origin?.versionKey===key && e.origin.skillId===id)).toBe(false);
    }
    expect(encode(m)).toBe(before);
    const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:before}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-0");
    await app.press("id:choice-0");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" &&
      e.origin?.versionKey===key && e.origin.skillId===id && e.origin.branchId===(step===6?"fund":"discard"))).toBe(true);
  });
}
