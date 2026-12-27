import {expect,open,test} from "nsh/test";
import {enableRankedPilot,rankedVersion} from "./content/ranked.ts";
import {encode,newMatch,submit} from "./engine/match.ts";
import {perspective} from "./engine/view.ts";
import {s12Keys} from "./engine/contest/ranked-versions.ts";
import {decide as decideH4} from "./tests/h4.ts";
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
  await lobby(s12Keys.includes(rankedVersion)?4:5);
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
    await app.press(app.shows("id:prompt-menu")?"id:prompt-menu":"id:menu");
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

test("[sk-3809] 双人排位 · SP蔡文姬 recalls 火杀 with a private card after a cold start",async()=>{
  const key="msgs-3807-classic";
  const {app,deal}=await board(key,4,2);
  await app.press("id:card-155");
  await app.press("id:confirm");
  await app.press("id:card-31");
  await app.press("id:seat-1");
  await app.press("id:confirm");
  await app.wait(600);
  await app.waitFor("id:pass");
  await app.press("id:pass");
  await app.waitFor("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===8);
  const text=app.storage()[SAVE_KEY],pending=load(text).state;
  expect(pending.scenario.id).toBe(deal.state.scenario.id);
  expect(pending.turn.phase).toBe("end");
  expect(perspective(pending,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  const next=await open("./App.tsx",{...screen,storage:{[SAVE_KEY]:text}});
  await next.press("启动游戏");
  await next.waitFor("id:resume");
  await next.press("id:resume");
  await next.waitFor("id:choice-0");
  expect(next.texts().includes("默识 · 使用牌")).toBe(true);
  await next.press("id:choice-0");
  await next.waitUntil(()=>JSON.parse(next.storage()[SAVE_KEY]).moves.length>=9);
  const g=load(next.storage()[SAVE_KEY]).state;
  const events=g.events.filter(e=>e.seq>pending.sequence);
  expect(events[0]).toMatchObject({type:"skill",actor:0,
    origin:{versionKey:key,skillId:"sk-3809",sourceId:"printed",branchId:"first"}});
  expect(events[1]).toMatchObject({type:"play",actor:0,card:46,as:"火杀",target:1});
  expect(g.players[0].hand.includes(46)).toBe(false);
});

test("[sk-17496] 双人排位 · 谋郭攸之 privately checks 关羽, gives three names and refills with 裨阙",async()=>{
  const key="msgs-17464-classic";
  const {app,deal}=await board(key,4,2);
  const button="id:skill-"+key+"/sk-17496";
  await app.press(button);
  await app.press("id:choice-1");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===6);
  const pending=load(app.storage()[SAVE_KEY]).state;
  expect(pending.guo?.bique?.target).toBe(2);
  expect(app.texts().some(t=>t.includes("裨阙 · 对方手牌") && t.includes("白银狮子"))).toBe(true);
  expect(perspective(pending,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  for(let i=0;i<3;i++)await app.press("id:choice-0");
  expect(app.texts().includes("交给对方 3 张")).toBe(true);
  await app.press("id:choice-2");
  expect(app.texts().includes("摸 1 张")).toBe(true);
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===11);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.players[2].hand).toEqual([...deal.state.players[2].hand,31,46,126]);
  expect(g.players[0].hand).toHaveLength(3);
  expect(g.guo?.bique).toBe(undefined);
  expect(app.shows(button)).toBe(false);
  const events=g.events.filter(e=>e.seq>deal.state.sequence);
  expect(events[0]).toMatchObject({type:"skill",actor:0,
    origin:{versionKey:key,skillId:"sk-17496",sourceId:"printed",branchId:"view"}});
});

test("[sk-12410] 双人排位 · 界吴懿 pays for 奔袭 then adds 关羽 to 火杀",async()=>{
  const key="msgs-12409-classic";
  const {app,deal}=await board(key,4,2);
  await app.waitFor("id:choice-1");
  await app.press("id:choice-1");
  expect(app.texts().includes("确认弃置")).toBe(true);
  await app.press("id:choice-4");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===6);
  const paid=load(app.storage()[SAVE_KEY]).state;
  expect(paid.players[0].hand).toEqual([31,126,12,155]);
  expect(paid.raid?.reduction).toBe(1);
  expect(perspective(deal.state,0).players[2].distance).toBe(2);
  expect(perspective(paid,0).players[2].distance).toBe(1);
  const skill=paid.events.find(e=>e.type==="skill" && e.origin?.skillId==="sk-12410");
  expect(skill).toMatchObject({type:"skill",actor:0,
    origin:{versionKey:key,skillId:"sk-12410",sourceId:"printed",branchId:"base"}});
  await app.press("id:card-31");
  await app.press("id:seat-1");
  await app.press("id:confirm");
  await app.waitFor("id:choice-0");
  expect(app.texts().includes("奔袭 · 追加目标")).toBe(true);
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=8);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.raid?.added).toEqual([{seat:2}]);
  expect(g.raid?.choices.some(a=>a.seat===2)).toBe(false);
});

test("[sk-3845] 双人排位 · SP曹仁 pays one HP and selects a private discard with 伪溃",async()=>{
  const key="msgs-3833-classic",button="id:skill-"+key+"/sk-3845";
  const {app,deal}=await board(key,5,0);
  await app.press(button);
  await app.press("id:choice-1");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===6);
  const pending=load(app.storage()[SAVE_KEY]).state;
  expect(pending.players[0].hp).toBe(deal.state.players[0].hp-1);
  expect(pending.players[2].hand).toEqual(deal.state.players[2].hand);
  expect(perspective(pending,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  expect(app.texts().includes("伪溃 · 弃置一张手牌")).toBe(true);
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===7);
  const g=load(app.storage()[SAVE_KEY]).state;
  const events=g.events.filter(e=>e.seq>pending.sequence);
  expect(events[0]).toMatchObject({type:"skill",actor:0,
    origin:{versionKey:key,skillId:"sk-3845",sourceId:"printed",branchId:"discard"}});
  expect(events[1]).toMatchObject({type:"discard",actor:2,card:deal.state.players[2].hand[0]});
  expect(g.players[2].hand).toEqual(deal.state.players[2].hand.slice(1));
  expect(app.shows(button)).toBe(false);
});

test("[sk-3999] 双人排位 · 程昱 records 杀 and conceals the material for 设伏",async()=>{
  const key="msgs-3998-classic";
  const {app}=await board(key,4,2);
  await app.press("id:pass");
  for(const card of [31,46]){
    await app.press("id:card-"+card);
    await app.press("id:confirm");
  }
  await app.waitFor("id:choice-0");
  expect(app.texts().includes("设伏 · 记录牌名")).toBe(true);
  await app.press("id:choice-0");
  expect(app.texts().includes("设伏 · 扣置一张牌")).toBe(true);
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===8);
  const pending=load(app.storage()[SAVE_KEY]).state;
  expect(perspective(pending,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=9);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.lcTraps).toEqual([{actor:0,name:"杀",card:126}]);
  const other=perspective(g,1);
  expect(other.players[0].fields).toBe(undefined);
  expect(other.players[0].fieldCount).toBe(1);
  expect("lcTraps" in other).toBe(false);
  const event=other.events.find(e=>e.seq>pending.sequence && e.type==="skill" && e.actor===0);
  expect(event).toMatchObject({name:"设伏",origin:{versionKey:key,skillId:"sk-3999",sourceId:"printed",branchId:"set"}});
  expect(event && "card" in event).toBe(false);
});

test("[sk-4835] 双人排位 · 界周仓 restores the table and privately chooses 忠勇",async()=>{
  const key="msgs-2973-classic";
  const {app}=await board(key);
  await app.press("id:card-35");
  await app.press("id:seat-1");
  await app.press("id:confirm");
  await app.waitFor("id:choice-0");
  expect(app.texts().includes("忠勇 · 选择去向")).toBe(true);
  const pending=load(app.storage()[SAVE_KEY]).state;
  expect(perspective(pending,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>pending.revision);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.loyalty?.ban.cards.length).toBe(1);
  expect(g.players[0].hand).toContain(g.loyalty!.ban.cards[0]);
  expect(g.events.at(-1)).toMatchObject({actor:0,name:"忠勇",
    origin:{versionKey:key,skillId:"sk-4835",sourceId:"printed",branchId:"take"}});
});

test("[sk-3527] 双人排位 · 谋黄忠 commits 烈弓 on an unarmed 雷杀 after resume",async()=>{
  const key="msgs-3525-classic";
  const {app}=await board(key);
  await app.press("id:card-35");
  await app.press("id:seat-1");
  await app.press("id:confirm");
  await app.waitFor("id:choice-0");
  expect(app.texts().includes("烈弓")).toBe(true);
  const pending=load(app.storage()[SAVE_KEY]).state;
  expect(pending.events.at(-1)).toMatchObject({type:"play",actor:0,card:35,as:"杀"});
  expect(perspective(pending,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>pending.revision);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.events.find(e=>e.seq>pending.sequence)).toMatchObject({type:"skill",actor:0,name:"烈弓",
    origin:{versionKey:key,skillId:"sk-3527",sourceId:"printed",branchId:"reveal"}});
  expect(g.events.some(e=>e.seq>pending.sequence && e.type==="reveal")).toBe(false);
});

test("[sk-3523] 双人排位 · 谋马超 reaches the opposite seat with 马术 and commits 铁骑 after resume",async()=>{
  const key="msgs-3521-classic";
  const {app,deal}=await board(key);
  expect(perspective(deal.state,0).players[2].distance).toBe(1);
  await app.press("id:card-35");
  await app.press("id:seat-2");
  await app.press("id:confirm");
  await app.waitFor("id:choice-0");
  expect(app.texts().includes("铁骑")).toBe(true);
  await app.press("id:choice-0");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length===6);
  const pending=load(app.storage()[SAVE_KEY]).state;
  expect(perspective(pending,2).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  expect(pending.events.some(e=>e.type==="skill" && e.origin)).toBe(false);
  await app.press("id:choice-1");
  await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>=8);
  const g=load(app.storage()[SAVE_KEY]).state;
  expect(g.events.find(e=>e.seq>pending.sequence && e.type==="skill")).toMatchObject({actor:0,name:"铁骑",
    origin:{versionKey:key,skillId:"sk-3523",sourceId:"printed",branchId:"draw"}});
});

test("双人排位 · 界郭嘉 恢复真实天妒与遗计私选",async()=>{
  const key="msgs-2048-classic",scenario=rankedPairs(key);
  if(enableRankedPilot&&rankedVersion===key)await lobby(0);
  for(const [step,skill,branch] of [[23,"sk-3572","draw"],[24,"sk-3572","gift"],[75,"sk-3570","base"]] as const){
    let m=newMatch(scenario,0);
    while(m.state.revision<step)m=submit(m,decideH4(m.state,key,0));
    const app=await open("./App.tsx",{...screen,storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");
    await app.waitFor("id:resume");
    await app.press("id:resume");
    await app.waitFor("id:choice-0");
    expect(perspective(m.state,1).actions).toEqual([]);
    await app.press("id:choice-0");
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.events.find(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.versionKey===key)).toMatchObject({
      type:"skill",actor:0,origin:{versionKey:key,sourceId:"printed",skillId:skill,branchId:branch}});
  }
});

test("[sk-4656] 双人排位 · 界典韦 恢复强袭两种支付",async()=>{
  const key="msgs-1065-classic",scenario=rankedPairs(key);
  if(enableRankedPilot&&rankedVersion===key)await lobby(37);
  for(const [step,index,branch] of [[18,1,"weapon"],[38,0,"hp"]] as const){
    let m=newMatch(scenario,37);
    while(m.state.revision<step)m=submit(m,decideH4(m.state,key,0));
    const app=await open("./App.tsx",{...screen,storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");await app.waitFor("id:resume");await app.press("id:resume");
    await app.waitFor("id:choice-"+index);await app.press("id:choice-"+index);
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const g=load(app.storage()[SAVE_KEY]).state;
    expect(g.events.find(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.versionKey===key)).toMatchObject({actor:0,origin:{versionKey:key,sourceId:"printed",skillId:"sk-4656",branchId:branch}});
  }
});

test("[sk-4658] 双人排位 · 界荀彧 恢复驱虎与节命",async()=>{
  const key="msgs-2153-classic",scenario=rankedPairs(key);
  if(enableRankedPilot&&rankedVersion===key)await lobby(5);
  for(const [step,index] of [[5,0],[6,2],[45,0],[46,1]] as const){
    let m=newMatch(scenario,5);
    while(m.state.revision<step)m=submit(m,decideH4(m.state,key,0));
    const app=await open("./App.tsx",{...screen,storage:{[SAVE_KEY]:encode(m)}});
    await app.press("启动游戏");await app.waitFor("id:resume");await app.press("id:resume");
    await app.waitFor("id:choice-"+index);await app.press("id:choice-"+index);
    await app.waitUntil(()=>JSON.parse(app.storage()[SAVE_KEY]).moves.length>step);
    const saved=JSON.parse(app.storage()[SAVE_KEY]);
    expect(saved.moves[step]).toEqual([step,0,0,index]);
    const g=load(app.storage()[SAVE_KEY]).state;
    if(step===46)expect(g.events.filter(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.versionKey===key)).toMatchObject([
      {actor:0,origin:{versionKey:key,skillId:"sk-4660",branchId:"draw"}},
      {actor:0,origin:{versionKey:key,skillId:"sk-4660",branchId:"bonus"}},
    ]);
  }
});
