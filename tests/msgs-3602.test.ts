import {expect,test} from "nsh/test";
import {jun,junbing,medicines,qu,quji,sima,simaSkills} from "../engine/abilities/msgs-3602.ts";
import {resolveEffect} from "../engine/effects.ts";
import {perspective} from "../engine/view.ts";
import {setup,take} from "./position.ts";
import type {Game} from "../engine/model.ts";

function position(seat=0){
  const g=setup([[],[],[],[],[]]);
  const hero={name:"司马朗",versionKey:sima,faction:"魏",gender:"男",hp:3,skills:simaSkills.map(s=>s.key)} as const;
  const p=g.players[seat];
  p.general=hero;
  p.hp=1;p.maxHp=3;
  p.hand=[take(g,"桃"),take(g,"闪"),take(g,"杀","♠")];
  g.players[2].hp=3;
  g.prompt=null;g.stack=[];
  return g;
}
function next(g:Game){
  while(g.stack.at(-1)?.kind==="bus"){
    const bus=g.stack.pop()!;
    if(bus.kind==="bus")resolveEffect(g,bus);
  }
  const e=g.stack.pop()!;
  if(e.kind==="gift" || e.kind==="payment" || e.kind==="heal" || e.kind==="loseHp")resolveEffect(g,e);
  else throw Error(e.kind);
}
test("[sk-3610] 去疾 invalid target, wrong seat, stale, forged or cancelled selection is atomic",()=>{
  const g=position(),[a,b]=g.players[0].hand,before=JSON.stringify(g);
  const request={key:qu.key,actor:0,seq:g.sequence,cards:[a,b],targets:[2]};
  expect(quji(g,null)).toBe(false);
  for(const patch of [{key:"去疾"},{actor:1},{seq:g.sequence+1},{cards:[a]},{cards:[a,a]},
    {cards:[a,999]},{targets:[]},{targets:[2,2]},{targets:[1]},{targets:[0,1,2]}])
    expect(quji(g,{...request,...patch})).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.players[0].concealed=true;
  expect(medicines(g,g.players[0])).toEqual([]);
  g.players[0].concealed=false;g.turn.phase="end";
  expect(medicines(g,g.players[0])).toEqual([]);
});
test("[sk-3610] 去疾 red cost, fewer patients than X, once per phase",()=>{
  const g=position(),p=g.players[0];
  expect(quji(g,{key:qu.key,actor:0,seq:g.sequence,cards:p.hand.slice(0,2),targets:[2]})).toBe(true);
  next(g);
  expect([p.hp,g.players[2].hp,p.hand.length]).toEqual([1,4,1]);
  expect(g.stack).toEqual([]);
  expect(g.turn.flags).toContain(qu.key);
  expect(medicines(g,p)).toEqual([]);
});
test("[sk-3610] 去疾 black penalty follows both heals in seat order",()=>{
  const g=position(),p=g.players[0];
  expect(quji(g,{key:qu.key,actor:0,seq:g.sequence,cards:p.hand.slice(1),targets:[2,0]})).toBe(true);
  next(g);expect(p.hp).toBe(2);
  next(g);expect(g.players[2].hp).toBe(4);
  next(g);expect(p.hp).toBe(1);
  expect(g.discardPile.length).toBe(2);
});
test("[sk-3609] 郡兵 only ending seat decides with zero or one card",()=>{
  const g=position(1),t=g.players[0];
  expect(junbing(g,0,jun.key,g.sequence,true)).toBe(false);
  g.turn.phase="end";
  const before=JSON.stringify(g);
  expect(junbing(g,1,jun.key,g.sequence,true)).toBe(false);
  expect(junbing(g,0,jun.key,g.sequence,false)).toBe(false);
  expect(junbing(g,0,jun.key,g.sequence+1,true)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  t.hand.push(take(g,"杀"),take(g,"闪"));
  expect(junbing(g,0,jun.key,g.sequence,true)).toBe(false);
});
test("[sk-3609] 郡兵 mandatory private return restores on a real payment",()=>{
  const g=position(1);
  g.turn.phase="end";g.players[0].hand.push(take(g,"闪"));
  expect(junbing(g,0,jun.key,g.sequence,true)).toBe(true);
  next(g);next(g);
  expect(g.players[0].hand.length).toBe(0);
  expect(perspective(g,0).prompt).toMatchObject({kind:"pick",options:[]});
  const back:Game=JSON.parse(JSON.stringify(g));
  for(const state of [g,back]){
    for(let i=0;i<2;i++){
      const q=state.prompt;
      if(q?.kind!=="pick" || q.actor!==1)throw Error("Missing return");
      state.prompt=null;
      state.stack.push(...q.options[0].steps);
      next(state);
    }
    next(state);
    expect(state.players.slice(0,2).map(p=>p.hand.length)).toEqual([2,3]);
  }
  expect(JSON.stringify(back)).toBe(JSON.stringify(g));
});
test("[sk-3609] 郡兵 self draws once without a self transfer",()=>{
  const g=position();
  g.drawPile.push(...g.players[0].hand.splice(0));g.turn.phase="end";
  expect(junbing(g,0,jun.key,g.sequence,true)).toBe(true);
  expect(junbing(g,0,jun.key,g.sequence,true)).toBe(false);
  expect(g.players[0].hand.length).toBe(1);
  expect(g.stack).toEqual([]);
});
