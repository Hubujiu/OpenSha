import { expect,test } from "nsh/test";
import { bindMao,bingqingChoices,cues,finishBingqing,maojie,recordBingqing,type MaoState } from "../engine/abilities/msgs-2828.ts";
import { bench } from "./lab.ts";
import { take,choose } from "./position.ts";
import { checkState } from "../engine/invariants.ts";

function start(){
  const g=bench(["孙权","黄盖","刘备"],[["杀"],["桃","闪"]]);
  const s=bindMao(maojie.versionKey,0),at=g.revision;
  const uses=[take(g,"杀","♠"),take(g,"杀","♣"),take(g,"桃","♥"),take(g,"闪","♦")];
  g.players[0].hand.push(...uses);
  const use=(i:number)=>({actor:0,target:1,card:uses[i]});
  return {g,s,at,use};
}
test("[msgs-2828-classic] current loadout, timing, no bonus for repeated or suitless use, cancellation",()=>{
  expect(Object.keys(maojie.skills)).toEqual(["sk-2829"]);
  expect(()=>bindMao("msgs-2828-test",0)).toThrow();
  const {g,s,use,at}=start(),seq=g.sequence;
  g.turn.phase="prepare";
  expect(recordBingqing(g,s,1,use(0))).toBe(false);
  g.turn.phase="play";
  expect(recordBingqing(g,s,1,{...use(0),actor:1})).toBe(false);
  expect(recordBingqing(g,s,1,use(0))).toBe(true);
  expect(bingqingChoices(g,s,1,0)).toEqual([]);
  finishBingqing(g,s,at,1,null);
  expect(recordBingqing(g,s,2,use(0))).toBe(false);
  expect(recordBingqing(g,s,3,{...use(1),materials:[use(1).card,use(2).card]})).toBe(false);
  expect(recordBingqing(g,s,4,use(1))).toBe(true);
  expect(bingqingChoices(g,s,4,0)).toHaveLength(3);
  finishBingqing(g,s,at,4,null);
  expect(finishBingqing(g,s,at,4,{target:1})).toBe(undefined);
  expect(g.sequence).toBe(seq);
  recordBingqing(g,s,5,use(0),g.turn.number+1);
  expect(s.suits).toEqual(["♠"]);
});

test("[sk-2829] own or ally draw, opaque opponent discard, real damage to another only, restored continuation",()=>{
  function run(restore:boolean){
    const {g,s,use,at}=start();
    recordBingqing(g,s,1,use(0));
    finishBingqing(g,s,at,1,null);
    recordBingqing(g,s,2,use(1));
    expect(finishBingqing(g,s,at-1,2,{target:2})).toBe(undefined);
    expect(finishBingqing(g,s,at,2,{target:2})?.address).toEqual(cues.draw);
    expect(g.players[2].hand).toHaveLength(2);
    recordBingqing(g,s,3,use(2));
    const state:MaoState=restore?JSON.parse(JSON.stringify(s)):s;
    expect(bingqingChoices(g,state,3,1)).toEqual([]);
    expect(bingqingChoices(g,state,3,0).filter(x=>x.target===1)).toEqual([{target:1,card:null}]);
    expect(finishBingqing(g,state,at,3,{target:1,card:g.players[1].hand[0]})).toBe(undefined);
    expect(finishBingqing(g,state,at,3,{target:1,card:null})?.address).toEqual(cues.discard);
    expect(g.players[1].hand).toHaveLength(1);
    recordBingqing(g,state,4,use(3));
    expect(finishBingqing(g,state,at,4,{target:0})).toBe(undefined);
    expect(finishBingqing(g,state,at,4,{target:1})?.address).toEqual(cues.damage);
    const hit=choose({...g,prompt:{kind:"pick",actor:0,title:"fixture",options:[{label:"run",steps:[]}]}});
    expect(hit.players[1].hp).toBe(3);
    return {state,events:hit.events,players:hit.players};
  }
  expect(run(true)).toEqual(run(false));
});

test("[sk-2829] nested settlement checks current suit count; specific own hand and public gear are legal",()=>{
  const {g,s,at,use}=start();
  for(let i=0;i<3;i++)recordBingqing(g,s,i,use(i));
  const card=g.players[0].hand[0],gear=take(g,"八卦阵");
  g.players[1].equipment.armor=gear;
  expect(bingqingChoices(g,s,1,0)).toEqual([]);
  expect(finishBingqing(g,s,at,2,{target:0,card})?.address).toEqual(cues.discard);
  expect(finishBingqing(g,s,at,1,{target:1,card:gear})?.address).toEqual(cues.discard);
  expect(g.discardPile).toEqual([card,gear]);
  checkState(g);
});
