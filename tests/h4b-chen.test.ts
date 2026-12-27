import {expect,test} from "nsh/test";
import {setup,take} from "./position.ts";
import {resolveEffect} from "../engine/effects.ts";
import {emit} from "../engine/zones.ts";
import {ding,dingCards,dingKey,faKey,faen,rememberChen,resultB} from "../engine/abilities/msgs-3338.ts";
function fixture(){
  const g=setup([["杀","闪","决斗","乐不思蜀"]]);
  const c={versionKey:"msgs-3338-classic",name:"陈群",hp:3,gender:"男",faction:"魏",skills:[dingKey,faKey]} as const;
  g.players[0].general=c;
  g.players[1].hp=2;
  g.prompt=null;
  return g;
}
test("[sk-3339] used categories include delays, stale or full target rejects before discard",()=>{
  const g=fixture(),[a,b,c]=g.players[0].hand;
  emit(g,{type:"play",actor:0,card:c,target:1});
  rememberChen(g,g.events.at(-1)!);
  expect(dingCards(g,g.players[0])).toEqual([a,b]);
  expect(ding(g,0,g.sequence-1,a,1)).toBe(false);
  expect(ding(g,0,g.sequence,a,2)).toBe(false);
  expect(ding(g,0,g.sequence,c,1)).toBe(false);
  expect(g.discardPile).toEqual([]);
  g.players[0].concealed=true;
  expect(dingCards(g,g.players[0])).toEqual([]);
});
test("[sk-3339] final black pays wounds once, red flips, private hand and JSON continuation",()=>{
  for(const suit of ["♠","♥"] as const){
    const g=fixture(),[a,b,c]=g.players[0].hand;
    const top=take(g,"杀",suit);
    g.drawPile.push(top);
    expect(ding(g,0,g.sequence,a,1)).toBe(true);
    expect(dingCards(g,g.players[0]).includes(b)).toBe(false);
    expect(g.events.some(e=>e.type==="reveal")).toBe(false);
    while(g.stack.at(-1)?.kind!=="judgeResult"){
      const e=g.stack.pop()!;
      if(e.kind==="bus" || e.kind==="judgeStart" || e.kind==="replaceJudge")resolveEffect(g,e);
      else throw Error(e.kind);
    }
    const copy:typeof g=JSON.parse(JSON.stringify(g));
    for(const h of [g,copy]){
      expect(resultB(h,1,top)).toBe(true);
      expect(resultB(h,1,top)).toBe(false);
      if(suit==="♠"){
        const e=h.stack.pop()!;
        if(e.kind!=="draw")throw Error(e.kind);
        resolveEffect(h,e);
        expect(h.players[1].hand).toHaveLength(2);
        expect(ding(h,0,h.sequence,c,1)).toBe(false);
      }else expect(h.players[0].faceDown).toBe(true);
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  }
});
test("[sk-3340] flip in either direction and linking only, decline consumes a single window",()=>{
  const g=fixture();
  for(const type of ["link","flip"] as const)for(const active of [false,true]){
    emit(g,{type,actor:1,active});
    const e=g.events.at(-1)!;
    expect(faen(g,0,e,true)).toBe(type==="flip" || active);
    expect(faen(g,0,e,true)).toBe(false);
  }
  emit(g,{type:"link",actor:2,active:true});
  const e=g.events.at(-1)!;
  expect(faen(g,0,e,false)).toBe(true);
  expect(g.sequence).toBe(e.seq);
  expect(faen(g,0,e,true)).toBe(false);
});
