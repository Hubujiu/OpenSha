import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { canDanqi,convert,cues,danqi,horse,nuzhan,options,spGuan,startSp,wushengCards } from "../engine/abilities/msgs-1189.ts";
import { bench,fixture } from "./lab.ts";
import { pass,play,respond,take } from "./position.ts";

const prep=(g:Game):Game=>({...g,turn:{...g.turn,phase:"prepare"}});
const key=spGuan.wusheng;

test("1189/1239: public non-Liu Bei lord and excess hand awaken once, cap debit and restored grants",()=>{
  const cards=[["杀","酒","桃","闪","决斗"]];
  const g=bench(["关羽","张飞"],cards,1),s=startSp(0);
  expect(canDanqi(prep(bench(["关羽","刘备"],cards,1)),0,false)).toBe(false);
  expect(canDanqi(g,0,false)).toBe(false);
  expect(canDanqi(prep(bench(["关羽","张飞"],[cards[0].slice(1)],1)),0,false)).toBe(false);
  expect(danqi(prep(g),s,key,g.revision)).toBe(undefined);
  const result=danqi(prep(g),s,spGuan.danqi,g.revision)!;
  expect(result.grants).toEqual([spGuan.mashu,spGuan.nuzhan]);
  expect(fixture(g,result.cost).players[0].maxHp).toBe(3);
  expect(danqi(prep(g),JSON.parse(JSON.stringify(s)),spGuan.danqi,g.revision)).toBe(undefined);
  expect(horse(0,1,1,true)).toBe(1);
  expect(horse(0,0,0,true)).toBe(0);
});

test("1189/1237/1243: private red costs, trick bypasses slash budget after awakening, cancellation and replay",()=>{
  const g=bench(["关羽","张飞","吕布","赵云"]),s=startSp(0);
  const card=take(g,"过河拆桥","♥"),black=take(g,"杀","♠");
  g.players[0].hand=[card,black];
  expect(wushengCards(g,0)).toEqual([card]);
  expect(options(g,s,1,key)).toEqual([]);
  expect(options(g,s,0,key)).toHaveLength(2);
  g.turn.attacks=1;
  expect(options(g,s,0,key)).toEqual([]);
  s.awakened=true;
  const list=options(g,s,0,key);
  expect(list).toHaveLength(3);
  expect(convert(g,s,key,null)).toBe(undefined);
  expect(convert(g,s,key,{...list[0],at:g.revision+1})).toBe(undefined);
  const saved=JSON.parse(JSON.stringify(s));
  const chosen=convert(g,s,key,list[1])!;
  expect(convert(g,saved,key,list[1])).toEqual(chosen);
  expect(chosen.derived).toEqual(cues.free);
  expect(convert(g,s,key,list[1])).toBe(undefined);
  expect(nuzhan(g,0,{actor:0,target:1,card:black},true)).toEqual({free:false,bonus:0});
});

test("1189/1243: equipment slash pays the weapon before range and deals one extra damage",()=>{
  const g=bench(["关羽","张飞","吕布","赵云"]),s=startSp(0);
  const card=take(g,"方天画戟");
  g.players[0].equipment.weapon=card;
  expect(options(g,s,0,key)).toHaveLength(2);
  s.awakened=true;
  const result=convert(g,s,key,options(g,s,0,key)[0])!;
  expect(result.derived).toEqual(cues.boost);
  let t=fixture(g,{kind:"launch",use:{actor:0,target:1,card,as:"杀",bonus:result.bonus}});
  if(t.prompt?.kind==="evade")t=pass(t);
  expect(t.players[1].hp).toBe(2);
  expect(t.players[0].equipment.weapon).toBe(undefined);
  expect(t.discardPile).toContain(card);
});

test("1189/1237: played-out slash against Duel has no 怒斩 bonus",()=>{
  const g=bench(["张飞","关羽"],[["决斗"]]);
  g.players[1].hand=[take(g,"方天画戟")];
  const q=play(g,"决斗",1),s={...startSp(1),awakened:true};
  const chosen=convert(q,s,key,options(q,s,1,key)[0])!;
  expect(chosen.bonus).toBe(0);
  expect(chosen.derived).toBe(undefined);
  expect(respond(q,"杀").players[1].hand).toEqual([]);
});
