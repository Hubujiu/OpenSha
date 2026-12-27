import {expect,test} from "nsh/test";
import {laboratory} from "../standard/lab.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {nextVitals} from "../engine/health.ts";
import {commit} from "../engine/use.ts";
import {perspective} from "../engine/view.ts";
import {emit} from "../engine/zones.ts";
import {resolveEffect} from "../engine/effects.ts";
import {take} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h109.ts";
import {bindA,saveA,restoreA,jintaoPlays,jintao,jintaoUse,laishou,laishouDeath,
  luanqun,showA,gainA,allowsA,markedUse,noReplyA,endA,sidaiTargets,sidai,sidaiCost,
  sidaiAfter,jieyuCount,jieyu} from "../engine/abilities/h109a.ts";
const wu="msgs-13406-classic",lai="msgs-13385-classic",huo="msgs-13582-classic";
function setup(key:string){
  const base=laboratory(["张飞","黄盖","赵云","吕布"]);
  const general=trialGeneral(key);
  const g=createGame(sealScenario({...base,id:"A-"+key,seats:[{...base.seats[0],maxHp:general.hp,general},...base.seats.slice(1)]}),42);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  expect(bindA(g,1,key,"wrong")).toBe(false);
  expect(bindA(g,0,key,"private-A")).toBe(true);
  expect(bindA(g,0,key,"wrong")).toBe(false);
  return g;
}
type Board=ReturnType<typeof setup>;
function give(g:Board,a:number,name:string){
  const id=take(g,name);
  g.players[a].hand.push(id);
  return id;
}
function replay(g:Board){
  const raw=saveA(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreA(copy,raw.replace("private-A","other"))).toBe(undefined);
  expect(JSON.stringify(perspective(g,2)).includes("private-A")).toBe(false);
  return restoreA(copy,raw)!;
}
function target(g:Board){
  const e=g.stack.findLast(x=>x.kind==="target");
  if(e?.kind!=="target")throw Error("missing target");
  return e.use;
}
function toFrame(g:Board,kind:string){
  for(let i=0;i<60;i++){
    const top=g.stack.at(-1);
    if(top?.kind===kind && (top.kind!=="time" || top.point==="成为目标后"))return;
    const e=g.stack.pop();
    if(!e || e.kind==="start" || e.kind==="resume" || e.kind==="phase" || e.kind==="phaseBody" ||
      e.kind==="skip" || e.kind==="judge" || e.kind==="extraTurn" || e.kind==="next" || g.prompt)throw Error("blocked "+e?.kind);
    resolveEffect(g,e);
  }
  throw Error("missing "+kind);
}
test("[msgs-13406-classic-sk-13408] 进讨 remote first and second Slash, no forged spend, replay",()=>{
  const g=setup(wu),a=give(g,0,"杀"),b=give(g,0,"火杀");
  give(g,0,"雷杀");
  const play=jintaoPlays(g,0).find(x=>x.target===2 && x.card===a)!;
  expect(jintaoUse(g,0,a)).toBe(false);
  const before=JSON.stringify(g);
  expect(jintao(g,{...play,target:0})).toBe(false);
  expect(jintao(g,{...play,at:g.revision+1})).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(jintao(t,play)).toBe(true);
    expect(jintaoUse(t,0,a)).toBe(false);
    expect(target(t).unanswerable).toBe(true);
    toFrame(t,"hit");
    toFrame(t,"resume");
    t.stack.pop();
    t.prompt={kind:"play",actor:0};
    expect(t.players[2].hp).toBe(3);
    expect(jintao(t,jintaoPlays(t,0).find(x=>x.card===b && x.target===2)!)).toBe(true);
    expect(target(t).bonus).toBe(1);
    expect(t.turn.attacks).toBe(2);
    toFrame(t,"attack");
    const e=t.stack.at(-1);
    expect(e?.kind==="attack" && e.damage).toBe(2);
    t.prompt={kind:"play",actor:0};
    expect(jintaoPlays(t,0)).toEqual([]);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});

test("[msgs-13385-classic-sk-13391] 来寿 only fatal damage below nine, direct death handoff",()=>{
  const g=setup(lai);
  g.prompt=null;
  const hit={kind:"damage" as const,target:0,source:1,nature:"normal" as const,damage:2,spread:false};
  g.stack.push({kind:"applyDamage",hit});
  expect(laishou(g)).toBe(false);
  g.stack.pop();
  g.players[0].maxHp=8;
  g.stack.push({kind:"applyDamage",hit:{...hit,damage:3}});
  expect(laishou(g)).toBe(true);
  expect(g.players[0].hp).toBe(3);
  expect(g.players[0].maxHp).toBe(11);
  g.stack.push({kind:"applyDamage",hit:{...hit,damage:3}});
  expect(laishou(g)).toBe(false);
  g.stack.pop();
  g.turn.phase="prepare";
  emit(g,{type:"phase",actor:0,phase:"prepare"});
  expect(laishouDeath(g,g.sequence-1)).toBe(undefined);
  expect(laishouDeath(g,g.sequence)?.kind).toBe("direct-death-required");
});

test("[msgs-13385-classic-sk-13391] 来寿 reaches nine without entering dying, no forged death",()=>{
  const g=setup(lai),p=g.players[0];
  g.prompt=null;
  for(const cap of [6,9]){
    g.stack.push({kind:"applyDamage",hit:{kind:"damage",target:0,source:1,nature:"normal",damage:3,spread:false}});
    expect(laishou(g)).toBe(true);
    expect(p.maxHp).toBe(cap);
    expect(p.hp).toBe(3);
    expect(p.life).toBe("alive");
    expect(laishouDeath(g,g.sequence)).toBe(undefined);
    g.turn.phase="prepare";
    emit(g,{type:"phase",actor:0,phase:"prepare"});
    const before=JSON.stringify(g);
    const request=laishouDeath(g,g.sequence);
    if(cap===6)expect(request).toBe(undefined);
    else expect(request).toEqual({kind:"direct-death-required",actor:0,source:null,skillId:"sk-13391"});
    expect(JSON.stringify(g)).toBe(before);
  }
  expect(()=>nextVitals({hp:p.hp,cap:p.maxHp,life:0},{kind:4,amount:0})).toThrow();
});

test("[msgs-13385-classic-sk-13392] 乱群 sealed submissions, simultaneous reveal, gain and restrictions",()=>{
  const g=setup(lai);
  expect(luanqun(g,0,g.sequence)).toBe(false);
  const owner=give(g,0,"桃"),same=give(g,1,"桃"),other=take(g,"杀","♠");
  g.players[2].hand.push(other);
  expect(luanqun(g,0,g.sequence)).toBe(true);
  const publicBefore=JSON.stringify(perspective(g,3));
  expect(showA(g,0,same)).toBe(false);
  expect(showA(g,0,owner)).toBe(true);
  expect(showA(g,0,owner)).toBe(false);
  expect(showA(g,1,same)).toBe(true);
  expect(JSON.stringify(perspective(g,3))).toBe(publicBefore);
  expect(gainA(g,0,[same])).toBe(false);
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(showA(t,2,other)).toBe(true);
    expect(t.events.slice(-3).every(e=>e.type==="reveal")).toBe(true);
    expect(gainA(t,0,[other])).toBe(false);
    expect(gainA(t,0,[same,same])).toBe(false);
    expect(gainA(t,0,[same])).toBe(true);
    expect(t.players[0].hand).toEqual([owner,same]);
    expect(luanqun(t,0,t.sequence)).toBe(false);
    t.turn.number++;
    t.turn.seat=2;
    const u={actor:2,card:other,target:0};
    expect(allowsA(t,{...u,target:1})).toBe(false);
    expect(allowsA(t,u)).toBe(true);
    t.prompt=null;
    commit(t,u);
    expect(markedUse(t,u)).toBe(true);
    expect(allowsA(t,{...u,target:1})).toBe(true);
    expect(noReplyA(t,2,0)).toBe(true);
    expect(endA(t,2)).toBe(true);
    expect(noReplyA(t,2,0)).toBe(false);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});

test("[msgs-13385-classic-sk-13392] 乱群 may take none after reveal",()=>{
  const g=setup(lai),a=give(g,0,"桃"),b=give(g,1,"桃");
  expect(luanqun(g,0,g.sequence)).toBe(true);
  showA(g,0,a);
  showA(g,1,b);
  expect(gainA(g,0,[])).toBe(true);
  expect(g.players[1].hand).toEqual([b]);
});

test("[msgs-13582-classic-sk-13617] 伺怠 all basics, range, waived quota, dodge declined and peach",()=>{
  const g=setup(huo),a=give(g,0,"闪"),b=give(g,0,"桃"),c=give(g,0,"决斗");
  g.turn.attacks=1;
  expect(sidaiTargets(g,0).includes(2)).toBe(false);
  expect(sidai(g,0,g.sequence,2)).toBe(false);
  expect(sidai(g,0,g.sequence,1)).toBe(true);
  expect(g.players[0].hand).toEqual([c]);
  expect(g.turn.attacks).toBe(1);
  expect(target(g).materials).toEqual([a,b]);
  toFrame(g,"attack");
  expect(sidaiCost(g,1,c)).toBe(false);
  expect(sidaiCost(g,1,null)).toBe(true);
  toFrame(g,"afterDamage");
  expect(sidaiAfter(g)).toBe(true);
  expect(g.players[1].maxHp).toBe(3);
  expect(g.players[1].hp).toBe(3);
  expect(sidaiAfter(g)).toBe(false);
  g.prompt={kind:"play",actor:0};
  give(g,0,"杀");
  expect(sidaiTargets(g,0)).toEqual([]);
});

test("[msgs-13582-classic-sk-13617] 伺怠 additional basic payment exactly once",()=>{
  const g=setup(huo);
  give(g,0,"闪");
  const d=give(g,1,"酒"),bad=give(g,1,"决斗");
  expect(sidai(g,0,g.sequence,1)).toBe(true);
  toFrame(g,"attack");
  expect(sidaiCost(g,1,bad)).toBe(false);
  expect(sidaiCost(g,1,d)).toBe(true);
  expect(g.discardPile.includes(d)).toBe(true);
  expect(sidaiCost(g,1,null)).toBe(false);
});

test("[msgs-13582-classic-sk-13618] 竭御 target count persists through pass, unique names and restore",()=>{
  const g=setup(huo);
  g.prompt=null;
  commit(g,{actor:1,card:give(g,1,"决斗"),target:0},false);
  toFrame(g,"time");
  expect(jieyuCount(g)).toBe(true);
  expect(jieyuCount(g)).toBe(false);
  for(const name of ["杀","火杀","闪","桃","酒","无中生有"])g.discardPile.push(take(g,name));
  g.turn.phase="end";
  emit(g,{type:"phase",phase:"end",actor:0});
  expect(jieyu(g,0,g.sequence,false)).toBe(true);
  expect(jieyu(g,0,g.sequence,true)).toBe(false);
  g.turn.number++;
  emit(g,{type:"phase",phase:"end",actor:0});
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(jieyu(t,0,t.sequence,true)).toBe(true);
    expect(t.players[0].hand.length).toBe(2);
    expect(new Set(t.players[0].hand.map(id=>t.scenario.cards[id].name.replace("火杀","杀"))).size).toBe(2);
    expect(jieyu(t,0,t.sequence,true)).toBe(false);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
