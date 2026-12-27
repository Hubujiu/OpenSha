import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {equip,take} from "./position.ts";
import {damage,heal,lose} from "../engine/damage.ts";
import {fall} from "../engine/identity.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {bindStage} from "../engine/abilities/h1-06.ts";
import {answerSpirit,restoreSpirit,saveSpirit,spiritWindow,wang,weeping} from "../engine/abilities/msgs-16307.ts";

const b={versionKey:"msgs-16307-classic",stage:1,mode:"驱鬼逐邪",owner:0,revision:36389,
  matchId:"trial-wang",scenarioRevision:"ghost-stage-1",cursor:7};
function trial(bind=true){
  const g=bench(["张飞","赵云","吕布","马超"],[[],["杀","闪"],["闪"],[]]);
  g.players[0].maxHp=g.players[0].hp=wang.hp;
  g.turn.phase="prepare";g.prompt=null;
  if(bind)expect(bindStage(g,b)).toBe(true);
  emit(g,{type:"phase",actor:0,phase:"prepare"});
  return g;
}

test("[msgs-16307-classic-sk-16308] 落雷 only the bound first-stage prepare phase, exact actor, no skipped turn",()=>{
  const g=trial(false);
  expect(spiritWindow(g,b)).toBe(undefined);
  const other={...b,versionKey:"msgs-16311-classic",revision:36390};
  expect(bindStage(g,other)).toBe(true);
  expect(spiritWindow(g,other)).toBe(undefined);
  const normal=trial();
  for(const patch of [{stage:2},{mode:"身份"},{owner:1},{revision:36390}])
    expect(spiritWindow(normal,{...b,...patch})).toBe(undefined);
  normal.players[0].concealed=true;
  expect(spiritWindow(normal,b)).toBe(undefined);
  normal.players[0].concealed=false;
  emit(normal,{type:"skip",actor:0,phase:"prepare"});
  expect(spiritWindow(normal,b)).toBe(undefined);
});
test("[msgs-16307-classic-sk-16308] 落雷 private restore, forged targets and stale cursor, effective thunder damage",()=>{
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
    const hit=x.stack.pop();
    if(hit?.kind!=="damage")throw Error("missing lightning");
    expect(hit).toEqual({kind:"damage",source:0,target:1,damage:1,nature:"thunder",spread:true});
    const hp=x.players[1].hp;
    damage(x,hit);
    expect(x.players[1].hp).toBe(hp-1);
  };
  run(g,w);run(copy,restored);
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-16307-classic-sk-16308] 落雷 optional experiment rejects self, wrong seat and reused decline",()=>{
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

function fatal(source:number|null=1){
  const g=trial();
  equip(g,1,"八卦阵");
  g.players[1].delays.push({card:take(g,"乐不思蜀"),source:2});
  damage(g,{kind:"damage",damage:5,source,target:0,nature:"normal",spread:false});
  return g;
}
test("[msgs-16307-classic-sk-16310] 挥泪 real death debits only the source, replay preserves judgment and bystanders",()=>{
  const g=fatal();
  expect(g.players[0].life).toBe("dying");
  expect(weeping(g,b,g.sequence)).toBe(undefined);
  fall(g,g.players[0],1);
  const copy=JSON.parse(JSON.stringify(g)),seq=g.sequence;
  for(const x of [g,copy]){
    expect(weeping(x,b,seq-1)).toBe(undefined);
    expect(weeping(x,b,seq)).toEqual({source:1,count:3});
    expect(weeping(x,b,x.sequence)).toBe(undefined);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  expect(g.players[1].hand).toEqual([]);
  expect(g.players[1].equipment).toEqual({});
  expect(g.players[1].delays.length).toBe(1);
  expect(g.players[2].hand.length).toBe(1);
  expect(g.events.filter(e=>e.seq>seq && e.type==="discard").length).toBe(3);
  const event=g.events.find(e=>e.seq===seq+1);
  expect(JSON.parse(JSON.stringify(event)).origin).toEqual({
    versionKey:wang.versionKey,sourceId:"printed",skillId:"sk-16310",branchId:"base",
  });
});
test("[msgs-16307-classic-sk-16310] 挥泪 no damage source, rescue, forged public death and mismatched credit fail closed",()=>{
  const rescue=fatal();
  heal(rescue,rescue.players[0],1);
  emit(rescue,{type:"death",actor:0});
  expect(weeping(rescue,b,rescue.sequence)).toBe(undefined);
  const lost=trial();
  lose(lost,{kind:"loseHp",target:0,amount:5});
  fall(lost,lost.players[0],null);
  expect(weeping(lost,b,lost.sequence)).toBe(undefined);
  for(const source of [null,2]){
    const g=fatal();
    fall(g,g.players[0],source);
    const saved=JSON.stringify(g);
    expect(weeping(g,b,g.sequence)).toBe(undefined);
    expect(JSON.stringify(g)).toBe(saved);
  }
  const g=fatal();
  fall(g,g.players[0],1);
  g.ticks.pop();
  expect(weeping(g,b,g.sequence)).toBe(undefined);
});
