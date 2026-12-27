import {expect,open,test} from "nsh/test";
import {enableMaTraining,trainingVersion} from "./content/pve.ts";
import {encode,newMatch} from "./engine/match.ts";
import {maTraining,trainingTable} from "./standard/pve.ts";
import {automatic,load,SAVE_KEY} from "./ui/session.ts";

const screen={width:1280,height:720,clock:{time:1}};

async function resume(text:string){
  const app=await open("./App.tsx",{...screen,storage:{[SAVE_KEY]:text}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  return app;
}

test("守将训练 · lobby switch keeps the regular identity draft separate",async()=>{
  const app=await open("./App.tsx",screen);
  await app.press("启动游戏");
  await app.waitFor("id:mode-0");
  await app.press("id:mode-0");
  const table=trainingTable(trainingVersion);
  expect(app.texts().includes(table.seats[0].general!.name+"训练")).toBe(enableMaTraining);
  expect(app.texts().includes("开始训练")).toBe(enableMaTraining);
  await app.press("id:new");
  if(!enableMaTraining){
    await app.waitFor("id:general-0");
    await app.press("id:general-0");
    await app.waitFor("id:board");
  }
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.scenario.id===table.id).toBe(enableMaTraining);
  expect(!!g.scenario.identity).toBe(!enableMaTraining);
  expect(g.players.some(p=>p.general?.versionKey===trainingVersion)).toBe(enableMaTraining);
});

test("马面训练 · resume 炼狱 at end phase and choose all or decline",async()=>{
  const app=await resume(encode(newMatch(maTraining(),1)));
  await app.press("id:pass");
  await app.waitFor("id:choice-0");
  expect(app.texts().some(t=>t.includes("炼狱"))).toBe(true);
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===1);
  const pending=app.storage()[SAVE_KEY];
  await app.press("id:prompt-menu");
  expect(app.texts().includes("本地训练局")).toBe(true);
  expect(app.texts().some(t=>t.includes("undefined"))).toBe(false);
  await app.press("id:exit");
  expect(app.texts().some(t=>t.includes("马面训练局"))).toBe(true);
  await app.press("id:resume");
  await app.press("id:choice-1");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=2);
  const declined=load(app.storage()[SAVE_KEY]).state;
  expect(declined.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-16327")).toBe(false);
  expect(declined.events.some(e=>e.type==="damage")).toBe(false);

  const next=await resume(pending);
  await next.press("id:choice-0");
  await next.waitUntil(()=>JSON.parse(next.storage()[SAVE_KEY]).moves.length>=2);
  const accepted=load(next.storage()[SAVE_KEY]).state;
  expect(accepted.events.filter(e=>e.type==="skill" && e.origin?.skillId==="sk-16327")).toHaveLength(1);
  const burned=accepted.events.flatMap(e=>e.type==="damage" && e.source===0 && e.nature==="fire"?[e.actor]:[]);
  expect(burned).toEqual(accepted.players.slice(1).map(p=>p.seat));
  await next.press("id:log");
  expect(next.texts().some(t=>t.includes("发动「炼狱」"))).toBe(true);
});

test("马面训练 · a completed bot replay clears its local save",async()=>{
  let m=newMatch(maTraining(),1),last=m;
  while(m.state.prompt && m.moves.length<1500){last=m;m=automatic(m);}
  expect(m.state.result).not.toBeNull();
  const app=await resume(encode(last));
  if(last.state.prompt?.actor===0){
    await app.press(last.state.prompt.kind==="pick"?"id:prompt-menu":"id:menu");
    await app.press("id:toggle-auto");
  }
  await app.wait(900);
  await app.waitFor("id:finish");
  await app.waitUntil(()=>!app.storage()[SAVE_KEY]);
  expect(app.texts().some(t=>t.includes("undefined"))).toBe(false);
  await app.press("id:finish");
  await app.waitFor("id:new");
  expect(app.shows("id:resume")).toBe(false);
});

for(const [key,seed,title,skillId,effect] of [
  ["msgs-16322-classic",1,"反馈","sk-16325",1],
  ["msgs-16315-classic",9,"枭首","sk-16321","damage"],
  ["msgs-16328-classic",1,"强征","sk-16329",2],
  ["msgs-16342-classic",1,"魔箭","sk-16349","万箭齐发"],
  ["msgs-16351-classic",1,"驭兽","sk-16353","南蛮入侵"],
] as const){
  test("守将训练 · restore and confirm "+title,async()=>{
    let m=newMatch(trainingTable(key),seed);
    while(m.state.prompt && m.moves.length<200){
      const q=m.state.prompt;
      if(q.kind==="pick" && q.actor===0 && q.title===title)break;
      m=automatic(m);
    }
    const app=await resume(encode(m));
    await app.waitFor("id:choice-0");
    expect(app.texts().includes(title)).toBe(true);
    await app.press("id:choice-0");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>m.moves.length);
    const events=load(app.storage()[SAVE_KEY]).state.events.filter(e=>e.seq>m.state.sequence);
    expect(events[0]).toMatchObject({type:"skill",actor:0,origin:{versionKey:key,sourceId:"printed",skillId}});
    if(typeof effect==="number"){
      for(let i=1;i<=effect;i++)expect(events[i]).toMatchObject({type:"take",actor:0,card:null,obtain:true});
    }else if(effect==="damage")expect(events[1]).toMatchObject({type:"damage",actor:1,source:0,amount:3});
    else expect(events[1]).toMatchObject({type:"play",actor:0,as:effect,target:null});
  });
}
