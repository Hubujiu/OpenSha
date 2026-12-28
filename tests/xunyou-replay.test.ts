import {test,expect} from "nsh/test";
import {encode,perspective,submit,trySubmit} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {rankedFourthPilot} from "../standard/contest.ts";
import {decideFourth,fourthAt} from "./h3-fourth.ts";
import {xunYou,qi,zhi,tricks,branches} from "../engine/abilities/msgs-2161.ts";

test("[2161] reject unsupported versions and aliases",()=>{
  for(const id of ["荀攸","msgs-2161-guozhan"])expect(()=>pilotIdentity(5,id)).toThrow();
  expect(()=>rankedFourthPilot(xunYou)).toThrow();
  const m=fourthAt(xunYou,false,1,5);
  for(const name of ["奇策","智愚",zhi]){
    const r=trySubmit(m,{actor:0,type:"activate",name,at:5});
    expect(r.accepted).toBe(false);
    expect(encode(r.match)).toBe(encode(m));
  }
});

function choice(seed:number,v:number,rev:number){
  const m=fourthAt(xunYou,false,seed,rev,v),s=m.state,q=s.prompt,a=decideFourth(s,xunYou,v);
  if(q?.kind!=="pick"||a.type!=="choose")throw Error("missing private choice");
  const viewer=(a.actor+1)%5,other=perspective(s,viewer);
  expect(other.prompt).toEqual({kind:"pick",actor:a.actor,title:"选择中",options:[]});
  expect(other.actions).toEqual([]);
  expect("hand" in other.players[a.actor]).toBe(false);
  for(const key of ["stack","drawPile","resolving","transfers"])expect(key in other).toBe(false);
  const saved=encode(m);
  for(const bad of [{...a,actor:viewer},{...a,index:-1},{...a,index:q.options.length},
    {...a,at:rev-1},{actor:a.actor,at:rev,type:"activate" as const,name:qi}]){
    const r=trySubmit(m,bad);
    expect(r.accepted).toBe(false);
    expect(encode(r.match)).toBe(saved);
  }
  const n=submit(m,a),t=n.state;
  expect(submit(load(saved),a).state).toEqual(t);
  expect(trySubmit(n,a).accepted).toBe(false);
  expect(encode(m)).toBe(saved);
  const events=perspective(t,viewer).events.filter(e=>e.seq>s.sequence);
  const addresses=publicVoiceEvents(xunYou,events).filter(e=>e.address).map(e=>e.address);
  return {s,t,events,addresses};
}

for(const [v,rev] of [[12,6],[12,9],[11,27],[0,6]])test("[2161] no effect "+v+"/"+rev,()=>{
  const {s,t,events,addresses}=choice(1,v,rev);
  expect(events).toEqual([]);
  expect(addresses).toEqual([]);
  expect(t.players).toEqual(s.players);
  expect(t.turn.flags).toEqual(s.turn.flags);
  expect(t.prompt?.kind).toBe(v===0?"pick":"play");
});

for(const v of [...tricks.keys(),13])test("[2161] payment and origin "+v,()=>{
  const i=v===13?5:v;
  const {s,t,events,addresses}=choice(1,v,v===3||v===9?41:7);
  const hand=s.players[0].hand;
  expect(t.transfers.slice(0,hand.length)).toEqual(hand.map(id=>({id,src:3,dst:2,bottom:false})));
  expect(t.turn.flags.includes(qi)).toBe(true);
  expect(addresses).toEqual([{kind:"skill",versionKey:xunYou,skillId:"sk-2162",sourceId:"printed",branchId:branches[i]}]);
  expect(events[1]).toMatchObject({type:"play",card:hand[0],as:tricks[i]});
  if(i===3)expect(events[1]).toMatchObject({target:3,extra:[0]});
  if(v===13)expect(events[1]).toMatchObject({target:0,extra:[1]});
});

for(const [rev,branchId,hand] of [[27,"discard",[78]],[65,"mixed",[157,101]],[92,"unavailable",[94]]] as const)
test("[2161] draw then disclosure "+branchId,()=>{
  const {t,events,addresses}=choice(1,0,rev);
  expect(t.players[0].hand).toEqual(hand);
  expect(events.map(e=>e.type)).toEqual(["draw",...hand.map(()=>"reveal"),"skill"]);
  expect(events.flatMap(e=>e.type==="reveal"?[e.card]:[])).toEqual(hand);
  expect(addresses).toEqual([{kind:"skill",versionKey:xunYou,skillId:"sk-2163",sourceId:"printed",branchId}]);
  expect(t.prompt?.kind).toBe(rev===27?"pick":"play");
});

test("[2161] damage source pays from hand",()=>{
  const {s,t,events}=choice(1,0,28);
  expect(s.players[3].hand).toEqual([55,100,158,19]);
  expect(t.players[3].hand).toEqual([100,158,19]);
  expect(events[0]).toMatchObject({type:"discard",actor:3,card:55});
});

for(const [rev,cards] of [[41,[130,138,53,76]],[98,[79,28,124,136]]] as const)
test("[2161] Jianxiong obtains the entire invasion "+rev,()=>{
  const {s,t}=choice(11,8,rev);
  expect(s.players[2].hand).toEqual([]);
  expect(t.players[2].hand).toEqual(cards);
});
