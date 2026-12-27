import { expect,test } from "nsh/test";
import { beforeKuanggu,kuangguAddress,kuangguPoint,recordKuanggu,weiYan } from "../engine/abilities/msgs-1893.ts";
import type { KuangguState } from "../engine/abilities/msgs-1893.ts";
import { damage,lose } from "../engine/damage.ts";
import { distance } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { rule } from "../engine/vm.ts";
import { setup } from "./position.ts";

const state=():KuangguState=>({versionKey:"msgs-1893-classic",owner:0,hits:[]});
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));

test("[msgs-1893-classic/sk-1894] 狂骨 uses the distance immediately before HP loss in both directions",()=>{
  for(const near of [true,false]){
    const g=setup([],[{id:18940,title:"受伤改距",point:"@distance",bindTo:"actor",
      requireAll:[{hpAtMost:{who:"target",n:3}}],replace:{fix:{n:near?2:1}}}]);
    const s=state(),target=near?1:2;
    g.players[0].hp=1;
    expect(distance(g,0,target)).toBe(near?1:2);
    expect(beforeKuanggu(g,s,0,target)).toBe(true);
    damage(g,{kind:"damage",source:0,target,damage:1,nature:"normal",spread:false});
    expect(distance(g,0,target)).toBe(near?2:1);
    expect(recordKuanggu(g,s)).toBe(near);
    kuangguPoint(g,s,g.sequence,1);
    expect(g.players[0].hp).toBe(near?2:1);
  }
});

test("[msgs-1893-classic/sk-1894] 狂骨 restores once per point, resumes mid-hit and never draws",()=>{
  const g=setup([["杀"],["闪"]]),s=state(),start=g.events.length;
  g.players[0].hp=1;
  const hand=g.players[0].hand.slice(),prompt=clone(g.prompt);
  expect(Object.keys(weiYan.skills)).toEqual(["sk-1894"]);
  beforeKuanggu(g,s,0,1);
  damage(g,{kind:"damage",source:0,target:1,damage:2,nature:"normal",spread:false});
  expect(recordKuanggu(g,s)).toBe(true);
  const seq=g.sequence;
  expect(kuangguPoint(g,s,seq,2)).toBe(undefined);
  expect(kuangguPoint(g,s,seq,1)).toEqual(kuangguAddress);
  expect(g.players[0].hp).toBe(2);
  const saved=clone({g,s});
  for(const current of [{g,s},saved]){
    expect(kuangguPoint(current.g,current.s,seq,1)).toBe(undefined);
    expect(kuangguPoint(current.g,current.s,seq,2)).toEqual({
      versionKey:"msgs-1893-classic",sourceId:"printed",skillId:"sk-1894",kind:"skill",branchId:"base"});
    expect(kuangguPoint(current.g,current.s,seq,2)).toBe(undefined);
    expect(current.g.players[0].hp).toBe(3);
    expect(current.g.players[0].hand).toEqual(hand);
    expect(current.g.prompt).toEqual(prompt);
    expect(current.g.events.slice(start).map(e=>e.type)).toEqual(["damage","heal","heal"]);
    expect(current.s.hits).toEqual([]);
  }
});

test("[msgs-1893-classic/sk-1894] 狂骨 prevention, no source, HP loss, stale, hidden and cancelled snapshots",()=>{
  const g=setup([["桃"]]),s=state();
  g.players[0].hp=1;
  const before=perspective(g,2);
  expect(beforeKuanggu(g,{...s,versionKey:"msgs-1893-other"},0,1)).toBe(false);
  expect(beforeKuanggu(g,s,null,1)).toBe(false);
  expect(beforeKuanggu(g,s,2,1)).toBe(false);
  g.players[0].concealed=true;
  expect(beforeKuanggu(g,s,0,1)).toBe(false);
  delete g.players[0].concealed;
  beforeKuanggu(g,s,0,1);
  expect(perspective(g,2)).toEqual(before);
  expect(recordKuanggu(g,s)).toBe(false);
  expect(perspective(g,2)).toEqual(before);
  beforeKuanggu(g,s,0,1);
  lose(g,{kind:"loseHp",target:1,amount:1});
  expect(recordKuanggu(g,s)).toBe(false);
  g.players[1].shield=1;
  const hit={kind:"damage",source:0,target:1,damage:1,nature:"normal",spread:false} as const;
  beforeKuanggu(g,s,0,1);
  damage(g,hit);
  expect(recordKuanggu(g,s)).toBe(false);
  beforeKuanggu(g,s,0,1);
  damage(g,hit);
  g.revision++;
  expect(recordKuanggu(g,s)).toBe(false);
  expect(s.hits).toEqual([]);
  expect(g.players[0].hp).toBe(1);
});

test("[msgs-1893-classic/sk-1894] 狂骨 uses damage after armour, spends full-health points and handles distance zero",()=>{
  const g=setup([]),s=state();
  // The hook runs after the armour reducer has emitted any absorption.
  const effective=rule("armor",3,0,1);
  beforeKuanggu(g,s,0,1);
  damage(g,{kind:"damage",source:0,target:1,damage:effective,nature:"normal",spread:false});
  expect(recordKuanggu(g,s)).toBe(true);
  expect(s.hits[0].amount).toBe(1);
  expect(kuangguPoint(g,s,g.sequence,1)).toBe(undefined);
  expect(s.hits).toEqual([]);
  beforeKuanggu(g,s,0,0);
  damage(g,{kind:"damage",source:0,target:0,damage:1,nature:"fire",spread:false});
  expect(recordKuanggu(g,s)).toBe(true);
  expect(kuangguPoint(g,s,g.sequence,1)).toEqual(kuangguAddress);
  expect(g.players[0].hp).toBe(g.players[0].maxHp);
});

test("[msgs-1893-classic/sk-1894] 狂骨 nested damage cannot steal another hit's credit",()=>{
  const g=setup([]),s=state();
  g.players[0].hp=1;
  for(const target of [1,4]){
    beforeKuanggu(g,s,0,target);
    damage(g,{kind:"damage",source:0,target,damage:1,nature:"fire",spread:false,propagated:true});
    expect(recordKuanggu(g,s)).toBe(true);
  }
  const [a,b]=s.hits;
  expect(kuangguPoint(g,s,a.seq,1)).toBe(undefined);
  expect(kuangguPoint(g,s,b.seq,1)).toEqual(kuangguAddress);
  expect(kuangguPoint(g,s,a.seq,1)).toEqual(kuangguAddress);
  expect(g.players[0].hp).toBe(3);
});
