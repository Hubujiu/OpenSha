import { expect,test } from "nsh/test";
import { bindGuo,biqueChoice,giftBique,guoAddresses,mouGuoyouzhi,recordGuoDiscard,
  refillBique,returnZhongchun,useZhongchun,viewBique,zhongchunChoices,zhongchunUses,
  type GuoState } from "../engine/abilities/msgs-17464.ts";
import { checkState } from "../engine/invariants.ts";
import { discard,receive,trash } from "../engine/movement.ts";
import { detach,remove } from "../engine/zones.ts";
import { bench } from "./lab.ts";
import { choose,respond } from "./position.ts";

const bind=(seat=0)=>bindGuo(mouGuoyouzhi.versionKey,seat);
const resume=(s:GuoState):GuoState=>JSON.parse(JSON.stringify(s));
const table=()=>bench(["孙权","黄盖","刘备"],[["杀","雷杀","闪","桃"],["火杀"]]);

test("[msgs-17464-classic] 裨阙 declines before reveal, spends at reveal and keeps inspection private",()=>{
  expect(()=>bindGuo("msgs-17464-other",0)).toThrow();
  const g=table(),s=bind(),at=g.revision;
  expect(viewBique(g,s,at,null)).toBe(undefined);
  expect(viewBique(g,s,at,0)).toBe(undefined);
  expect(viewBique(g,s,at-1,1)).toBe(undefined);
  expect(biqueChoice(g,s,0)).toBe(undefined);
  const seq=g.sequence;
  expect(viewBique(g,s,at,1)).toEqual({seq:seq+1,visibility:"public",committed:true,
    address:{kind:"skill",sourceId:"printed",versionKey:"msgs-17464-classic",skillId:"sk-17496",branchId:"view"}});
  expect(g.events.at(-1)).toEqual({seq:seq+1,turn:g.turn.number,type:"skill",actor:0,name:"裨阙"});
  expect(biqueChoice(g,s,1)).toBe(undefined);
  expect(biqueChoice(g,s,2)).toBe(undefined);
  const q=biqueChoice(g,s,0);
  if(q?.kind!=="gift")throw Error("No private view");
  expect(q.hand).toEqual(g.players[1].hand);
  q.hand.pop();
  expect(g.players[1].hand).toHaveLength(1);
  expect(q.eligible).toEqual(g.players[0].hand.slice(2));
  expect(giftBique(g,s,at,1,[])).toBe(false);
  expect(giftBique(g,s,at,0,[g.players[0].hand[0]])).toBe(false);
  expect(giftBique(g,s,at,0,[])).toBe(true);
  expect(refillBique(g,s,at,0,true)).toBe(false);
  expect(viewBique(g,s,at,2)).toBe(undefined);
  expect(viewBique(g,s,at,2,g.turn.number+1)?.address).toEqual(guoAddresses.view);
  checkState(g);
});

test("[sk-17496] simultaneous gift counts distinct names, tops up from current hand, replay after each decision",()=>{
  function run(restore:boolean,accept:boolean){
    const g=table(),at=g.revision;
    let s=bind();
    const [a,b,c]=g.players[0].hand;
    viewBique(g,s,at,2);
    if(restore)s=resume(s);
    const before=JSON.stringify([g,s]);
    expect(giftBique(g,s,at,0,[a,a])).toBe(false);
    expect(giftBique(g,s,at,0,[a,g.players[1].hand[0]])).toBe(false);
    expect(JSON.stringify([g,s])).toBe(before);
    expect(giftBique(g,s,at,0,[a,b,c])).toBe(true);
    if(restore)s=resume(s);
    expect(g.players[2].hand).toEqual([a,b,c]);
    expect(biqueChoice(g,s,0)).toEqual({kind:"refill",count:1});
    expect(biqueChoice(g,s,1)).toBe(undefined);
    expect(refillBique(g,s,at,2,true)).toBe(false);
    expect(refillBique(g,s,at,0,accept)).toBe(true);
    expect(refillBique(g,s,at,0,true)).toBe(false);
    expect(g.players[0].hand).toHaveLength(accept?2:1);
    checkState(g);
    return {s,players:g.players,events:g.events,order:g.drawPile};
  }
  expect(run(true,true)).toEqual(run(false,true));
  run(true,false);
});

function discarded(){
  const g=bench(["孙权","黄盖","刘备"],[["杀","闪","桃","决斗"],["闪"]]);
  const s=bind(2),p=g.players[0],cards=p.hand.slice();
  for(const id of cards)discard(g,id,detach(g,p,id,true,"discard"));
  // Simulate separate causes. Only the first two are active-seat discards.
  recordGuoDiscard(g,s,0,cards[0]);
  recordGuoDiscard(g,s,0,cards[1]);
  return {g,s,cards,at:g.revision};
}

test("[sk-17498] active discard facts only; stale turn, wrong cause, departed card and skipped end excluded",()=>{
  const {g,s,cards:[a,b,c,d],at}=discarded();
  expect(recordGuoDiscard(g,s,0,a)).toBe(false);
  expect(recordGuoDiscard(g,s,1,c)).toBe(false);
  expect(recordGuoDiscard(g,s,0,g.players[1].hand[0])).toBe(false);
  expect(zhongchunChoices(g,s,2)).toEqual([]);
  g.turn.phase="end";g.prompt=null;
  expect(zhongchunChoices(g,s,0)).toEqual([]);
  expect(zhongchunChoices(g,s,2)).toEqual([a,b]);
  expect(returnZhongchun(g,s,at,d)).toBe(undefined);
  remove(g.discardPile,a);
  receive(g,g.players[1],a,trash);
  expect(zhongchunChoices(g,s,2)).toEqual([b]);
  g.turn.skipped.push("end");
  expect(zhongchunChoices(g,s,2)).toEqual([]);
  g.turn.skipped.pop();
  g.turn.number++;
  expect(zhongchunChoices(g,s,2)).toEqual([]);
});

test("[sk-17498] refusal consumes the offer; unusable card remains with recipient",()=>{
  const {g,s,cards:[,b],at}=discarded();
  g.turn.phase="end";g.prompt=null;
  const seq=g.sequence;
  expect(returnZhongchun(g,s,at,null)).toBe(undefined);
  expect(g.sequence).toBe(seq);
  expect(returnZhongchun(g,s,at,b)).toBe(undefined);
  expect(returnZhongchun(g,s,at,b,g.turn.number+1)?.address).toEqual(guoAddresses.returnCard);
  expect(zhongchunUses(g,s,0)).toEqual([]);
  expect(useZhongchun(g,s,at,2,null)).toBe(false);
  expect(useZhongchun(g,s,at,0,null)).toBe(true);
  expect(g.players[0].hand).toEqual([b]);
  expect(g.discardPile.includes(b)).toBe(false);
});

test("[sk-17498] recipient alone may use returned physical card, native evasion and restored outcome",()=>{
  function run(restore:boolean){
    const {g,s,cards:[a,b],at}=discarded();
    g.turn.phase="end";g.turn.attacks=1;g.prompt=null;
    const ev=returnZhongchun(g,s,at,a);
    expect(ev?.address).toEqual({kind:"skill",versionKey:"msgs-17464-classic",skillId:"sk-17498",
      sourceId:"printed",branchId:"return"});
    const state=restore?resume(s):s;
    expect(zhongchunUses(g,state,2)).toEqual([]);
    const use=zhongchunUses(g,state,0).find(x=>x.type==="play"&&x.target===1);
    if(use?.type!=="play")throw Error("No Slash");
    expect(useZhongchun(g,state,at,0,{...use,card:b})).toBe(false);
    expect(useZhongchun(g,state,at,0,{...use,target:0})).toBe(false);
    expect(useZhongchun(g,state,at,0,{...use,at:at-1})).toBe(false);
    expect(useZhongchun(g,state,at,0,use)).toBe(true);
    expect(useZhongchun(g,state,at,0,use)).toBe(false);
    expect(g.turn.attacks).toBe(1);
    expect(g.resolving).toContain(a);
    const next=choose({...g,prompt:{kind:"pick",actor:0,title:"fixture",options:[{label:"run",steps:[]}]}});
    expect(next.prompt).toMatchObject({kind:"evade",actor:1,card:a});
    const after=respond(next,"闪");
    expect(after.players[1].hp).toBe(4);
    expect(after.discardPile).toContain(a);
    checkState(after);
    return {state,events:after.events,players:after.players};
  }
  expect(run(true)).toEqual(run(false));
});
