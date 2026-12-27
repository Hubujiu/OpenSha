import { expect,test } from "nsh/test";
import { bindJiang,cues,daizui,daoshuChoice,disguise,guessDaoshu,jianggan,openDaoshu,returnShi,
  type JiangState } from "../engine/abilities/msgs-4363.ts";
import { bench,fixture } from "./lab.ts";
import { choose,pass,take } from "./position.ts";
import { checkState } from "../engine/invariants.ts";
import { attached,deck,hand,move,processCard,table,trash } from "../engine/movement.ts";
import { settle } from "../engine/zones.ts";

function start(){
  const g=bench(["孙权","黄盖","刘备"],[["闪","杀","桃"],["杀","闪"],["桃"]]);
  return {g,s:bindJiang(jianggan.versionKey,0),at:g.revision};
}
test("[sk-4364] current two-card threshold, owner and bystander cannot see the offered names",()=>{
  const {g,s,at}=start(),seq=g.sequence;
  expect(()=>bindJiang("msgs-16782-classic",0)).toThrow();
  expect(openDaoshu(g,s,at,null)).toBe(undefined);
  expect(openDaoshu(g,s,at,2)).toBe(undefined);
  expect(openDaoshu(g,s,at,0)).toBe(undefined);
  expect(openDaoshu(g,s,at-1,1)).toBe(undefined);
  expect(openDaoshu(g,s,at,1)).toEqual(cues.inspect);
  expect(daoshuChoice(g,s,0)).toBe(undefined);
  expect(daoshuChoice(g,s,2)).toBe(undefined);
  const q=daoshuChoice(g,s,1);
  expect(new Set(q?.names).size).toBe(3);
  expect(disguise(g,s,at,1,{card:g.players[1].hand[0],name:"杀"})).toBe(false);
  expect(disguise(g,s,at,0,null)).toBe(false);
  expect(disguise(g,s,at,1,null)).toBe(true);
  expect(openDaoshu(g,s,at,1)).toBe(undefined);
  expect(g.sequence).toBe(seq);
});
test("[sk-4364] restore private permutation; correct guess damages and wrong guess discards or costs HP",()=>{
  function run(correct:boolean,restore:boolean,low:boolean){
    const {g,s,at}=start();
    if(low)g.drawPile.push(...g.players[0].hand.splice(1));
    openDaoshu(g,s,at,1);
    const q=daoshuChoice(g,s,1);
    if(q?.kind!=="mask")throw Error("Missing names");
    const card=q.cards[0],name=q.names.find(n=>n!=="杀"&&n!=="闪")!;
    expect(disguise(g,s,at,1,{card,name})).toBe(true);
    const state:JiangState=restore?JSON.parse(JSON.stringify(s)):s;
    expect(daoshuChoice(g,state,2)).toBe(undefined);
    const ask=daoshuChoice(g,state,0);
    expect(Object.keys(ask!)).toEqual(["kind","names"]);
    const index=ask!.names.indexOf(name);
    expect(guessDaoshu(g,state,at,1,index)).toBe(undefined);
    expect(guessDaoshu(g,state,at,0,2)).toBe(undefined);
    const out=guessDaoshu(g,state,at,0,correct?index:1-index);
    expect(out).toEqual(correct?cues.correct:cues.wrong);
    expect(guessDaoshu(g,state,at,0,index)).toBe(undefined);
    const after=g.stack.at(-1)?.kind==="damage"||g.stack.at(-1)?.kind==="loseHp"
      ?choose({...g,prompt:{kind:"pick",actor:0,title:"fixture",options:[{label:"run",steps:[]}]}}):g;
    expect(after.players[1].hp).toBe(correct?3:4);
    expect(after.players[0].hp).toBe(!correct&&low?3:4);
    expect(after.players[0].hand).toHaveLength(!correct||low?1:3);
    expect(after.players[1].hand[0]).toBe(card);
    checkState(after);
    return {events:after.events,players:after.players,discard:after.discardPile,rng:after.rng};
  }
  for(const hit of [true,false])expect(run(hit,true,false)).toEqual(run(hit,false,false));
  run(false,true,true);
});
test("[sk-4365] optional lethal prevention consumes only on acceptance; non-card damage creates no attachment",()=>{
  const {g,s}=start();
  const e={kind:"damage",target:0,source:1,damage:5,nature:"normal",spread:false} as const;
  expect(daizui(g,s,1,e,3,null,true)).toBe(undefined);
  expect(daizui(g,s,2,e,4,null,false)).toBe(undefined);
  expect(daizui(g,s,2,e,4,null,true)).toBe(undefined);
  expect(s.spent).toBe(false);
  expect(daizui(g,s,3,e,4,null,true)).toEqual(cues.spare);
  expect(daizui(g,s,4,e,5,null,true)).toBe(undefined);
  expect(returnShi(g,s)).toBe(false);
});
test("[sk-4365] physical attachment survives ordinary settlement then returns to its source once",()=>{
  const {g,s}=start(),card=take(g,"杀");
  const e={kind:"damage",target:0,source:1,damage:4,nature:"normal",spread:false,card} as const;
  expect(daizui(g,s,1,e,4,card,true)).toBe(undefined);
  processCard(g,card,deck);
  expect(daizui(g,s,1,{...e,materials:[card]},4,card,true)).toBe(undefined);
  expect(daizui(g,s,1,e,4,card,true)).toEqual(cues.attach);
  settle(g,card);
  expect(g.players[1].fields).toEqual([card]);
  expect(g.discardPile.includes(card)).toBe(false);
  checkState(g);
  const copy:JiangState=JSON.parse(JSON.stringify(s));
  expect(returnShi(g,copy)).toBe(true);
  expect(returnShi(g,copy)).toBe(false);
  expect(g.players[1].hand).toContain(card);
  expect(g.players[1].fields).toEqual([]);
  checkState(g);
});

test("[sk-4365] reject stale return and leave other attachments with the source",()=>{
  const {g,s}=start(),card=take(g,"杀"),other=take(g,"闪"),source=g.players[1];
  move(g,other,deck,table);
  move(g,other,table,attached(1));
  source.fields=[other];
  processCard(g,card,deck);
  const e={kind:"damage",target:0,source:1,damage:4,nature:"normal",spread:false,card} as const;
  expect(daizui(g,s,1,e,4,card,true)).toEqual(cues.attach);
  const snapshot=JSON.stringify({g,s});
  expect(returnShi({...g,turn:{...g.turn,number:g.turn.number+1}},s)).toBe(false);
  expect(daizui(g,s,2,e,4,card,true)).toBe(undefined);
  expect(JSON.stringify({g,s})).toBe(snapshot);
  expect(returnShi(g,s)).toBe(true);
  expect(source.fields).toEqual([other]);
  expect(source.hand.filter(id=>id===card)).toHaveLength(1);
  expect(g.transfers.slice(-2).map(m=>[m.id,m.src,m.dst])).toEqual([
    [card,attached(1),table],[card,table,hand(1)]]);
  checkState(g);
});

test("[sk-4365] source dies before return: native cleanup discards Shi once across rescue replay",()=>{
  const {g,s}=start(),card=take(g,"杀");
  processCard(g,card,deck);
  const hit={kind:"damage",source:1,target:0,damage:4,nature:"normal",spread:false,card} as const;
  expect(daizui(g,s,1,hit,4,card,true)).toEqual(cues.attach);
  settle(g,card);
  const dying=fixture(g,{kind:"loseHp",target:1,amount:g.players[1].hp});
  expect(dying.prompt?.kind).toBe("rescue");
  expect(dying.players[1].fields).toEqual([card]);
  const checkpoint=JSON.stringify({dying,s});
  function replay(position:typeof dying,state:JiangState){
    let next=position;
    for(let i=0;i<3 && next.prompt?.kind==="rescue";i++)next=pass(next);
    expect(next.players[1].life).toBe("dead");
    expect(next.players[1].fields).toEqual([]);
    expect(next.transfers.filter(t=>t.id===card).map(t=>[t.src,t.dst])).toEqual([[attached(1),trash]]);
    const cleared=JSON.stringify(next);
    expect(returnShi(next,state)).toBe(false);
    expect(state.shi).toBe(undefined);
    expect(state.spent).toBe(true);
    expect(returnShi(next,state)).toBe(false);
    settle(next,card);
    expect(JSON.stringify(next)).toBe(cleared);
    expect(next.discardPile.filter(id=>id===card)).toHaveLength(1);
    expect(next.players.some(p=>p.hand.includes(card))).toBe(false);
    checkState(next);
    return {events:next.events,transfers:next.transfers,discard:next.discardPile,state};
  }
  const restored=JSON.parse(checkpoint);
  expect(replay(restored.dying,restored.s)).toEqual(replay(dying,s));
});
