import {expect,test} from "nsh/test";
import {encode,submit,trySubmit,perspective} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {cases,fifthAt,decideFifth} from "./h3-fifth.ts";
import {seasonPool} from "../engine/contest/s12.ts";
import {rankedFourthPilot} from "../standard/contest.ts";

test("S12 · only Shi Deng Ai enters the fifth trial",()=>{
  const modes=cases.filter(c=>c.pairs);
  expect(modes.map(c=>c.versionKey).sort()).toEqual(["msgs-16130-classic"]);
  for(const c of modes)expect(seasonPool(c.mode).filter(h=>h.versionKey).map(h=>h.name)).toEqual([c.name]);
  for(const c of cases)if(!modes.some(m=>m.versionKey===c.versionKey))
    expect(()=>rankedFourthPilot(c.versionKey)).toThrow();
});
for(const [id,pairs,seed,rev,variant] of [
  [2889,false,1,7,0],[2494,false,1,13,0],[2494,false,220,73,0],[2752,false,1,9,0],
  [14304,false,1,22,77],[14393,false,1,6,0],[16130,false,1,8,0],[16130,true,4,7,0]
] as const){
  const key="msgs-"+id+"-classic";
  test(key+(pairs?" ranked":" identity")+" · nonacting seat, cold restore",()=>{
    const m=fifthAt(key,pairs,seed,rev,variant),before=encode(m),other=perspective(m.state,1);
    expect(other.prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
    expect(other.actions).toEqual([]);
    const a=decideFifth(m.state,key,variant);
    expect(a.actor).toBe(0);
    expect(trySubmit(m,{...a,actor:1}).accepted).toBe(false);
    expect(encode(m)).toBe(before);
    const restored=load(before);
    expect(restored.state).toEqual(m.state);
    expect(encode(submit(restored,a))).toBe(encode(submit(m,a)));
  });
}

import {checkState,legalActions} from "../engine/index.ts";
import {checkFrame,project} from "../engine/kernel.ts";
import {discardOptions} from "../engine/rules.ts";
import {grantVeils} from "../engine/abilities/msgs-14304.ts";

test("[sk-14287] grant once between initial hands and first turn, without shuffling derived IDs",()=>{
  const key="msgs-14304-classic",m=fifthAt(key,false,1,5,77),g=m.state;
  const p=g.players[0],before=encode(m);
  expect(g.initialOrder.length).toBe(162);
  expect(g.initialOrder.every(i=>i<162)).toBe(true);
  expect(g.transfers.slice(20,22)).toEqual([162,163].map(id=>({id,src:2,dst:3,bottom:false})));
  expect(p.hand.slice(4,6)).toEqual([162,163]);
  const opened=g.events.filter(e=>e.type==="skill" && e.origin?.branchId==="opening");
  expect(opened.length).toBe(1);
  expect(opened[0]).toMatchObject({actor:0,turn:0,origin:{versionKey:key,sourceId:"printed",skillId:"sk-14287",branchId:"opening"}});
  expect(opened[0].seq<g.events.find(e=>e.type==="turn")!.seq).toBe(true);
  expect(discardOptions(g,p).choices).toEqual(p.hand.filter(i=>i<162));
  expect(discardOptions(g,p).allowance).toBe(p.hp+2);
  expect(grantVeils(g,0)).toBe(false);
  expect(encode(m)).toBe(before);
  const bad=project(g);
  bad.people[0].hand=[...p.hand,162];
  expect(()=>checkFrame(bad)).toThrow();
  expect(load(before).state).toEqual(g);
  checkState(g);
});

test("[sk-14287] counter, private return and two-target exchange survive restore",()=>{
  const key="msgs-14304-classic";
  let m=fifthAt(key,false,1,6,77);
  const a=legalActions(m.state).find(a=>a.type==="play" && a.card===162 && a.extra?.length===1)!;
  expect(a.type).toBe("play");
  m=submit(m,a);
  expect(m.state.prompt?.kind).toBe("counter");
  for(let step=0;step<20 && m.state.resolving.includes(162);step++){
    const q=m.state.prompt!,actions=legalActions(m.state);
    if(q.kind==="pick")expect(perspective(m.state,1).prompt).toMatchObject({title:"选择中",options:[]});
    const next=q.kind==="counter"?actions.find(a=>a.type==="pass")!:actions[0];
    const restored=load(encode(m));
    m=submit(m,next);
    checkState(m.state);
    expect(submit(restored,next).state).toEqual(m.state);
  }
  expect(m.state.events.filter(e=>e.type==="take" && e.actor===0).length).toBe(2);
  expect(m.state.discardPile).toContain(162);
  expect(m.state.veilExchange).toBe(undefined);
});

for(const [pairs,seed,rev] of [[false,1,20],[true,4,18]] as const){
  test("[sk-16133] "+(pairs?"S12":"identity")+" · discard first, cancel only before payment",()=>{
    const key="msgs-16130-classic",m=fifthAt(key,pairs,seed,rev);
    const a=decideFifth(m.state,key);
    const cancel=legalActions(m.state).at(-1)!;
    const skipped=submit(m,cancel);
    expect(skipped.state.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.origin?.skillId==="sk-16133")).toBe(false);
    const paid=submit(m,a),g=paid.state;
    const events=g.events.filter(e=>e.seq>m.state.sequence);
    const cost=events.find(e=>e.type==="discard");
    const skill=events.find(e=>e.type==="skill" && e.origin?.skillId==="sk-16133");
    expect(cost!.seq<skill!.seq).toBe(true);
    expect(g.prompt).toMatchObject({kind:"pick",title:"急袭 · 选择目标"});
    expect(perspective(g,1).actions).toEqual([]);
    expect(trySubmit(paid,a).accepted).toBe(false);
    const restored=load(encode(paid));
    expect(restored.state).toEqual(g);
    const next=decideFifth(g,key);
    expect(encode(submit(restored,next))).toBe(encode(submit(paid,next)));
  });
}
