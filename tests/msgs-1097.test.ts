import {test,expect} from "nsh/test";
import {isWolong,wolong,key1097,wolongSkills,wolongCue,virtualArmor,convert1097} from "../engine/abilities/msgs-1097.ts";

test("1097 · only the exact classic loadout may trigger printed events",()=>{
  expect(isWolong(wolong)).toBe(true);
  for(const patch of [{versionKey:"msgs-1097-guozhan"},{versionKey:"msgs-1107-classic"},
    {revision:41783},{name:"卧龙诸葛亮"},{gender:"女"},{hp:4},{portable:[]},{faction:"群"},
    {skills:["八阵","火计","看破"]},{skills:[...wolong.skills].reverse()}])
    expect(isWolong({...wolong,...patch})).toBe(false);
  expect(wolongSkills.map(x=>[x.skillId,x.revision])).toEqual([
    ["sk-1098",34529],["sk-1101",20678],["sk-1102",20679]]);
  for(const branchId of ["red","black","fire","counter"] as const)
    expect(wolongCue(branchId).origin).toEqual({versionKey:key1097,
      skillId:branchId==="counter"?"sk-1102":branchId==="fire"?"sk-1101":"sk-1098",sourceId:"printed",branchId});
});

test("1097 · 八阵 needs an empty slot and never overrides armor bypass",()=>{
  expect(virtualArmor(key1097,undefined,false)).toBe(true);
  expect(virtualArmor(key1097,0,false)).toBe(false);
  expect(virtualArmor(key1097,undefined,true)).toBe(false);
  expect(virtualArmor("msgs-1107-classic",undefined,false)).toBe(false);
});

test("1097 · 火计 and 看破 restrict window, color and hand zone",()=>{
  for(const v of [key1097,"msgs-1107-classic","msgs-1097-guozhan"])
    for(const hand of [true,false])for(const red of [true,false])
      for(const window of ["play","counter","evade","discard"]){
        const face=convert1097(v,hand,red,window);
        expect(face==="火攻").toBe(v===key1097 && hand && red && window==="play");
        expect(face==="无懈可击").toBe(v===key1097 && hand && !red && window==="counter");
      }
});
