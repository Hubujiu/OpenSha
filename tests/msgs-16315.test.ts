import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {equip,take} from "./position.ts";
import {emit} from "../engine/zones.ts";
import {damage} from "../engine/damage.ts";
import {niuTou,levy,executionWindow,saveExecution,restoreExecution,executeNiu,manJia,vineImmune,vineDamage,commitVineDamage} from "../engine/abilities/msgs-16315.ts";

const boss={versionKey:niuTou.versionKey,mode:"驱鬼逐邪",stage:2,owner:0,
  revision:36386,cursor:11,matchId:"trial-2",scenarioRevision:"stage-2.1"};
function scene(){
  const g=bench(["张飞","赵云","吕布","马超"]);
  g.players[0].maxHp=7;g.players[0].hp=4;
  g.players[1].hp=4;
  g.players[2].hp=3;
  g.players[3].maxHp=5;g.players[3].hp=5;
  g.turn.phase="end";g.prompt=null;
  emit(g,{type:"phase",actor:0,phase:"end"});
  return g;
}
test("[msgs-16315-classic-sk-16318] 暴敛 stage, exact owner and committed end only; two hidden draws",()=>{
  const g=scene(),seq=g.sequence,before=JSON.stringify(g);
  for(const b of [{...boss,versionKey:"msgs-16315-alt"},{...boss,stage:1},{...boss,mode:"身份"},{...boss,owner:1}])
    expect(levy(g,b,seq)).toBe(undefined);
  expect(levy(g,boss,seq-1)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const left=g.drawPile.length;
  const a=levy(g,boss,seq)!;
  expect(a.phaseSeq).toBe(seq);
  expect(g.players[0].hand.length).toBe(2);
  expect(g.drawPile.length).toBe(left-2);
  expect(g.events.filter(e=>e.seq>seq).map(e=>e.type)).toEqual(["skill","draw"]);
  expect(g.events.some(e=>e.seq>seq && "card" in e)).toBe(false);
  expect(levy(g,boss,g.sequence)).toBe(undefined);
  const skipped=scene();
  emit(skipped,{type:"skip",actor:0,phase:"end"});
  expect(levy(skipped,boss,skipped.sequence)).toBe(undefined);
});
test("[msgs-16315-classic-sk-16321] 枭首 restores private choice, rejects tampering, pays three ordinary damage",()=>{
  const g=scene(),a=levy(g,boss,g.sequence)!;
  const w=executionWindow(g,boss,a)!,raw=saveExecution(g,boss,w)!;
  expect(w.targets).toEqual([1,3]);
  expect(raw.includes("hand")).toBe(false);
  expect(raw.includes("drawPile")).toBe(false);
  const fake=(patch:object)=>JSON.stringify({...JSON.parse(raw),state:{...w,...patch}});
  for(const bad of ["{","null",fake({targets:[2]}),fake({actor:1}),
    fake({depth:999}),fake({seq:0}),fake({revision:-1}),
    fake({hand:g.players[0].hand})])expect(restoreExecution(g,boss,bad)).toBe(undefined);
  for(const b of [{...boss,cursor:12},{...boss,matchId:"other"},{...boss,scenarioRevision:"moved"}])
    expect(restoreExecution(g,b,raw)).toBe(undefined);
  const copy=JSON.parse(JSON.stringify(g)),restored=restoreExecution(copy,boss,raw)!;
  expect(saveExecution(copy,boss,restored)).toBe(raw);
  const run=(x:typeof g,menu:typeof w)=>{
    expect(executeNiu(x,boss,menu,0,x.sequence,1)).toBe("damage");
    const hit=x.stack.pop();
    if(hit?.kind!=="damage")throw Error("missing damage");
    expect(hit).toEqual({kind:"damage",source:0,target:1,damage:3,nature:"normal",spread:false});
    damage(x,hit);
    expect(x.players[1].hp).toBe(1);
    expect(saveExecution(x,boss,menu)).toBe(undefined);
    expect(restoreExecution(x,boss,raw)).toBe(undefined);
  };
  run(g,w);run(copy,restored);
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-16315-classic-sk-16321] 枭首 rejects stale, lower HP, wrong player and cancellation reuse",()=>{
  const g=scene(),w=executionWindow(g,boss,levy(g,boss,g.sequence)!)!,before=JSON.stringify(g);
  for(const t of [0,2,5])expect(executeNiu(g,boss,w,0,g.sequence,t)).toBe(undefined);
  expect(executeNiu(g,boss,w,1,g.sequence,3)).toBe(undefined);
  expect(executeNiu(g,boss,w,0,g.sequence-1,3)).toBe(undefined);
  g.players[1].hp=3;
  expect(executeNiu(g,boss,w,0,g.sequence,1)).toBe(undefined);
  g.players[1].hp=4;
  expect(executeNiu(g,boss,w,0,g.sequence,null)).toBe("declined");
  expect(executeNiu(g,boss,w,0,g.sequence,3)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const h=scene(),menu=executionWindow(h,boss,levy(h,boss,h.sequence)!)!;
  const snapshot=saveExecution(h,boss,menu)!;
  h.turn.number++;
  expect(restoreExecution(h,boss,snapshot)).toBe(undefined);
});
test("[msgs-16315-classic-sk-16320] 蛮甲 virtual Vine, normal attacks and invasions only, armor bypass",()=>{
  const g=scene();
  expect(manJia(g,boss)).toBe(true);
  for(const name of ["杀","南蛮入侵","万箭齐发","火杀","雷杀","决斗"]){
    const card=take(g,name);
    expect(vineImmune(g,boss,{actor:1,target:0,card})).toBe(["杀","南蛮入侵","万箭齐发"].includes(name));
  }
  const fire={target:0,nature:"fire"} as const;
  const seq=g.sequence;
  expect(vineDamage(g,boss,fire,2)).toBe(3);
  expect(g.sequence).toBe(seq);
  const hit={...fire,kind:"damage",source:1,damage:2,spread:false} as const;
  expect(commitVineDamage(g,boss,seq,hit,2)).toBe(3);
  expect(commitVineDamage(g,boss,seq,hit,2)).toBe(undefined);
  expect(JSON.parse(JSON.stringify(g.events[g.events.length-1])).origin).toEqual({
    versionKey:boss.versionKey,skillId:"sk-16320",sourceId:"printed",branchId:"fire",
  });
  expect(vineDamage(g,boss,fire,0)).toBe(0);
  expect(vineDamage(g,boss,{...fire,ignoreArmor:true},1)).toBe(1);
  expect(vineDamage(g,boss,{...fire,nature:"thunder"},1)).toBe(1);
  equip(g,1,"青釭剑");
  expect(vineImmune(g,boss,{actor:1,target:0,card:take(g,"杀")})).toBe(false);
  g.players[0].breaches=[0];
  expect(manJia(g,boss)).toBe(false);
  delete g.players[0].breaches;
  expect(g.players[0].equipment.armor).toBe(undefined);
  equip(g,0,"八卦阵");
  expect(manJia(g,boss)).toBe(false);
  expect(vineDamage(g,boss,fire,1)).toBe(1);
});
test("[msgs-16315-classic-sk-16318] 暴敛 exact printed origin is required for 枭首 continuation",()=>{
  const g=scene(),a=levy(g,boss,g.sequence)!;
  const raw=saveExecution(g,boss,executionWindow(g,boss,a)!)!;
  for(const patch of [{versionKey:"msgs-16342-classic"},{skillId:"sk-16320"},{sourceId:"equipment"},{branchId:"fire"},null]){
    const copy=JSON.parse(JSON.stringify(g));
    const e=copy.events.find((row:{seq:number})=>row.seq===a.phaseSeq+1);
    if(patch)Object.assign(e.origin,patch);else delete e.origin;
    expect(executionWindow(copy,boss,a)).toBe(undefined);
    expect(restoreExecution(copy,boss,raw)).toBe(undefined);
  }
});
