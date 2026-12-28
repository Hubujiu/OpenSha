import {expect,test} from "nsh/test";
import {encode,legalActions,newMatch,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {fleetSkills,wangJun} from "../engine/abilities/fleet-binding.ts";
import {actOn,definePack} from "../engine/ruleset/pack.ts";
import {pilotIdentity,pilotKeys,pilotRegistry} from "../standard/hero-pilot.ts";
import {identity} from "../standard/identity.ts";
import {load} from "../ui/session.ts";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {pilotDecision} from "./hero-pilot.ts";

const mode=pilotIdentity(),[build,cut]=fleetSkills;
function toStep(n:number){
  let m=newMatch(mode,0);
  while(m.state.revision<n)m=submit(m,pilotDecision(m.state));
  return m;
}
const step=(m:ReturnType<typeof newMatch>)=>submit(m,pilotDecision(m.state));

test("[sk-4744] 王濬 · 筑舰 hidden selection, cancellation, retry and mid-choice save",()=>{
  const m=toStep(39),a=pilotDecision(m.state);
  expect(a).toMatchObject({type:"activate",name:build.key});
  expect(m.state.players[a.actor].general?.versionKey).toBe(wangJun.versionKey);
  expect(trySubmit(m,{...a,type:"activate",name:"筑舰"})).toMatchObject({accepted:false});
  const opened=step(m),one=step(opened);
  const other=perspective(one.state,0);
  expect(other.prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
  expect(other.actions).toEqual([]);
  expect(other.events).toEqual(m.state.events);
  const cancelled=submit(one,legalActions(one.state).at(-1)!);
  expect(cancelled.state.events).toEqual(m.state.events);
  expect(cancelled.state.turn.flags).toEqual(m.state.turn.flags);
  expect(trySubmit(cancelled,a).accepted).toBe(false);
  expect(legalActions(cancelled.state).some(x=>x.type==="activate" && x.name===build.key)).toBe(true);
  const back=load(encode(one)),done=step(step(back));
  expect(done.state.players.map(p=>p.hand.length-m.state.players[p.seat].hand.length)).toEqual([0,0,1,1,0]);
  expect(legalActions(done.state).some(x=>x.type==="activate" && x.name===build.key)).toBe(false);
  expect("hand" in perspective(done.state,0).players[2]).toBe(false);
  const events=publicVoiceEvents("pilot",perspective(done.state,0).events);
  const address={versionKey:wangJun.versionKey,kind:"skill" as const,skillId:build.id,sourceId:"printed",branchId:"base"};
  expect(events.filter(e=>e.address).map(e=>e.address)).toEqual([address]);
  const asset={address,approved:false,audio:"test-only",subtitle:"test",take:1};
  const queue=heroVoiceQueue([asset]);
  queue.reset("pilot");queue.observe(events);
  expect(queue.take()).toBe(undefined);
  const testQueue=heroVoiceQueue([{...asset,approved:true}]);
  testQueue.reset("pilot");testQueue.observe(events);
  expect(testQueue.take()?.clip.audio).toBe("test-only");
  testQueue.reset("pilot",back.state.sequence);
  testQueue.observe(publicVoiceEvents("pilot",back.state.events));
  expect(testQueue.take()).toBe(undefined);
});

test("[sk-4745] 王濬 · 断索 clears only the selected link before fire on a real chain",()=>{
  const m=toStep(142);
  expect(pilotDecision(m.state)).toMatchObject({type:"activate",name:cut.key});
  const done=step(step(step(m)));
  expect(done.state.players.slice(0,2).map(p=>[p.linked,p.hp])).toEqual([[false,2],[true,3]]);
  const events=done.state.events.filter(e=>e.seq>m.state.sequence);
  expect(events[0]).toMatchObject({type:"skill",origin:{versionKey:wangJun.versionKey,skillId:cut.id}});
  expect(events[1]).toMatchObject({type:"link",actor:0,active:false});
  expect(events.some(e=>e.type==="damage" && e.actor===0 && e.source===4 && e.nature==="fire")).toBe(true);
  expect(encode(restore(mode,encode(done)))).toBe(encode(done));
});

test("pilot identity rejects forged or unbound loadouts and unsigned saves",()=>{
  expect(()=>pilotIdentity(5,"王濬")).toThrow();
  expect(pilotKeys.filter(k=>k!=="msgs-2161-classic" && k!=="msgs-2217-classic" && k!=="msgs-1983-classic" && k!=="msgs-2224-classic").length).toBe(24);
  expect(pilotRegistry.size).toBe(29);
  expect(pilotRegistry.named("乐进")).toEqual([{name:"乐进",version:"经典",versionKey:"msgs-2224-classic"}]);
  expect(pilotRegistry.size-pilotRegistry.named("荀攸").length-pilotRegistry.named("李典").length-pilotRegistry.named("曹洪").length-pilotRegistry.named("乐进").length).toBe(25);
  expect(pilotRegistry.named("荀攸")).toEqual([{name:"荀攸",version:"经典",versionKey:"msgs-2161-classic"}]);
  expect(pilotIdentity(5,"msgs-2161-classic").identity!.generals.at(-1)?.skills).toEqual(["msgs-2161-classic/sk-2162","msgs-2161-classic/sk-2163"]);
  expect(pilotRegistry.named("李典")).toEqual([{name:"李典",version:"经典",versionKey:"msgs-2217-classic"}]);
  expect(pilotIdentity(5,"msgs-2217-classic").identity!.generals.at(-1)?.skills).toEqual(["msgs-2217-classic/sk-2220","msgs-2217-classic/sk-2221"]);
  expect(pilotRegistry.named("曹洪")).toEqual([{name:"曹洪",version:"经典",versionKey:"msgs-1983-classic"}]);
  expect(pilotIdentity(5,"msgs-1983-classic").identity!.generals.at(-1)?.skills).toEqual(["msgs-1983-classic/sk-15408","msgs-1983-classic/sk-15409"]);
  expect(pilotIdentity(5,"msgs-2224-classic").identity!.generals.at(-1)?.skills).toEqual(["msgs-2224-classic/sk-2227"]);
  for(const id of [3990,3998,3956,4084,3776,263,3300,2846,1642,3338,2731,3170,2325,2593,1532,2224,1983,2217,2161]){
    const key="msgs-"+id+"-classic";
    expect(pilotRegistry.get(key)?.versionKey).toBe(key);
    expect(()=>pilotIdentity(5,key,"{}")).toThrow();
  }
  for(const key of ["msgs-12409-classic"]){
    expect(pilotRegistry.get(key)?.versionKey).toBe(key);
    expect(()=>pilotIdentity(5,key)).toThrow();
  }
  const config=mode.identity!,h=config.generals.at(-1)!;
  for(const forged of [{...h,skills:[cut.key]},{...h,versionKey:"msgs-4743-alt"},{...h,portable:["筑舰"]}])
    expect(()=>newMatch({...mode,identity:{...config,generals:[...config.generals.slice(0,-1),forged]}},0)).toThrow();
  expect(()=>restore(mode,JSON.stringify({version:1,scenario:mode.id,moves:[],seed:0}))).toThrow();
  expect(()=>restore(identity(5),encode(newMatch(mode,0)))).toThrow();
  expect(()=>restore(mode,encode(newMatch(identity(5),0)))).toThrow();
});

test("pilot native subscription is addressable by exact DSL key only",()=>{
  const make=(key:string)=>pilotIdentity(5,wangJun.versionKey,definePack([{
    id:90010,title:"测试",bindTo:{skill:{name:key}},point:"主动发动",body:actOn({draw:{who:"owner",n:1}}),
  }]));
  for(const key of [build.key,"筑舰","msgs-4743-alt/sk-4744"]){
    let m=newMatch(make(key),0);
    while(m.state.revision<39)m=step(m);
    const a=legalActions(m.state).find(x=>x.type==="activate" && x.name==="rule#90010");
    expect(!!a).toBe(key===build.key);
    if(a)expect(submit(m,a).state.players[a.actor].hand.length).toBe(m.state.players[a.actor].hand.length+1);
  }
});

test("a private draft pick never publishes the pilot owner or a voice origin",()=>{
  const m=step(step(newMatch(mode,6)));
  expect(m.state.players[1].general?.versionKey).toBe(wangJun.versionKey);
  const v=perspective(m.state,2);
  expect(v.players[1].general).toBe(undefined);
  expect(publicVoiceEvents("pilot",v.events).some(e=>e.address)).toBe(false);
  const hidden=perspective(load(encode(m)).state,2);
  expect(hidden.players[1].general).toBe(undefined);
  expect(hidden.events).toEqual(v.events);
});
