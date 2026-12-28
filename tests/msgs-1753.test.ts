import {expect,test} from "nsh/test";
import {isShan,key1753,shan,shanAwakens,shanCue,shanPayment,shanSkills} from "../engine/abilities/msgs-1753.ts";

test("1753 · classic source and derived skill are not interchangeable",()=>{
  expect(isShan(shan)).toBe(true);
  for(const patch of [{versionKey:"msgs-1753-guozhan"},{versionKey:"msgs-1796-classic"},
    {name:"界刘禅"},{gender:"女"},{hp:4},{revision:41722},{faction:"魏"},{portable:[]},
    {skills:[...shan.skills,key1753+"/sk-1770"]},{skills:[...shan.skills].reverse()}])
    expect(isShan({...shan,...patch})).toBe(false);
  expect(shanSkills.map(s=>s.revision)).toEqual([38720,20737,26610,38985]);
  for(const b of ["use","respond"] as const)expect(shanCue(b).origin).toEqual({
    versionKey:key1753,sourceId:"sk-1769",skillId:"sk-1770",branchId:b});
  for(const b of ["void","pay","skip","grant","awaken"] as const)
    expect(shanCue(b).origin.sourceId).toBe("printed");
});

test("1753 · 若愚 counts ties, is compulsory once for the living lord at preparation",()=>{
  const awake=shanAwakens;
  expect(awake(key1753,true,false,"prepare",3,[3,4])).toBe(true);
  expect(awake(key1753,true,false,"prepare",1,[2,3])).toBe(true);
  expect(awake(key1753,true,false,"prepare",4,[3,4])).toBe(false);
  expect(awake(key1753,false,false,"prepare",2,[3])).toBe(false);
  expect(awake(key1753,true,true,"prepare",2,[3])).toBe(false);
  expect(awake(key1753,true,false,"play",2,[3])).toBe(false);
  expect(awake(key1753,true,false,"prepare",0,[3])).toBe(false);
  expect(awake("msgs-1796-classic",true,false,"prepare",2,[3])).toBe(false);
});

test("1753 · 享乐 needs basic, 放权 needs skip, both need an actual hand payment",()=>{
  const pay=shanPayment;
  expect(pay("pay",1,0,[0,1],[2],2,true,false)).toBe(true);
  expect(pay("pay",1,0,[0,1],[2],2,false,true)).toBe(false);
  expect(pay("grant",1,0,[0,1],[2],2,false,true)).toBe(true);
  expect(pay("grant",1,0,[0,1],[2],2,true,false)).toBe(false);
  for(const kind of ["pay","grant"] as const){
    expect(pay(kind,1,1,[0,1],[2],2,true,true)).toBe(false);
    expect(pay(kind,1,0,[1],[2],2,true,true)).toBe(false);
    expect(pay(kind,1,0,[0,1],[2],3,true,true)).toBe(false);
  }
});
