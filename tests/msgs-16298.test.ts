import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {equip,take} from "./position.ts";
import {damage,heal,lose} from "../engine/damage.ts";
import {fall} from "../engine/identity.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {bindStage} from "../engine/abilities/h1-07.ts";
import {answerSpirit,restoreSpirit,saveSpirit,spiritWindow,chi,landslide} from "../engine/abilities/msgs-16298.ts";

const b={versionKey:"msgs-16298-classic",stage:1,mode:"驱鬼逐邪",owner:0,revision:36388,
  matchId:"trial-chi",scenarioRevision:"ghost-stage-1",cursor:7};
function trial(bind=true){
  const g=bench(["张飞","赵云","吕布","马超"],[[],["杀","闪"],["闪"],[]]);
  g.players[0].maxHp=g.players[0].hp=chi.hp;
  g.turn.phase="end";g.prompt=null;
  if(bind)expect(bindStage(g,b)).toBe(true);
  emit(g,{type:"phase",actor:0,phase:"end"});
  return g;
}

test("[msgs-16298-classic-sk-16300] 地动 only the bound first-stage end phase, exact actor, no skipped turn",()=>{
  const g=trial(false);
  expect(spiritWindow(g,b)).toBe(undefined);
  const other={...b,versionKey:"msgs-16332-classic",revision:36407,stage:3};
  expect(bindStage(g,other)).toBe(true);
  expect(spiritWindow(g,other)).toBe(undefined);
  const normal=trial();
  for(const patch of [{stage:2},{mode:"身份"},{owner:1},{revision:36390}])
    expect(spiritWindow(normal,{...b,...patch})).toBe(undefined);
  normal.players[0].concealed=true;
  expect(spiritWindow(normal,b)).toBe(undefined);
  normal.players[0].concealed=false;
  emit(normal,{type:"skip",actor:0,phase:"end"});
  expect(spiritWindow(normal,b)).toBe(undefined);
});
test("[msgs-16298-classic-sk-16300] 地动 private restore, forged targets and stale cursor, effective flip",()=>{
  const g=trial(),w=spiritWindow(g,b)!,raw=saveSpirit(g,b,w)!;
  expect(w.targets).toEqual([1,2,3]);
  expect(raw.includes("hand")).toBe(false);
  expect(JSON.stringify(perspective(g,1)).includes(b.matchId)).toBe(false);
  const wrong=JSON.parse(raw);
  wrong.state.targets=[0];
  expect(restoreSpirit(g,b,JSON.stringify(wrong))).toBe(undefined);
  expect(restoreSpirit(g,b,"{")).toBe(undefined);
  for(const patch of [{cursor:8},{matchId:"another"},{scenarioRevision:"later"}])
    expect(restoreSpirit(g,{...b,...patch},raw)).toBe(undefined);
  const copy=JSON.parse(JSON.stringify(g)),restored=restoreSpirit(copy,b,raw)!;
  const run=(x:typeof g,window:typeof w)=>{
    expect(answerSpirit(x,b,window,0,1)).toBe("resolved");
    expect(answerSpirit(x,b,window,0,2)).toBe(false);
    expect(restoreSpirit(x,b,raw)).toBe(undefined);
    expect(x.players[1].faceDown).toBe(true);
    expect(x.events.at(-1)?.type).toBe("flip");
  };
  run(g,w);run(copy,restored);
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-16298-classic-sk-16300] 地动 optional choice rejects self, wrong seat and reused decline",()=>{
  const g=trial(),w=spiritWindow(g,b)!,saved=JSON.stringify(perspective(g,1)),raw=saveSpirit(g,b,w)!;
  expect(answerSpirit(g,b,w,1,2)).toBe(false);
  expect(answerSpirit(g,b,w,0,0)).toBe(false);
  expect(answerSpirit(g,b,w,0,99)).toBe(false);
  expect(answerSpirit(g,b,w,0,null)).toBe("declined");
  expect(saveSpirit(g,b,w)).toBe(undefined);
  expect(answerSpirit(g,b,w,0,1)).toBe(false);
  expect(JSON.stringify(perspective(g,1))).toBe(saved);
  expect(spiritWindow(g,b)).toBe(undefined);
  expect(restoreSpirit(g,b,raw)).toBe(undefined);
});

test("[msgs-16298-classic-sk-16300] 地动 flips a face-down player back and rejects a skipped end",()=>{
  const g=trial();
  g.players[2].faceDown=true;
  g.turn.skipped.push("end");
  expect(spiritWindow(g,b)).toBe(undefined);
  g.turn.skipped.pop();
  const w=spiritWindow(g,b)!;
  g.players[1].life="dead";
  expect(answerSpirit(g,b,w,0,2)).toBe(false);
  expect(answerSpirit(g,b,spiritWindow(g,b)!,0,2)).toBe("resolved");
  expect(g.players[2].faceDown).toBe(false);
});

function fatal(){
  const g=trial();
  equip(g,1,"八卦阵");
  equip(g,1,"诸葛连弩");
  equip(g,3,"青龙偃月刀");
  g.players[1].delays.push({card:take(g,"乐不思蜀"),source:2});
  damage(g,{kind:"damage",damage:5,source:1,target:0,nature:"normal",spread:false});
  return g;
}
test("[msgs-16298-classic-sk-16302] 山崩 exhausts all other equipment, replay preserves judgment and hands",()=>{
  const g=fatal();
  const hands=g.players.map(p=>p.hand.slice());
  expect(g.players[0].life).toBe("dying");
  expect(landslide(g,b,g.sequence)).toBe(undefined);
  fall(g,g.players[0],1);
  const copy=JSON.parse(JSON.stringify(g)),seq=g.sequence;
  for(const x of [g,copy]){
    expect(landslide(x,b,seq-1)).toBe(undefined);
    expect(landslide(x,{...b,stage:2},seq)).toBe(undefined);
    expect(landslide(x,b,seq)).toEqual({count:3,targets:[1,3]});
    expect(landslide(x,b,x.sequence)).toBe(undefined);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  expect(g.players.map(p=>p.hand)).toEqual(hands);
  expect(g.players.map(p=>p.equipment)).toEqual([{},{},{},{}]);
  expect(g.players[1].delays.length).toBe(1);
  expect(g.events.filter(e=>e.seq>seq && e.type==="discard").length).toBe(3);
  const event=g.events.find(e=>e.seq===seq+1);
  expect(JSON.parse(JSON.stringify(event)).origin).toEqual({
    versionKey:chi.versionKey,sourceId:"printed",skillId:"sk-16302",branchId:"base",
  });
});
test("[msgs-16298-classic-sk-16302] 山崩 fires on sourceless HP loss, no fabricated death or empty loss",()=>{
  const rescue=fatal();
  heal(rescue,rescue.players[0],1);
  emit(rescue,{type:"death",actor:0});
  expect(landslide(rescue,b,rescue.sequence)).toBe(undefined);
  for(const armed of [true,false]){
    const g=trial();
    if(armed)equip(g,2,"八卦阵");
    lose(g,{kind:"loseHp",target:0,amount:5});
    fall(g,g.players[0],null);
    expect(landslide(g,b,g.sequence)).toEqual(armed?{count:1,targets:[2]}:undefined);
  }
  const g=fatal();
  fall(g,g.players[0],1);
  g.ticks.pop();
  expect(landslide(g,b,g.sequence)).toBe(undefined);
});
