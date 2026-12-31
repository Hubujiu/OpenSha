import {replayUntil} from "./replay-until.ts";
import {yieldBetweenActions} from "./yield.ts";
import {test,expect} from "nsh/test";
import {encode,perspective,submit,trySubmit} from "../engine/index.ts";
import {loadAsync} from "../standard/archive-session.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {contestById} from "../standard/contest.ts";
import {checkScenario} from "../engine/cards.ts";
import {decideYue,fourthAt} from "./yuejin-policy.ts";
import {yueKey as key} from "./offer-trials.ts";

test("[sk-2227] version scope excludes namesakes, national mode and ranked",()=>{
  expect(()=>pilotIdentity(5,"乐进")).toThrow();
  expect(()=>pilotIdentity(5,"msgs-2224-guozhan")).toThrow();
  expect(()=>pilotIdentity(8,key)).toThrow();
  expect(contestById("contest-1-pairs-"+key)).toBe(undefined);
  expect(()=>checkScenario({...pilotIdentity(5,key),id:"contest-1-pairs",contest:"pairs"})).toThrow();
});
for(const [seed,variant,rev,branch,source,target] of [
  [1,0,26,"pay",0,1],[1,93,26,"cancel",0,1],[1,0,27,"equip",0,1],
  [1,92,121,"equip",0,3],[17,95,111,"equip",4,1],[40,95,89,"equip",3,1],
  [1,91,27,"damage",0,1],[0,0,8,"damage",4,0]
] as const)test("[sk-2227] "+branch+" "+seed+"/"+variant+" @"+rev,async()=>{
  const m=await replayUntil(fourthAt(key,false,seed,0,variant),rev,g=>decideYue(g,variant)),g=m.state,q=g.prompt;
  if(q?.kind!=="pick")throw Error("Missing choice");
  expect(g.turn).toMatchObject({phase:"end",seat:target});
  expect(g.players[source].general?.versionKey).toBe(key);
  const viewer=(q.actor+1)%5,other=perspective(g,viewer);
  expect(other.actions).toEqual([]);
  expect(other.prompt).toEqual({kind:"pick",actor:q.actor,title:"选择中",options:[]});
  expect("hand" in other.players[q.actor]).toBe(false);
  const before=encode(m),a=decideYue(g,variant);
  if(a.type!=="choose")throw Error("Expected stamped choice");
  for(const bad of [{...a,index:-1},{...a,index:q.options.length},{...a,at:a.at-1},
      {...a,actor:viewer},{actor:a.actor,at:a.at,type:"end" as const}]){
    const rejected=trySubmit(m,bad);
    expect(rejected.accepted).toBe(false);
    expect(encode(rejected.match)).toBe(before);
    expect(encode(m)).toBe(before);
  }
  const n=submit(m,a),t=n.state,again=submit(await loadAsync(before),a);
  expect(again.state).toEqual(t);
  expect(encode(again)).toBe(encode(n));
  expect(trySubmit(n,a).accepted).toBe(false);
  const events=perspective(t,viewer).events.filter(e=>e.seq>g.sequence);
  const feed=publicVoiceEvents(key,events).filter(e=>!!e.address);
  if(branch==="cancel"){
    expect(feed).toEqual([]);
    expect(t.players[source].hand).toEqual(g.players[source].hand);
    expect(t.players[target].hp).toBe(g.players[target].hp);
    return;
  }
  if(branch==="pay"){
    expect(feed).toEqual([]);
    expect(t.prompt).toMatchObject({kind:"pick",actor:target,title:"骁果 · 弃置一张装备牌"});
    expect(t.transfers).toEqual([{id:53,src:3,dst:1,bottom:false}]);
    expect(t.players[source].hand.length).toBe(g.players[source].hand.length-1);
    return;
  }
  expect(feed.length).toBe(1);
  expect(feed[0].address).toEqual({kind:"skill",versionKey:key,skillId:"sk-2227",sourceId:"printed",branchId:branch});
  const i=events.findIndex(e=>e.seq===feed[0].seq);
  expect(events[i]).toMatchObject({type:"skill",actor:source,name:"骁果"});
  const queue=heroVoiceQueue([]);
  queue.reset(key,t.sequence);
  await yieldBetweenActions();
  queue.observe(publicVoiceEvents(key,perspective((await loadAsync(encode(n))).state,viewer).events));
  expect(queue.take()).toBe(undefined);
  if(branch==="damage"){
    expect(events[i+1]).toMatchObject({type:"damage",actor:target,source,amount:1,nature:"normal"});
    if(rev===8)expect(events[0]).toMatchObject({type:"discard",actor:source,card:24});
    else expect(t.players[target].equipment).toEqual(g.players[target].equipment);
  }else{
    const id=q.options[a.index].card!;
    expect(events[i-1]).toMatchObject({type:"discard",actor:target,card:id});
    expect(events[i+1]).toMatchObject({type:"draw",actor:source,amount:1});
    expect("card" in events[i+1]).toBe(false);
    expect(g.players[target].hand.includes(id)).toBe(rev===121);
    if(variant===95){
      const stored=rev===111?129:66;
      expect(g.players[target].storage).toEqual([stored]);
      expect(id).toBe(161);
      expect(t.transfers.slice(0,2).map(m=>[m.id,m.src,m.dst])).toEqual([[stored,10,1],[161,8,1]]);
    }
  }
});
