import {open,expect,test} from "nsh/test";
import {enableHeroPilot,pilotVersion} from "./content/hero-pilot.ts";
import {newMatch,submit,encode,trySubmit,legalActions,perspective} from "./engine/index.ts";
import {pilotIdentity} from "./standard/hero-pilot.ts";
import {load,SAVE_KEY} from "./standard/archive-session.ts";
import {kuaiDecision} from "./tests/kuai.ts";

for(const [key,name,step,id] of [["msgs-3101-classic","蒯越蒯良",9,"sk-3103"]] as const){
  if(enableHeroPilot && String(pilotVersion)!==key)continue;
  if(enableHeroPilot)test(name+" · draft and load",async()=>{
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
  test(name+" · restore and confirm "+id,async()=>{
    let m=newMatch(pilotIdentity(5,key),1);
    while(m.state.revision<step)m=submit(m,kuaiDecision(m.state,1));
    const a=legalActions(m.state),before=encode(m);
    const other=perspective(m.state,1);
    expect(other.actions.length).toBe(0);
    expect(other.prompt?.kind==="pick" && other.prompt.options).toEqual([]);
    expect(trySubmit(m,{...a[0],actor:1}).accepted).toBe(false);
    const cancel=submit(m,a.at(-1)!);
    expect(cancel.state.events.some(e=>e.seq>m.state.sequence && e.type==="skill" &&
      e.origin?.versionKey===key && e.origin.skillId===id)).toBe(false);
    expect(encode(m)).toBe(before);
    const app=await open("./tests/Archive.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:before}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-0");
    await app.press("id:choice-0");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.events.some(e=>e.seq>m.state.sequence && e.type==="skill" &&
      e.origin?.versionKey===key && e.origin.skillId===id)).toBe(true);
  });
}
