import {expect,test} from "nsh/test";
import {setup,take} from "./position.ts";
import {resolveEffect} from "../engine/effects.ts";
import {xin,mirror,insight,compareXin,colourXin,limitXin,forbiddenXin,idea,mirrorTargets} from "../engine/abilities/msgs-2752.ts";
function fixture(){
  const g=setup([[],[]]);
  const hero={name:"辛宪英",versionKey:xin,hp:3,gender:"女",faction:"魏",skills:[mirror,insight]} as const;
  g.players[0].general=hero;
  g.players[0].hp=g.players[0].maxHp=3;
  g.players[1].hp=1;
  return g;
}
test("[sk-2761] same rank and colour stack, only two activations, expose exactly the excess and resume",()=>{
  const g=fixture(),p=g.players[0],t=g.players[1];
  const cards=g.drawPile.filter(i=>g.scenario.cards[i].rank===7 && ["♠","♣"].includes(g.scenario.cards[i].suit)).slice(0,3);
  expect(cards).toHaveLength(3);
  g.drawPile=g.drawPile.filter(i=>!cards.includes(i));
  p.hand=[cards[0]];t.hand=cards.slice(1);
  const before=g.sequence;
  expect(compareXin(g,0,before,cards[0],1)).toBe(true);
  expect(g.events.filter(e=>e.seq>before && e.type==="reveal")).toHaveLength(2);
  const copy:typeof g=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    expect(colourXin(h,0,1,before,"draw")).toBe(false);
    expect(colourXin(h,0,1,h.sequence,t.hand[0])).toBe(false);
    expect(colourXin(h,0,1,h.sequence,"draw")).toBe(true);
    expect(compareXin(h,0,h.sequence,cards[0],1)).toBe(true);
    expect(colourXin(h,0,1,h.sequence,null)).toBe(true);
    expect(compareXin(h,0,h.sequence,cards[0],1)).toBe(false);
    const e=h.stack.pop()!;
    if(e.kind!=="take")throw Error(e.kind);
    resolveEffect(h,e);
    expect(h.players[1].hand).toHaveLength(1);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[sk-2761] insufficient hand, hidden actor and stale payment reject; miss lowers persistent allowance",()=>{
  const g=fixture(),p=g.players[0],t=g.players[1],id=take(g,"杀","♠",7);
  p.hand=[id];t.hand=[take(g,"桃","♥",3)];
  expect(mirrorTargets(g,p)).toEqual([]);
  t.hand.push(take(g,"桃","♥",4));
  p.concealed=true;
  expect(compareXin(g,0,g.sequence,id,1)).toBe(false);
  p.concealed=false;
  expect(compareXin(g,0,-1,id,1)).toBe(false);
  expect(compareXin(g,0,g.sequence,id,1)).toBe(true);
  g.turn.flags=[];
  expect(limitXin(p)).toBe(-1);
});
test("[sk-2765] private choice, decline and skip, opposing target restrictions expire but limit persists",()=>{
  for(const choice of ["pass","limit","heal"] as const){
    const g=fixture(),p=g.players[0],seq=g.sequence;
    g.turn.phase="draw";
    p.hp=2;
    g.turn.skipped.push("draw");
    expect(idea(g,0,seq,choice)).toBe(false);
    g.turn.skipped.pop();
    expect(idea(g,0,seq,choice)).toBe(true);
    expect(idea(g,0,g.sequence,choice)).toBe(false);
    expect(forbiddenXin(g,0,0)).toBe(choice==="heal");
    expect(forbiddenXin(g,0,1)).toBe(choice==="limit");
    expect(forbiddenXin(g,1,0)).toBe(false);
    if(choice==="pass")expect(g.sequence).toBe(seq);
    if(choice==="heal"){
      const e=g.stack.pop()!;
      if(e.kind!=="heal")throw Error(e.kind);
      resolveEffect(g,e);
      expect(p.hp).toBe(3);
    }
    g.turn.flags=[];
    expect(forbiddenXin(g,0,1)).toBe(false);
    expect(limitXin(p)).toBe(choice==="limit"?1:0);
  }
});
