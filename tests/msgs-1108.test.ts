import {test,expect} from "nsh/test";
import {isRong,rong,key1108,rongSkills,rongCue,canCompare,rankBranch} from "../engine/abilities/msgs-1108.ts";

test("1108 · classic printed bindings and exact revision",()=>{
  expect(isRong(rong)).toBe(true);
  for(const patch of [{versionKey:"msgs-1108-guozhan"},{versionKey:"msgs-12856-classic"},
    {revision:39022},{name:"谋祝融"},{gender:"男"},{hp:3},{portable:[]},{faction:"群"},
    {skills:["巨象","烈刃"]},{skills:[...rong.skills].reverse()}])
    expect(isRong({...rong,...patch})).toBe(false);
  expect(rongSkills.map(x=>[x.skillId,x.revision])).toEqual([["sk-1113",20612],["sk-1112",38993]]);
  for(const branchId of ["immune","claim"] as const)
    expect(rongCue(branchId).origin).toEqual({versionKey:key1108,skillId:"sk-1113",sourceId:"printed",branchId});
});

test("1108 · only direct slash damage to a different player can initiate 烈刃",()=>{
  expect(canCompare(key1108,1,2,true,false)).toBe(true);
  expect(canCompare(key1108,1,2,true,true)).toBe(false);
  expect(canCompare(key1108,1,2,false,false)).toBe(false);
  expect(canCompare(key1108,1,1,true,false)).toBe(false);
  expect(canCompare("msgs-1108-guozhan",1,2,true,false)).toBe(false);
});

test("1108 · strict comparison and distinct outcome events for all 169 rank pairs",()=>{
  for(let a=1;a<=13;a++)for(let b=1;b<=13;b++){
    const outcome=rankBranch(a,b);
    expect(outcome==="win").toBe(a>b);
    expect(outcome==="tie").toBe(a===b);
    expect(outcome==="lose").toBe(a<b);
    expect(rongCue(outcome).origin.skillId).toBe("sk-1112");
  }
  for(const branchId of ["hand","gear"] as const)
    expect(rongCue(branchId).origin).toEqual({versionKey:key1108,skillId:"sk-1112",sourceId:"printed",branchId});
});
