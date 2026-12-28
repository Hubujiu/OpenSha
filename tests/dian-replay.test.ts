import {test,expect} from "nsh/test";
import {encode,perspective,submit,trySubmit} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {rankedFourthPilot} from "../standard/contest.ts";
import {decideFourth,fourthAt} from "./h3-fourth.ts";
import {dian,xun,wang} from "../engine/abilities/msgs-2217.ts";

test("[2217] version, identity mode and window cannot be forged",()=>{
  expect(()=>pilotIdentity(5,"李典")).toThrow();
  expect(()=>pilotIdentity(5,"msgs-2217-guozhan")).toThrow();
  expect(()=>pilotIdentity(8,dian)).toThrow();
  expect(()=>rankedFourthPilot(dian)).toThrow();
  const m=fourthAt(dian,false,1,10),saved=encode(m);
  expect(m.state.prompt?.kind).toBe("play");
  for(const name of [xun,wang,"恂恂","忘隙"]){
    const r=trySubmit(m,{actor:0,at:10,type:"activate",name});
    expect(r.accepted).toBe(false);
    expect(encode(r.match)).toBe(saved);
  }
});

for(const [seed,v,rev,branch] of [
  [1,0,5,"order"],[1,1,5,"cancel"],[1,0,6,"sort"],[1,0,7,"sort"],[1,0,8,"sort"],[1,0,9,"sort"],
  [1,3,9,"sort"],[1,0,15,"dealt"],[1,2,15,"cancel"],[1,2,44,"cancel"],
  [2,0,13,"dealt"],[2,0,14,"dealt"],[2,4,13,"cancel"],[2,4,14,"dealt"],
  [11,0,135,"dealt"],[1,0,156,"received"]
] as const)test("[2217] "+[seed,v,rev,branch].join("/"),()=>{
  const m=fourthAt(dian,false,seed,rev,v),s=m.state,q=s.prompt,a=decideFourth(s,dian,v);
  if(q?.kind!=="pick"||a.type!=="choose")throw Error("missing private choice");
  const viewer=(a.actor+1)%5,other=perspective(s,viewer);
  expect(other.prompt).toEqual({kind:"pick",actor:a.actor,title:"选择中",options:[]});
  expect(other.actions).toEqual([]);
  expect("hand" in other.players[a.actor]).toBe(false);
  for(const key of ["stack","drawPile","resolving","transfers"])expect(key in other).toBe(false);
  const saved=encode(m);
  for(const bad of [{...a,actor:viewer},{...a,index:-1},{...a,index:q.options.length},
    {...a,at:rev-1},{actor:a.actor,at:rev,type:"activate" as const,name:wang}]){
    const r=trySubmit(m,bad);
    expect(r.accepted).toBe(false);
    expect(encode(r.match)).toBe(saved);
  }
  const n=submit(m,a),t=n.state;
  expect(submit(load(saved),a).state).toEqual(t);
  expect(trySubmit(n,a).accepted).toBe(false);
  expect(encode(m)).toBe(saved);
  const events=perspective(t,viewer).events.filter(e=>e.seq>s.sequence);
  const feed=publicVoiceEvents(dian,events).filter(e=>e.address);
  if(branch==="sort"||branch==="cancel")expect(feed).toEqual([]);
  else{
    expect(feed.length).toBe(1);
    expect(feed[0].address).toMatchObject({versionKey:dian,sourceId:"printed",branchId:branch,
      skillId:branch==="order"?"sk-2220":"sk-2221"});
  }
  const queue=heroVoiceQueue([]);
  queue.reset(dian,t.sequence);queue.observe(publicVoiceEvents(dian,t.events));
  expect(queue.take()).toBeUndefined();
  if(branch==="order"||branch==="sort"&&rev<9){
    expect(t.resolving).toEqual([123,46,2,132]);
    expect(events.some(e=>"card" in e)).toBe(false);
    expect(t.prompt).toMatchObject({kind:"pick",actor:0,title:"恂恂 · 依次放置"});
    expect(perspective(t,0).actions.length).toBe([8,6,2,1][rev-5]);
  }
  if(rev===5&&v===1 || rev===9){
    expect(t.players[0].hand.slice(-2)).toEqual(v===3?[46,123]:[123,46]);
    if(rev===9)expect(t.drawPile.slice(0,2)).toEqual(v===3?[2,132]:[132,2]);
    expect(t.resolving).toEqual([]);
  }
  if(q.title==="忘隙"){
    if(branch==="cancel")expect(t.players.map(p=>p.hand)).toEqual(s.players.map(p=>p.hand));
    else{
      const order=rev===156?[4,0]:rev===135?[2,4]:seed===2?[2,1]:[0,1];
      expect(t.transfers.slice(0,2).map(m=>m.dst)).toEqual(order.map(i=>3+4*i));
      expect(t.transfers.slice(0,2).map(m=>m.id)).toEqual(s.drawPile.slice(-2).reverse());
    }
    if(rev===13)expect(t.prompt).toMatchObject({kind:"pick",title:"忘隙",actor:2});
  }
});
