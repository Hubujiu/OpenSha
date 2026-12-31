import {expect,test} from "nsh/test";
import {setup,take} from "./position.ts";
import {discard,hand} from "../engine/movement.ts";
import {emit} from "../engine/zones.ts";
import {finishClear,clearDelay,reachableDelays,delayConversion,reuseTargets} from "../engine/atomic/delays.ts";
function fixture(){
  const g=setup([[],[],[]]),versionKey="msgs-2731-classic";
  const c={versionKey,name:"韩浩史涣",hp:4,gender:"男",faction:"魏",skills:["sk-2746","sk-2747"].map(k=>versionKey+"/"+k)} as const;
  g.players[1].general=c;
  g.prompt=null;
  return g;
}
test("[sk-2746] real discard provenance, no range, duplicate delay rejected, replay and no free hand gain",()=>{
  const g=fixture(),card=take(g,"杀","♠");
  g.players[2].delays.push({card:take(g,"兵粮寸断"),source:0});
  discard(g,card,hand(1));
  emit(g,{type:"discard",actor:1,card});
  const e=g.events.at(-1)!,copy:typeof g=JSON.parse(JSON.stringify(g));
  expect(delayConversion(g,1,e.seq,2,g.sequence)).toBe(false);
  expect(delayConversion(g,1,e.seq,3,-1)).toBe(false);
  expect(delayConversion(g,1,e.seq,1,g.sequence)).toBe(false);
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  for(const h of [g,copy]){
    expect(delayConversion(h,1,e.seq,3,h.sequence)).toBe(true);
    expect(h.players[1].hand).toEqual([]);
    expect(h.resolving).toContain(card);
    expect(h.events.at(-1)).toMatchObject({type:"play",as:"兵粮寸断",target:3});
    expect(delayConversion(h,1,e.seq,4,h.sequence)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[sk-2746] reject red basic, black trick and a foreign hand's discard",()=>{
  const g=fixture();
  for(const [id,actor] of [[take(g,"杀","♥"),1],[take(g,"过河拆桥","♠"),1],[take(g,"杀","♠"),0]]){
    discard(g,id,hand(actor));
    emit(g,{type:"discard",actor:1,card:id});
    expect(reuseTargets(g,1,g.events.at(-1)!.seq)).toEqual([]);
  }
});
test("[sk-2747] only another seat in range at judgement, one free slash, draw only on miss",()=>{
  for(const hit of [true,false]){
    const g=fixture(),id=take(g,"乐不思蜀");
    g.players[0].delays.push({card:id,source:2});
    expect(reachableDelays(g,1)).toEqual([]);
    g.turn.phase="judge";
    expect(reachableDelays(g,1)).toEqual([id]);
    const seq=g.sequence;
    expect(clearDelay(g,1,id,seq)).toBe(true);
    expect(g.players[0].delays).toEqual([]);
    expect(g.stack.at(-1)).toMatchObject({kind:"launch",use:{actor:1,target:0,materials:[]}});
    if(hit)emit(g,{type:"damage",source:1,actor:0,amount:1,nature:"normal"});
    expect(finishClear(g,1,seq)).toBe(true);
    expect(g.stack.at(-1)?.kind).toBe(hit?"launch":"draw");
    expect(finishClear(g,1,seq)).toBe(false);
  }
});
