import {expect,test} from "nsh/test";
import {laboratory} from "../standard/lab.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {damage,heal} from "../engine/damage.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {take,equip} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h110.ts";
import {bindA,saveA,restoreA,enyuanHeal,enyuanChoices,enyuan,xuanhuo,fuhun,grantedA,
  wusheng,paoxiao,dangxian,closeDangxian,fuli} from "../engine/abilities/h110a.ts";

const fa="msgs-1641-classic",brothers="msgs-3256-classic",liao="msgs-2741-classic";
function setup(key:string){
  const base=laboratory(["张飞","黄盖","赵云","吕布"]);
  const general=trialGeneral(key);
  const g=createGame(sealScenario({...base,id:"A-"+key,seats:[{...base.seats[0],maxHp:general.hp,general},...base.seats.slice(1)]}),42);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  expect(bindA(g,1,key,"wrong")).toBe(false);
  expect(bindA(g,0,"msgs-12576-classic","wrong")).toBe(false);
  expect(bindA(g,0,"msgs-3264-classic","wrong")).toBe(false);
  expect(bindA(g,0,key,"private-A")).toBe(true);
  expect(bindA(g,0,key,"other")).toBe(false);
  return g;
}
type Board=ReturnType<typeof setup>;
function replay(g:Board){
  const raw=saveA(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreA(copy,raw.replace("private-A","other"))).toBe(undefined);
  expect(JSON.stringify(perspective(g,2)).includes("private-A")).toBe(false);
  return restoreA(copy,raw)!;
}
function origins(g:Board){
  return g.events.filter(e=>e.type==="skill" && e.actor===0)
    .map(e=>(e as unknown as {origin:{skillId:string;sourceId:string}}).origin);
}
function hit(g:Board,source:number|null,n:number){
  g.prompt=null;
  damage(g,{kind:"damage",target:0,source,damage:n,nature:"normal",spread:false});
}

test("[msgs-1641-classic-sk-1658] 恩怨 actual healing per point, trusted source, no self or replay",()=>{
  const g=setup(fa);
  g.prompt=null;
  g.players[0].hp=1;
  heal(g,g.players[0],4);
  const seq=g.sequence;
  expect(enyuanHeal(g,seq,null)).toBe(false);
  expect(enyuanHeal(g,seq,0)).toBe(false);
  expect(enyuanHeal(g,seq-1,1)).toBe(false);
  expect(enyuanHeal(g,seq,1)).toBe(true);
  expect(g.players[1].hand.length).toBe(2);
  expect(enyuanHeal(g,g.sequence,1)).toBe(false);
  expect(origins(g)[0].skillId).toBe("sk-1658");
});

test("[msgs-1641-classic-sk-1658] 恩怨 mandatory private heart or loss once per damage",()=>{
  const g=setup(fa),red=take(g,"桃","♥"),black=take(g,"杀","♠");
  g.players[1].hand.push(red,black);
  hit(g,1,2);
  expect(enyuanChoices(g,2)).toBe(undefined);
  expect(enyuanChoices(g,1)?.hearts).toEqual([red]);
  expect(enyuan(g,1,g.sequence,black)).toBe(false);
  expect(enyuan(g,1,g.sequence,-1)).toBe(false);
  const copy=replay(g);
  for(const board of [g,copy]){
    expect(enyuan(board,1,board.sequence,red)).toBe(true);
    expect(enyuan(board,1,board.sequence,"lose")).toBe(false);
    expect(board.players[0].hand).toEqual([red]);
    expect(perspective(board,2).events.some(e=>"card" in e && e.card===red)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  const loss=setup(fa);
  hit(loss,1,2);
  expect(enyuan(loss,1,loss.sequence,"lose")).toBe(true);
  expect(loss.players[1].hp).toBe(3);
  for(const source of [0,null]){
    const t=setup(fa);
    hit(t,source,1);
    expect(enyuanChoices(t,0)).toBe(undefined);
  }
});

test("[msgs-1641-classic-sk-1655] 眩惑 three distinct seats, exact equipment, invalid costs atomic",()=>{
  const g=setup(fa),card=take(g,"桃","♥"),black=take(g,"杀","♠"),again=take(g,"桃","♥");
  g.players[0].hand.push(card,black,again);
  equip(g,1,"八卦阵");
  const armor=g.players[1].equipment.armor!,seq=g.sequence,before=JSON.stringify(g);
  for(const to of [0,1,9])expect(xuanhuo(g,0,seq,card,1,armor,to)).toBe(false);
  expect(xuanhuo(g,0,seq,card,1,-1,2)).toBe(false);
  expect(xuanhuo(g,0,seq,black,1,armor,2)).toBe(false);
  expect(xuanhuo(g,0,seq-1,card,1,armor,2)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(xuanhuo(g,0,seq,card,1,armor,2)).toBe(true);
  expect(g.players[0].hand).toEqual([black,again]);
  expect(g.players[1].hand).toEqual([card]);
  expect(g.players[2].hand).toEqual([armor]);
  expect(xuanhuo(g,0,g.sequence,again,1,null,2)).toBe(false);
});

test("[msgs-1641-classic-sk-1655] 眩惑 blind pick includes gifted heart, no public hand identifier",()=>{
  const g=setup(fa),id=take(g,"桃","♥");
  g.players[0].hand.push(id);
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(xuanhuo(t,0,t.sequence,id,1,null,2)).toBe(true);
    expect(t.players[2].hand).toEqual([id]);
    expect(perspective(t,3).events.some(e=>e.type==="take" && e.card!==null)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

function drawPhase(mixed=true){
  const g=setup(brothers),first=take(g,"桃","♥"),second=mixed?take(g,"杀","♠"):take(g,"桃","♥");
  g.prompt=null;
  g.turn.phase="draw";
  emit(g,{type:"phase",actor:0,phase:"draw"});
  g.stack.push({kind:"phaseBody",phase:"draw"});
  g.drawPile.push(second,first);
  return {g,first,second};
}
function granted(){
  const {g,first,second}=drawPhase();
  expect(fuhun(g,0,g.sequence,true)).toBe(true);
  g.turn.phase="play";
  g.prompt={kind:"play" as const,actor:0};
  return {g,first,second};
}

test("[msgs-3256-classic-sk-3257] 父魂 replace once, reveal top pair, exact colour and expiry",()=>{
  for(const mixed of [true,false]){
    const {g,first,second}=drawPhase(mixed),copy=replay(g);
    for(const t of [g,copy]){
      expect(fuhun(t,0,t.sequence-1,true)).toBe(false);
      expect(fuhun(t,1,t.sequence,true)).toBe(false);
      expect(fuhun(t,0,t.sequence,true)).toBe(true);
      expect(t.players[0].hand).toEqual([first,second]);
      expect(t.events.slice(-2).every(e=>e.type==="reveal")).toBe(true);
      expect(grantedA(t,0,"武圣")).toBe(mixed);
      expect(grantedA(t,0,"咆哮")).toBe(mixed);
      expect(fuhun(t,0,t.sequence,true)).toBe(false);
      t.turn.number++;
      expect(grantedA(t,0,"咆哮")).toBe(false);
    }
    expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  }
  const {g}=drawPhase();
  expect(fuhun(g,0,g.sequence,false)).toBe(false);
  expect(fuhun(g,0,g.sequence,true)).toBe(false);
  expect(g.stack.at(-1)?.kind).toBe("phaseBody");
  expect(origins(g)).toEqual([]);
});

test("[msgs-3256-classic-sk-3258] 武圣 red only, no 界 range bonus, paid conversion and reply",()=>{
  const {g,first,second}=granted();
  expect(wusheng(g,0,g.sequence,second,1)).toBe(false);
  expect(wusheng(g,0,g.sequence,first,2)).toBe(false);
  expect(wusheng(g,0,g.sequence,first,1)).toBe(true);
  expect(g.players[0].hand).toEqual([second]);
  expect(g.resolving.includes(first)).toBe(true);
  expect(origins(g).at(-1)?.sourceId).toBe("derived");
  const {g:r,first:id}=granted();
  r.prompt={kind:"duel",actor:0,source:1,needed:1};
  expect(wusheng(r,0,r.sequence,id,null)).toBe(true);
  expect(r.events.some(e=>e.type==="respond" && e.as==="杀")).toBe(true);
});

test("[msgs-3256-classic-sk-3259] 咆哮 extra elemental Slash still obeys range",()=>{
  const {g,first}=granted(),id=take(g,"火杀");
  g.turn.attacks=1;
  g.players[0].hand.push(id);
  expect(paoxiao(g,0,g.sequence,first,1)).toBe(false);
  expect(paoxiao(g,0,g.sequence,id,2)).toBe(false);
  expect(paoxiao(g,0,g.sequence,id,1)).toBe(true);
  expect(g.resolving.includes(id)).toBe(true);
  expect(origins(g).at(-1)?.skillId).toBe("sk-3259");
});

test("[msgs-2741-classic-sk-2751] 当先 inserts one play above prepare, reset at transition",()=>{
  const g=setup(liao);
  g.prompt=null;
  g.stack=[];
  g.turn.number++;
  g.turn.phase="prepare";
  emit(g,{type:"turn",actor:0});
  for(const phase of ["end","discard","play","draw","judge","prepare"] as const)
    g.stack.push({kind:"phase",phase});
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(dangxian(t,1,t.sequence)).toBe(false);
    expect(dangxian(t,0,t.sequence-1)).toBe(false);
    t.players[0].faceDown=true;
    expect(dangxian(t,0,t.sequence)).toBe(false);
    t.players[0].faceDown=false;
    expect(dangxian(t,0,t.sequence)).toBe(true);
    expect(dangxian(t,0,t.sequence)).toBe(false);
    expect(t.stack.pop()).toEqual({kind:"phase",phase:"play"});
    expect(t.stack.at(-1)).toEqual({kind:"phase",phase:"prepare"});
    expect(closeDangxian(t)).toBe(false);
    t.turn.phase="play";
    t.turn.attacks=1;
    t.turn.wine=true;
    expect(closeDangxian(t)).toBe(true);
    expect(t.turn.attacks).toBe(0);
    expect(t.turn.wine).toBe(true);
    expect(closeDangxian(t)).toBe(false);
    expect(origins(t)[0].skillId).toBe("sk-2751");
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

test("[msgs-2741-classic-sk-2753] 伏枥 heals to living faction count from negative HP before flip",()=>{
  const g=setup(liao);
  expect(fuli(g,0,g.sequence,true)).toBe(false);
  hit(g,1,5);
  expect(g.players[0].hp).toBe(-1);
  const copy=replay(g);
  for(const t of [g,copy]){
    expect(fuli(t,0,t.sequence-1,true)).toBe(false);
    expect(fuli(t,1,t.sequence,true)).toBe(false);
    expect(fuli(t,0,t.sequence,true)).toBe(true);
    expect(t.players[0].hp).toBe(3);
    expect(t.players[0].life).toBe("alive");
    expect(t.players[0].faceDown).toBe(true);
    expect(t.stack.some(e=>e.kind==="rescue" && e.target===0)).toBe(false);
    expect(t.events.slice(-2).map(e=>e.type)).toEqual(["heal","flip"]);
    hit(t,1,3);
    expect(fuli(t,0,t.sequence,true)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

test("[msgs-2741-classic-sk-2753] 伏枥 decline keeps rescue; cap and face-up recovery",()=>{
  const g=setup(liao);
  hit(g,1,4);
  expect(fuli(g,0,g.sequence,false)).toBe(false);
  expect(fuli(g,0,g.sequence,true)).toBe(false);
  expect(origins(g)).toEqual([]);
  expect(g.stack.some(e=>e.kind==="rescue" && e.target===0)).toBe(true);
  heal(g,g.players[0],1);
  g.players[0].maxHp=2;
  g.players[0].faceDown=true;
  hit(g,1,1);
  expect(fuli(g,0,g.sequence,true)).toBe(true);
  expect(g.players[0].hp).toBe(2);
  expect(g.players[0].faceDown).toBe(false);
});
