import {expect,test} from "nsh/test";
import {laboratory} from "../standard/lab.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {take,equip} from "./position.ts";
import {bind,hero,type Board} from "../engine/abilities/xc.ts";
import {muzhen,type MuzhenChoice} from "../engine/abilities/xc-muzhen.ts";

function setup(){
  const base=laboratory(["张飞","黄盖","赵云","吕布"]);
  const g:Board=createGame(sealScenario({...base,id:"xc-2903",seats:[
    {...base.seats[0],maxHp:4,general:hero},...base.seats.slice(1)]}),42);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  expect(bind(g,0)).toBe(true);
  g.turn.phase="play";
  g.prompt={kind:"play",actor:0};
  emit(g,{type:"phase",actor:0,phase:"play"});
  return g;
}
function reject(g:Board,choice:MuzhenChoice|null,actor=0,seq=g.sequence){
  const raw=JSON.stringify(g);
  expect(muzhen(g,actor,seq,choice)).toBe(false);
  expect(JSON.stringify(g)).toBe(raw);
}
test("[msgs-2890-classic-sk-2903] 睦阵 each mode once per play phase, hand and equipment exchange",()=>{
  const g=setup(),[p,t]=g.players;
  equip(g,0,"青釭剑");
  equip(g,1,"八卦阵");
  const gift=take(g,"杀"),weapon=p.equipment.weapon!,armor=t.equipment.armor!;
  p.hand.push(gift);
  const give={kind:1 as const,target:1,give:[gift,weapon],take:armor};
  reject(g,null);
  reject(g,give,1);
  reject(g,give,0,g.sequence-1);
  reject(g,{...give,target:0});
  reject(g,{...give,give:[gift,gift]});
  reject(g,{...give,give:[gift,armor]});
  reject(g,{...give,take:gift});
  expect(muzhen(g,0,g.sequence,give)).toBe(true);
  expect(t.hand).toEqual([gift,weapon]);
  expect(p.hand).toEqual([armor]);
  expect(t.equipment.armor).toBe(undefined);
  expect(p.equipment.weapon).toBe(undefined);
  const saved=JSON.stringify(g),copy:Board=JSON.parse(saved);
  const place={kind:2 as const,target:1,card:armor};
  for(const game of [g,copy]){
    expect(muzhen(game,0,game.sequence,place)).toBe(true);
    expect(game.players[1].equipment.armor).toBe(armor);
    expect(game.players[1].hand.length).toBe(1);
    expect(game.players[0].hand.length).toBe(1);
    expect(game.xc?.used).toEqual([1,2]);
    const events=perspective(game,2).events.slice(-3);
    expect(events.map(e=>e.type)).toEqual(["skill","skill","reveal"]);
    expect(events.map(e=>"card" in e?e.card:null)).toEqual([null,null,armor]);
    expect("xc" in perspective(game,2)).toBe(false);
    const next=take(game,"桃");
    game.players[0].hand.push(next);
    const repeat={...give,give:game.players[0].hand.slice()};
    reject(game,repeat);
    emit(game,{type:"phase",actor:0,phase:"play"});
    expect(muzhen(game,0,game.sequence,repeat)).toBe(true);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-2890-classic-sk-2903] 睦阵 no replacement, disabled slot, denied phase, intact treasure",()=>{
  const g=setup(),[p,t]=g.players;
  equip(g,0,"木牛流马");
  p.storage.push(take(g,"桃"));
  const cargo=p.storage.slice(),id=p.equipment.treasure!;
  const place={kind:2 as const,target:1,card:id};
  const plain=take(g,"闪");
  p.hand.push(plain);
  reject(g,{...place,card:plain});
  t.disabled=["treasure"];
  reject(g,place);
  t.disabled=[];
  g.turn.phase="end";
  reject(g,place);
  g.turn.phase="play";
  p.withheld="睦阵";
  reject(g,place);
  delete p.withheld;
  equip(g,1,"八卦阵");
  const armor=take(g,"白银狮子");
  p.hand.push(armor);
  reject(g,{...place,card:armor});
  expect(muzhen(g,0,g.sequence,place)).toBe(true);
  expect(t.storage).toEqual(cargo);
  expect(t.equipment.treasure).toBe(id);
  expect(p.storage).toEqual([]);
  expect(p.hand).toEqual([plain,armor]);
  reject(g,{...place,target:2,card:armor});
});
