import {expect,test} from "nsh/test";
import {bonus263,canPaiyi,canZili,paiyi,quanji,store263,zhongHui,zili} from "../engine/abilities/msgs-263.ts";
import {damage} from "../engine/damage.ts";
import {wounds} from "../engine/abilities/jobs.ts";
import {locations} from "../engine/ledger.ts";
import {attached,trash} from "../engine/movement.ts";
import {resolveEffect} from "../engine/effects.ts";
import {setup,take} from "./position.ts";
import type {Game} from "../engine/model.ts";

function position(n=0){
  const g=setup([["桃","杀"],[],[],[],[]]),p=g.players[0];
  p.general=zhongHui;p.hp=p.maxHp=4;
  p.fields=Array.from({length:n},()=>take(g,"杀"));
  g.stack=[];g.prompt=null;
  return g;
}
function settle(g:Game){
  while(g.stack.length){
    const e=g.stack.pop()!;
    if(e.kind==="heal" || e.kind==="loseMaxHp" || e.kind==="damage" || e.kind==="applyDamage" ||
      e.kind==="afterDamage" || e.kind==="bus")resolveEffect(g,e);
    else throw Error(e.kind);
  }
}
test("[sk-264] 权计逐点可选，拒绝错误触发和同一点重复",()=>{
  const g=position(),p=g.players[0];
  damage(g,wounds(1,0,2));
  const seq=g.sequence,before=JSON.stringify(g);
  expect(quanji(g,0,seq,0,false)).toBe(false);
  expect(quanji(g,1,seq,0,true)).toBe(false);
  expect(quanji(g,0,seq+1,0,true)).toBe(false);
  expect(quanji(g,0,seq,2,true)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  for(const point of [0,1]){
    expect(quanji(g,0,seq,point,true)).toBe(true);
    expect(store263(g,0,g.sequence,p.hand[0])).toBe(true);
    expect(quanji(g,0,seq,point,true)).toBe(false);
  }
  expect([p.hand.length,bonus263(g,p)]).toEqual([2,2]);
  expect(p.fields?.map(i=>locations(g)[i])).toEqual([attached(0),attached(0)]);
});
test("[sk-264] 权计后置手牌选择跨存档，拒绝伪造，公开日志无牌面",()=>{
  const g=position();
  damage(g,wounds(1,0));
  const seq=g.sequence;
  quanji(g,0,seq,0,true);
  const before=JSON.stringify(g),id=g.players[0].hand[0];
  expect(store263(g,1,g.sequence,id)).toBe(false);
  expect(store263(g,0,seq,id)).toBe(false);
  expect(store263(g,0,g.sequence,999)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  const restored:Game=JSON.parse(before);
  for(const x of [g,restored]){
    expect(store263(x,0,x.sequence,id)).toBe(true);
    expect(x.events.filter(e=>e.seq>seq).some(e=>"card" in e)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(restored));
});
test("[sk-265] 自立拒绝不足三权、错误时机、满血回复，不能提前排异",()=>{
  const g=position(2),p=g.players[0];
  g.turn.phase="prepare";expect(canZili(g,p)).toBe(false);
  p.fields=[...p.fields!,take(g,"闪")];
  const before=JSON.stringify(g);
  expect(zili(g,0,g.sequence,"heal")).toBe(false);
  expect(zili(g,0,g.sequence-1,"draw")).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.turn.phase="play";
  expect(zili(g,0,g.sequence,"draw")).toBe(false);
  expect(canPaiyi(g,p)).toBe(false);
});
test("[sk-265] 自立先治疗或摸牌，再永久减上限，只觉醒一次",()=>{
  for(const mode of ["draw","heal"] as const){
    const g=position(3),p=g.players[0];
    p.hp=2;g.turn.phase="prepare";
    expect(zili(g,0,g.sequence,mode)).toBe(true);
    settle(g);
    expect([p.hp,p.maxHp,p.hand.length]).toEqual(mode==="draw"?[2,3,4]:[3,3,2]);
    expect(canZili(g,p)).toBe(false);
    g.turn.phase="play";expect(canPaiyi(g,p)).toBe(true);
  }
});
test("[sk-273] 排异一次，指定自己或同数不伤，仅严格较多造成伤害",()=>{
  for(const n of [-1,0,1]){
    const g=position(3),p=g.players[0],t=g.players[1],id=p.fields![0];
    p.hp=2;g.turn.phase="prepare";
    zili(g,0,g.sequence,"heal");settle(g);
    g.turn.phase="play";
    if(n>0)t.hand.push(take(g,"闪"));
    const before=JSON.stringify(g);
    expect(paiyi(g,0,g.sequence,id,null)).toBe(false);
    expect(paiyi(g,0,g.sequence,id,99)).toBe(false);
    expect(paiyi(g,0,g.sequence,999,1)).toBe(false);
    expect(JSON.stringify(g)).toBe(before);
    const restored:Game=JSON.parse(before);
    for(const x of [g,restored]){
      expect(paiyi(x,0,x.sequence,id,n<0?0:1)).toBe(true);
      expect(x.events.at(-1)).toMatchObject({type:"skill",origin:{sourceId:"sk-265",skillId:"sk-273",
        branchId:n>0?"strike":"supply"}});
      settle(x);
      expect(x.players[1].hp).toBe(n>0?3:4);
      expect(locations(x)[id]).toBe(trash);
      expect(canPaiyi(x,x.players[0])).toBe(false);
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(restored));
  }
});
