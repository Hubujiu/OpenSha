import {test,expect} from "nsh/test";
import {bench} from "./lab.ts";
import {equip,take} from "./position.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {hit} from "../engine/weapons.ts";
import {damage} from "../engine/damage.ts";
import {bindStage} from "../engine/abilities/h1-05.ts";
import {baiWuChang,baiLevy,offerRequisition,answerRequisition,saveRequisition,restoreRequisition,drunkenSlash} from "../engine/abilities/msgs-16328.ts";

const binding={matchId:"bai-private",scenarioRevision:"expel-3.1",owner:0,stage:3,mode:"驱鬼逐邪",
  revision:36403,versionKey:"msgs-16328-classic",cursor:8};
function scene(bound=true){
  const g=bench(["张飞","赵云","吕布","马超"],[[],["杀","闪","桃"],["桃"],[]]);
  g.players[0].hp=g.players[0].maxHp=baiWuChang.hp;
  g.turn.phase="end";g.prompt=null;
  if(bound)expect(bindStage(g,binding)).toBe(true);
  emit(g,{type:"phase",actor:0,phase:"end"});
  return g;
}
function open(){
  const g=scene(),levy=baiLevy(g,binding,g.sequence)!;
  const w=offerRequisition(g,binding,levy)!;
  return {g,w,levy,raw:saveRequisition(g,binding,w)!};
}

test("[msgs-16328-classic-sk-16319] 暴敛 only on the bound stage and actual end event, no private draw IDs",()=>{
  const g=scene(false),seq=g.sequence;
  expect(baiLevy(g,binding,seq)).toBe(undefined);
  expect(bindStage(g,binding)).toBe(true);
  const saved=JSON.stringify(g);
  for(const change of [{owner:1},{versionKey:"msgs-16315-classic"},{stage:2},{mode:"身份"},{revision:36386}]){
    expect(baiLevy(g,{...binding,...change},seq)).toBe(undefined);
  }
  expect(baiLevy(g,binding,seq-1)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(saved);
  baiLevy(g,binding,seq);
  expect(g.players[0].hand.length).toBe(2);
  expect(g.events.filter(e=>e.seq>seq).map(e=>e.type)).toEqual(["skill","draw"]);
  expect(g.events.some(e=>e.seq>seq && "card" in e)).toBe(false);
  expect(baiLevy(g,binding,g.sequence)).toBe(undefined);
  const other=scene(false);
  expect(bindStage(other,{...binding,versionKey:"msgs-16351-classic",revision:36439})).toBe(true);
  expect(baiLevy(other,{...binding,versionKey:"msgs-16351-classic",revision:36439},other.sequence)).toBe(undefined);
});

test("[msgs-16328-classic-sk-16329] 强征 deterministic blind take from all eligible hands, no equipment or audience leaks",()=>{
  const {g,w,raw}=open(),seq=g.sequence;
  equip(g,3,"八卦阵");
  const armor=g.players[3].equipment.armor;
  const copy=JSON.parse(JSON.stringify(g)),restored=restoreRequisition(copy,binding,raw)!;
  expect(saveRequisition(copy,binding,restored)).toBe(raw);
  expect(raw.includes("hand")).toBe(false);
  expect(raw.includes("cards")).toBe(false);
  expect(answerRequisition(g,binding,w,0,seq,true)).toBe("taken");
  expect(answerRequisition(copy,binding,restored,0,seq,true)).toBe("taken");
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  expect(g.players.map(p=>p.hand.length)).toEqual([4,2,0,0]);
  expect(g.players[3].equipment.armor).toBe(armor);
  const observer=perspective(g,3);
  expect("hand" in observer.players[0]).toBe(false);
  expect(JSON.stringify(observer).includes(binding.matchId)).toBe(false);
  const events=observer.events.filter(e=>e.seq>seq);
  expect(events.map(e=>e.type)).toEqual(["skill","take","take"]);
  expect(events.every(e=>e.type!=="take" || (e.card===null && e.obtain))).toBe(true);
  expect(JSON.parse(JSON.stringify(events[0])).origin.skillId).toBe("sk-16329");
  expect(offerRequisition(g,binding,w.levy)).toBe(undefined);
  expect(restoreRequisition(g,binding,raw)).toBe(undefined);
});

test("[msgs-16328-classic-sk-16329] 强征 decline closes without RNG, stale and forged answers rejected",()=>{
  const {g,w,raw}=open(),seq=g.sequence,saved=JSON.stringify(g);
  expect(answerRequisition(g,binding,w,1,seq,true)).toBe(undefined);
  expect(answerRequisition(g,binding,w,0,seq-1,true)).toBe(undefined);
  expect(answerRequisition(g,binding,w,0,seq,false)).toBe("declined");
  expect(answerRequisition(g,binding,w,0,seq,true)).toBe(undefined);
  expect(saveRequisition(g,binding,w)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(saved);
  for(const patch of [{cursor:9},{matchId:"other"},{scenarioRevision:"changed"},{owner:2}]){
    expect(restoreRequisition(g,{...binding,...patch},raw)).toBe(undefined);
  }
  for(const bad of ["{","null",raw.replace('"depth":','"wrong":'),raw.replace('"closed":false','"closed":true')])
    expect(restoreRequisition(g,binding,bad)).toBe(undefined);
  const altered=JSON.parse(JSON.stringify(g));
  const skill=altered.events.find((e:{seq:number})=>e.seq===w.levy.phaseSeq+1);
  for(const field of ["skillId","versionKey","sourceId","branchId"]){
    const old=skill.origin[field];
    skill.origin[field]="wrong";
    expect(restoreRequisition(altered,binding,raw)).toBe(undefined);
    skill.origin[field]=old;
  }
  g.turn.number++;
  expect(restoreRequisition(g,binding,raw)).toBe(undefined);
});

test("[msgs-16328-classic-sk-16331] 醉酒 matches real direct Slash payment, not duel, invasion, spread or a different owner",()=>{
  const g=scene(),card=take(g,"火杀"),u={actor:0,target:1,card};
  hit(g,{kind:"attack",source:0,target:1,card,damage:1,nature:"fire"});
  const d=g.stack.pop(),seq=g.sequence;
  if(d?.kind!=="damage")throw Error("missing hit");
  const saved=JSON.stringify(g);
  for(const patch of [{source:2},{slash:false},{propagated:true},{target:3},{invasion:true},{damage:0},{materials:[]}]){
    expect(drunkenSlash(g,binding,seq,u,{...d,...patch})).toBe(false);
  }
  expect(drunkenSlash(g,binding,seq,{...u,as:"决斗"},d)).toBe(false);
  expect(drunkenSlash(g,binding,seq,{...u,actor:3},d)).toBe(false);
  expect(drunkenSlash(g,{...binding,stage:2},seq,u,d)).toBe(false);
  expect(JSON.stringify(g)).toBe(saved);
  expect(drunkenSlash(g,binding,seq,u,d)).toBe(true);
  expect(drunkenSlash(g,binding,seq,u,d)).toBe(false);
  expect(d.damage).toBe(2);
  const hp=g.players[1].hp;
  damage(g,d);
  expect(g.players[1].hp).toBe(hp-2);
});

test("[msgs-16328-classic-sk-16329] 强征 no offer when all other hands are empty",()=>{
  const g=scene();
  for(const p of g.players.slice(1))g.drawPile.push(...p.hand.splice(0));
  equip(g,2,"八卦阵");
  const a=baiLevy(g,binding,g.sequence)!;
  expect(offerRequisition(g,binding,a)).toBe(undefined);
  expect(g.players[0].hand.length).toBe(2);
});
test("[msgs-16328-classic-sk-16331] 醉酒 converted Slash uses the effective face",()=>{
  const g=scene(),card=take(g,"桃"),u={actor:0,target:1,card,as:"杀"};
  hit(g,{kind:"attack",source:0,target:1,card,as:"杀",damage:1,nature:"normal"});
  const d=g.stack.pop(),seq=g.sequence;
  if(d?.kind!=="damage")throw Error("missing converted hit");
  expect(drunkenSlash(g,binding,seq,{...u,as:undefined},d)).toBe(false);
  expect(drunkenSlash(g,binding,seq,u,d)).toBe(true);
  expect(d.damage).toBe(2);
});
