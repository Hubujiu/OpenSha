import {expect,test} from "nsh/test";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {newMatch} from "../engine/index.ts";
import {guan,zhengrong,hongju,qingce,tallyHonor,honorTargets,honorCard,awaken,exchangeHonor,clearHonor} from "../engine/abilities/guan-binding.ts";

const mode=pilotIdentity(5,guan);
const own={versionKey:guan,skills:[zhengrong.key,hongju.key],mode:"identity",owner:4,actor:4,phase:"play",alive:true,revealed:true,revision:8};
test("毌丘俭 · 仅标准五人身份和准确修订",()=>{
  expect(()=>pilotIdentity(6,guan)).toThrow();
  expect(()=>pilotIdentity(5,guan,"{}")).toThrow();
  const config=mode.identity!,list=config.generals;
  expect(()=>newMatch({...mode,id:"identity-pilot-1-5-msgs-1556-classic"},0)).toThrow();
  const other=pilotIdentity(5,"msgs-1556-classic").identity!.generals.at(-1)!;
  expect(()=>newMatch({...mode,identity:{...config,generals:[other,...list.slice(1)]}},0)).toThrow();
  for(const patch of [{revision:26746},{name:"毋丘俭"},{skills:[zhengrong.key,qingce.key]}]){
    const wrong={...list.at(-1)!,...patch};
    expect(()=>newMatch({...mode,identity:{...config,generals:[...list.slice(0,-1),wrong]}},0)).toThrow();
  }
});
test("征荣 · 多目标仅计一次，不计自己或回合外，锁定选择排除空位和死者",()=>{
  const t={seat:1,alive:true,hand:[1],equipment:[2],delays:[3]};
  expect(tallyHonor(own,0,[4,2,1])).toEqual({count:1,grant:false});
  expect(tallyHonor(own,1,[1])).toEqual({count:2,grant:true});
  expect(tallyHonor(own,1,[4]).count).toBe(1);
  for(const patch of [{actor:1},{mode:"other"},{phase:"end"},{versionKey:"msgs-3101-classic"},{revealed:false}])
    expect(tallyHonor({...own,...patch},1,[1]).count).toBe(1);
  expect(honorTargets(own,[t,{...t,seat:4},{...t,alive:false},{...t,hand:[],equipment:[]}])).toEqual([1]);
  expect([0,1,2].map(i=>honorCard(own,t,i))).toEqual([1,2,null]);
});
test("[sk-3122] [sk-3123] 鸿举 · 有阵亡且三荣才觉醒，等量不重复；清侧须已授权和合法场上牌",()=>{
  const ready={...own,phase:"prepare"},fields=[1,2,3],target={seat:2,alive:true,hand:[7],equipment:[8],delays:[9]};
  expect(awaken(ready,fields,1,false)).toBe(3);
  expect(awaken(ready,fields,0,false)).toBe(0);
  expect(awaken(ready,fields,1,true)).toBe(0);
  expect(awaken(ready,[1,2],1,false)).toBe(0);
  expect(awaken(own,fields,1,false)).toBe(0);
  expect(exchangeHonor(fields,[4,5],[4,5],[1])).toBe(null);
  expect(exchangeHonor(fields,[4,5],[4,4],[1,2])).toBe(null);
  const active={...own,skills:[...own.skills,qingce.key]};
  expect(clearHonor(own,fields,true,1,target,8,8)).toBe(false);
  expect(clearHonor(active,fields,false,1,target,8,8)).toBe(false);
  expect(clearHonor(active,fields,true,1,target,8,7)).toBe(false);
  expect([7,8,9].map(c=>clearHonor(active,fields,true,1,target,c,8))).toEqual([false,true,true]);
});
