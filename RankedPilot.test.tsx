import {expect,open,test} from "nsh/test";
import {enableRankedPilot,rankedVersion} from "./content/ranked.ts";
import {encode,newMatch,submit} from "./engine/match.ts";
import {perspective} from "./engine/view.ts";
import {rankedPairs} from "./standard/ranked.ts";
import {draftBots,load,SAVE_KEY,startTable} from "./ui/session.ts";

const screen={width:1280,height:720,clock:{time:5}};

function chosen(key:string,seed=5,index=0){
  return draftBots(submit(newMatch(rankedPairs(key),seed),{type:"choose",actor:0,at:0,index}));
}

async function lobby(seed:number){
  const app=await open("./App.tsx",{...screen,clock:{time:seed}});
  await app.press("启动游戏");
  await app.waitFor("id:group-1");
  await app.press("id:group-1");
  await app.press("id:mode-10");
  await app.press("id:new");
  await app.waitFor("id:general-0");
  const opening=startTable(10,seed).state;
  const offers=perspective(opening,0).candidates;
  expect(offers).toHaveLength(3);
  const index=offers.findIndex(h=>h.versionKey===rankedVersion);
  expect(index>=0).toBe(enableRankedPilot);
  const shown=app.texts();
  for(const h of offers)expect(shown.includes(h.name)).toBe(true);
  for(const p of opening.players.slice(1)){
    expect(perspective(opening,p.seat).candidates).toHaveLength(0);
    for(const h of opening.draft!.pool[p.seat])expect(shown.includes(h.name)).toBe(false);
  }
  expect(app.storage()[SAVE_KEY]).toBe(undefined);
  await app.press("id:general-"+Math.max(index,0));
  await app.waitFor("id:board");
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.scenario.id).toBe(enableRankedPilot?rankedPairs(rankedVersion).id:"contest-1-pairs");
  expect(g.scenario.contest).toBe("pairs");
  expect(g.players[0].general?.versionKey===rankedVersion).toBe(enableRankedPilot);
  expect(g.players.every(p=>!p.role)).toBe(true);
  expect(g.players.map((_,i)=>g.players[(g.first+i)%4].team)).toEqual([0,1,1,0]);
  expect(g.events.filter(e=>e.type==="selected")).toHaveLength(4);
  return app;
}

test("双人排位 · mode 10 deals three private candidates and honors the build switch",async()=>{
  await lobby(5);
});

// Enabled versions must come through the live lobby. Other builds still
// exercise the same private draft via a replay of the four legal choices.
async function board(key:string,seed=5,index=0){
  const deal=chosen(key,seed,index);
  expect(deal.state.players[0].general?.versionKey).toBe(key);
  const live=enableRankedPilot && rankedVersion===key;
  const app=live ? await lobby(seed) :
    await open("./App.tsx",{...screen,storage:{[SAVE_KEY]:encode(deal)}});
  if(live){
    expect(app.storage()[SAVE_KEY]).toBe(encode(deal));
    await app.press("id:menu");
    await app.press("id:exit");
  }else await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  return {app,deal};
}

test("双人排位 · changing a pilot save to the ordinary table rejects resume and preserves the slot",async()=>{
  const row=JSON.parse(encode(chosen(rankedVersion)));
  row.scenario="contest-1-pairs";
  const text=JSON.stringify(row);
  const app=await open("./App.tsx",{...screen,storage:{[SAVE_KEY]:text}});
  await app.press("启动游戏");
  await app.waitFor("id:new");
  expect(app.shows("id:resume")).toBe(false);
  expect(app.texts().some(s=>s.includes("无法读取上局"))).toBe(true);
  await app.press("id:new");
  await app.press("id:keep");
  expect(app.storage()[SAVE_KEY]).toBe(text);
});

test("[sk-4368] 双人排位 · resume 裴秀, privately select two cards and commit 爵制",async()=>{
  const key="msgs-4367-classic";
  const {app,deal}=await board(key);
  await app.press("id:skill-"+key+"/sk-4368");
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===7);
  const pending=load(app.storage()[SAVE_KEY]).state;
  expect(pending.players[0].hand).toEqual(deal.state.players[0].hand);
  expect(perspective(pending,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  expect(app.texts().includes("确认")).toBe(true);
  await app.press("id:choice-3");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===8);
  const saved=load(app.storage()[SAVE_KEY]).state;
  expect(saved.scenario.id).toBe(deal.state.scenario.id);
  expect(saved.players[0].hand).toEqual([80,35,86,130]);
  expect(saved.events.filter(e=>e.type==="skill" && e.origin?.skillId==="sk-4368")).toHaveLength(1);
  expect(saved.events.slice(-3)[0]).toMatchObject({type:"skill",actor:0,origin:{versionKey:key,skillId:"sk-4368",sourceId:"printed"}});
});

test("[sk-3676] 双人排位 · 羊祜 equips all empty slots and spends 戎备 once",async()=>{
  const key="msgs-3670-classic";
  const {app}=await board(key);
  const button="id:skill-"+key+"/sk-3676";
  await app.press(button);
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===6);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.players[0].equipment).toEqual({weapon:137,armor:153,offensive:160,defensive:154,treasure:161});
  expect(g.events.slice(-6)[0]).toMatchObject({type:"skill",actor:0,
    origin:{versionKey:key,skillId:"sk-3676",sourceId:"printed",branchId:"base"}});
  expect(app.shows(button)).toBe(false);
});

test("[sk-13244] 双人排位 · 界张嶷 seals 镇压 and resolves 怃戎 after the response",async()=>{
  const key="msgs-13237-classic";
  const {app,deal}=await board(key);
  await app.press("id:skill-"+key+"/sk-13244");
  await app.press("id:choice-0");
  expect(app.texts().includes("镇压")).toBe(true);
  await app.press("id:choice-0");
  await app.wait(500);
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===8);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.events.slice(-3)[0]).toMatchObject({type:"skill",actor:0,
    origin:{versionKey:key,skillId:"sk-13244",sourceId:"printed",branchId:"strike"}});
  expect(g.players[1].hp).toBe(deal.state.players[1].hp-1);
  expect(g.players[0].hand.length).toBe(deal.state.players[0].hand.length+1);
});

test("[sk-4745] 双人排位 · 王濬 links 吕布 then resolves 断索 before fire damage",async()=>{
  const key="msgs-4743-classic";
  const {app,deal}=await board(key,2139,1);
  const button="id:skill-"+key+"/sk-4745";
  expect(app.shows(button)).toBe(false);
  await app.press("id:card-116");
  await app.press("id:seat-1");
  await app.press("id:confirm");
  await app.press(button);
  await app.press("id:choice-0");
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===8);
  const g=load(app.storage()[SAVE_KEY]).state;
  const [link,skill,release,hit]=g.events.slice(-4);
  expect(link).toMatchObject({type:"link",actor:1,active:true});
  expect(skill).toMatchObject({type:"skill",actor:0,
    origin:{versionKey:key,skillId:"sk-4745",sourceId:"printed",branchId:"base"}});
  expect(release).toMatchObject({type:"link",actor:1,active:false});
  expect(hit).toMatchObject({type:"damage",actor:1,source:0,amount:1,nature:"fire"});
  expect(g.players[1].hp).toBe(deal.state.players[1].hp-1);
});
