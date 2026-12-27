import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {equip,take} from "./position.ts";
import {damage,heal,lose} from "../engine/damage.ts";
import {fall} from "../engine/identity.ts";
import {perspective} from "../engine/view.ts";
import {bindStage} from "../engine/abilities/h1-06.ts";
import {mei,meiWindow,answerMei,saveMei,restoreMei,meiHeal,lament} from "../engine/abilities/msgs-16303.ts";

const b={...mei,matchId:"private-mei-match",scenarioRevision:"preview-06",owner:0,cursor:3};
function setup(){
  const g=bench(["张飞","黄盖","赵云","吕布"]);
  g.players[0].hp=g.players[0].maxHp=5;
  g.prompt=null;
  expect(bindStage(g,b)).toBe(true);
  g.players[1].hand.push(take(g,"桃","♥"),take(g,"杀","♠"));
  return g;
}
type Board=ReturnType<typeof setup>;
function hit(g:Board,source:number|null=1){
  damage(g,{kind:"damage",source,target:0,nature:"normal",spread:false,damage:2});
}
function origins(g:Board){
  return g.events.filter(e=>e.type==="skill" && e.actor===0)
    .map(e=>(e as unknown as {origin:unknown}).origin);
}
const origin=(branchId:string)=>({versionKey:b.versionKey,skillId:branchId==="base"?"sk-16306":"sk-16304",sourceId:"printed",branchId});

test("[msgs-16303-classic-sk-16304] 恩怨 credits only actual recovered HP to trusted other",()=>{
  const g=setup(),p=g.players[0];
  heal(g,p,2);
  expect(meiHeal(g,b,g.sequence,1)).toBe(false);
  p.hp=3;
  heal(g,p,3);
  const seq=g.sequence,before=JSON.stringify(g);
  for(const source of [null,0,8])expect(meiHeal(g,b,seq,source)).toBe(false);
  expect(meiHeal(g,b,seq-1,1)).toBe(false);
  expect(meiHeal(g,{...b,revision:0},seq,1)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(meiHeal(g,b,seq,1)).toBe(true);
  expect(meiHeal(g,b,g.sequence,1)).toBe(false);
  expect(g.players[1].hand.length).toBe(4);
  expect(origins(g)).toEqual([origin("heal")]);
});

test("[msgs-16303-classic-sk-16304] 恩怨 private mandatory choice, stale, tamper, restore and replay",()=>{
  const g=setup(),[heart,black]=g.players[1].hand;
  hit(g);
  const w=meiWindow(g,b)!,raw=saveMei(g,b,w)!,before=JSON.stringify(g);
  expect(w.hearts).toEqual([heart]);
  for(const wrong of [{...b,owner:1},{...b,matchId:"other"},{...b,cursor:4},{...b,stage:2}]){
    expect(restoreMei(g,wrong,raw)).toBe(undefined);
    expect(answerMei(g,wrong,w,1,heart)).toBe(undefined);
  }
  const bad=JSON.parse(raw);
  bad.state.hearts.push(black);
  expect(restoreMei(g,b,JSON.stringify(bad))).toBe(undefined);
  expect(restoreMei(g,b,"{")).toBe(undefined);
  expect(answerMei(g,b,w,0,heart)).toBe(undefined);
  for(const choice of [-1,black])expect(answerMei(g,b,w,1,choice)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const replay=JSON.parse(before);
  expect(answerMei(g,b,w,1,heart)).toBe("give");
  expect(answerMei(g,b,w,1,"lose")).toBe(undefined);
  expect(restoreMei(g,b,raw)).toBe(undefined);
  expect(answerMei(replay,b,restoreMei(replay,b,raw)!,1,heart)).toBe("give");
  expect(JSON.stringify(g)).toBe(JSON.stringify(replay));
  expect(g.players[0].hand).toEqual([heart]);
  expect(g.players[1].hand).toEqual([black]);
  expect(origins(g)).toEqual([origin("give")]);
  const v=perspective(g,2);
  expect(JSON.stringify(v).includes(b.matchId)).toBe(false);
  expect("hand" in v.players[0]).toBe(false);
  expect(v.events.some(e=>"card" in e && e.card===heart)).toBe(false);
});

test("[msgs-16303-classic-sk-16304] 恩怨 loss once per damage, even with a heart available",()=>{
  for(const source of [0,null]){
    const g=setup();
    hit(g,source);
    expect(meiWindow(g,b)).toBe(undefined);
  }
  for(const source of [1,2]){
    const g=setup(),p=g.players[source],hp=p.hp;
    hit(g,source);
    const w=meiWindow(g,b)!;
    expect(w.amount).toBe(2);
    expect(answerMei(g,b,w,source,"lose")).toBe("lose");
    expect(p.hp).toBe(hp-1);
    expect(meiWindow(g,b)).toBe(undefined);
    expect(origins(g)).toEqual([origin("lose")]);
  }
});

test("[msgs-16303-classic-sk-16306] 悲鸣 confirmed death removes only credited killer hand once",()=>{
  const g=setup(),p=g.players[0],killer=g.players[1],cards=[...killer.hand];
  equip(g,1,"八卦阵");
  p.hp=1;
  hit(g);
  expect(lament(g,b,g.sequence)).toBe(false);
  fall(g,p,1);
  const seq=g.sequence,before=JSON.stringify(g);
  expect(lament(g,b,seq-1)).toBe(false);
  expect(lament(g,{...b,stage:2},seq)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  const fake=JSON.parse(before);
  fake.trace.at(-1).target=2;
  fake.players[2].hand.push(take(fake,"闪"));
  expect(lament(fake,b,seq)).toBe(false);
  expect(lament(g,b,seq)).toBe(true);
  expect(lament(g,b,g.sequence)).toBe(false);
  expect(killer.hand).toEqual([]);
  expect(Object.keys(killer.equipment).length).toBe(1);
  expect(cards.every(id=>g.discardPile.includes(id))).toBe(true);
  expect(origins(g)).toEqual([origin("base")]);
});

test("[msgs-16303-classic-sk-16306] 悲鸣 no damage credit on HP loss",()=>{
  const g=setup();
  lose(g,{kind:"loseHp",target:0,amount:5});
  fall(g,g.players[0],null);
  expect(lament(g,b,g.sequence)).toBe(false);
  expect(g.players[1].hand.length).toBe(2);
  expect(origins(g)).toEqual([]);
});
