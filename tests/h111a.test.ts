import {expect,test} from "nsh/test";
import {laboratory} from "../standard/lab.ts";
import {generals} from "../standard/identity.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {commit} from "../engine/use.ts";
import {perspective} from "../engine/view.ts";
import {emit} from "../engine/zones.ts";
import {resolveEffect} from "../engine/effects.ts";
import {take} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h111.ts";
import {bindA,saveA,restoreA,bingzheng,bingChoices,finishBing,sheyan,fangHit,fanghun,fuhan,chooseHan} from "../engine/abilities/h111a.ts";

const dong="msgs-2602-classic",zhao="msgs-4116-classic";
function setup(key:string){
  const base=laboratory(["张飞","黄盖","赵云","吕布"]),general=trialGeneral(key);
  const g=createGame(sealScenario({...base,id:"A-"+key,seats:[{...base.seats[0],maxHp:general.hp,general},...base.seats.slice(1)]}),42);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  g.prompt=null;
  expect(bindA(g,1,key,"wrong")).toBe(false);
  expect(bindA(g,0,key,"private-A")).toBe(true);
  return g;
}
type Board=ReturnType<typeof setup>;
function replay(g:Board){
  const raw=saveA(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreA(copy,raw.replace("private-A","other"))).toBe(undefined);
  expect(JSON.stringify(perspective(g,2)).includes("private-A")).toBe(false);
  return restoreA(copy,raw)!;
}
function give(g:Board,a:number,name:string){
  const id=take(g,name);
  g.players[a].hand.push(id);
  return id;
}
function step(g:Board){
  const e=g.stack.pop();
  if(!e || e.kind==="start" || e.kind==="resume" || e.kind==="phase" || e.kind==="phaseBody" ||
    e.kind==="skip" || e.kind==="judge" || e.kind==="extraTurn" || e.kind==="next" || g.prompt)throw Error("blocked "+e?.kind);
  resolveEffect(g,e);
}
function until(g:Board,kind:string){
  for(let i=0;i<100;i++){
    const top=g.stack.at(-1);
    if(top?.kind===kind && (top.kind!=="time" || top.point==="成为目标时" && top.use.target===0))return;
    step(g);
  }
  throw Error("missing "+kind);
}

test("[msgs-2602-classic-sk-2668] 秉正 draw, equal bonus, private gift, no repeat",()=>{
  const g=setup(dong);
  g.players[1].hp=1;
  expect(bingzheng(g,0,g.sequence-1,1,"draw")).toBe(false);
  expect(bingzheng(g,0,g.sequence,1,"discard")).toBe(false);
  expect(bingzheng(g,0,g.sequence,1,"draw")).toBe(true);
  expect(g.players[0].hand.length).toBe(1);
  expect(bingChoices(g,1)).toBe(undefined);
  const id=bingChoices(g,0)!.cards[0];
  expect(finishBing(g,0,g.sequence,-1)).toBe(false);
  expect(finishBing(g,0,g.sequence,id)).toBe(true);
  expect(g.players[1].hand.length).toBe(2);
  expect(perspective(g,2).events.some(e=>"card" in e && e.card===id)).toBe(false);
  expect(bingzheng(g,0,g.sequence,0,"draw")).toBe(false);
});

test("[msgs-2602-classic-sk-2668] 秉正 discard chosen by target, gift declined, replay and pass",()=>{
  const g=setup(dong);
  g.players[1].hp=1;
  const a=give(g,1,"杀");
  expect(bingzheng(g,0,g.sequence,1,"draw")).toBe(false);
  give(g,1,"桃");
  expect(bingzheng(g,0,g.sequence,1,"discard")).toBe(true);
  expect(finishBing(g,0,g.sequence,a)).toBe(false);
  expect(finishBing(g,1,g.sequence,null)).toBe(false);
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(finishBing(t,1,t.sequence,a)).toBe(true);
    expect(t.discardPile.includes(a)).toBe(true);
    expect(finishBing(t,0,t.sequence,null)).toBe(true);
    expect(t.players[0].hand.length).toBe(1);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  const h=setup(dong),seq=h.sequence;
  expect(bingzheng(h,0,seq,null,"draw")).toBe(false);
  expect(bingzheng(h,0,seq,1,"draw")).toBe(false);
  expect(h.sequence).toBe(seq);
});

function feast(name:string){
  const g=setup(dong);
  give(g,0,"桃");
  give(g,3,"杀");
  commit(g,{actor:1,card:give(g,1,name),target:0},false);
  until(g,"time");
  return g;
}
const targets=(g:Board)=>g.stack.flatMap(x=>x.kind==="target"?[x.use.target]:[]);
test("[msgs-2602-classic-sk-2669] 舍宴 add without distance, preserve original payment, at least one",()=>{
  const g=feast("顺手牵羊");
  expect(sheyan(g,0,g.sequence,"remove",0)).toBe(false);
  expect(sheyan(g,0,g.sequence,"add",2)).toBe(false);
  expect(sheyan(g,0,g.sequence,"add",0)).toBe(false);
  expect(sheyan(g,0,g.sequence,"add",3)).toBe(true);
  expect(targets(g).sort()).toEqual([0,3]);
  expect(g.resolving.length).toBe(1);
  expect(sheyan(g,0,g.sequence,"add",3)).toBe(false);
});

test("[msgs-2602-classic-sk-2669] 舍宴 remove one, decline or reject non-trick",()=>{
  const g=feast("南蛮入侵");
  expect(sheyan(g,0,g.sequence,"remove",1)).toBe(false);
  expect(sheyan(g,0,g.sequence,"remove",0)).toBe(true);
  expect(targets(g).sort()).toEqual([2,3]);
  const pass=feast("决斗"),seq=pass.sequence;
  expect(sheyan(pass,0,seq,"pass",0)).toBe(true);
  expect(pass.sequence).toBe(seq);
  const attack=feast("杀");
  expect(sheyan(attack,0,attack.sequence,"add",3)).toBe(false);
});

function charged(n=1){
  const g=setup(zhao);
  for(let i=0;i<n;i++){
    commit(g,{actor:0,target:1,card:give(g,0,"杀"),unanswerable:true},false);
    until(g,"afterDamage");
    expect(fangHit(g)).toBe(true);
    expect(fangHit(g)).toBe(false);
    while(g.resolving.length)step(g);
  }
  return g;
}

test("[msgs-4116-classic-sk-17527] 芳魂 no free conversion, earned mark spent on Slash, draw after settlement",()=>{
  const empty=setup(zhao),id=give(empty,0,"闪");
  empty.prompt={kind:"play",actor:0};
  expect(fanghun(empty,0,empty.sequence,id,1)).toBe(false);
  const g=charged(),card=give(g,0,"闪");
  g.prompt={kind:"play",actor:0};
  expect(fanghun(g,0,g.sequence,card,2)).toBe(false);
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(fanghun(t,0,t.sequence,card,1)).toBe(true);
    expect(t.players[0].hand.length).toBe(0);
    until(t,"settle");
    expect(t.players[0].hand.length).toBe(0);
    until(t,"resume");
    expect(t.players[0].hand.length).toBe(1);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-4116-classic-sk-17527] 芳魂 elemental Slash responds as dodge",()=>{
  const g=charged(),card=give(g,0,"火杀"),other=give(g,1,"杀");
  g.prompt={kind:"evade",actor:0,source:1,damage:1,nature:"normal",card:other,
    attack:{kind:"attack",source:1,target:0,card:other,damage:1,nature:"normal"}};
  expect(fanghun(g,0,g.sequence,card,null)).toBe(true);
  expect(g.events.some(e=>e.type==="respond" && e.as==="闪")).toBe(true);
  until(g,"draw");
  expect(g.discardPile.includes(card)).toBe(true);
  step(g);
  expect(g.players[0].hand.length).toBe(1);
});

const pool=generals.filter(h=>h.faction==="蜀" && h.name!=="赵云");
function begin(g:Board){
  g.turn.number++;
  g.turn.phase="prepare";
  emit(g,{type:"turn",actor:0});
}
test("[msgs-4116-classic-sk-4117] 扶汉 private five, cap, minimum HP, once and replay",()=>{
  const g=charged(2);
  g.players[0].hp=1;
  begin(g);
  expect(fuhan(g,0,g.sequence,pool.slice(0,4))).toBe(undefined);
  const picks=fuhan(g,0,g.sequence,pool)!;
  expect(new Set(picks).size).toBe(5);
  expect("h111a" in perspective(g,2)).toBe(false);
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(chooseHan(t,1,0)).toBe(false);
    expect(chooseHan(t,0,5)).toBe(false);
    expect(chooseHan(t,0,0)).toBe(true);
    expect(t.players[0].general?.name).toBe(picks[0]);
    expect(t.players[0].maxHp).toBe(2);
    expect(t.players[0].hp).toBe(2);
    expect(chooseHan(t,0,1)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-4116-classic-sk-4117] 扶汉 no prior mark, decline before randomization",()=>{
  const empty=setup(zhao);
  begin(empty);
  expect(fuhan(empty,0,empty.sequence,pool)).toBe(undefined);
  const g=charged();
  begin(g);
  const rng=g.rng;
  expect(fuhan(g,0,g.sequence,null)).toBe(undefined);
  expect(fuhan(g,0,g.sequence,pool)).toBe(undefined);
  expect(g.rng).toBe(rng);
});
