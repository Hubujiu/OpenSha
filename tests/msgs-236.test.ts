import {expect,test} from "nsh/test";
import {crossed,event236,gift236,isBei,jieBei,key236,one,printed236,recipient} from "../engine/abilities/msgs-236.ts";

const input={versionKey:key236,skillKey:key236+"/sk-3460",actor:0,owner:0,phase:"play",
  at:22,revision:22,active:true,living:[0,1,2,3],available:[7,11,15,19],flags:[],cards:[7],target:1};

test("236 · exact printed identities, no same-name or mode fallback",()=>{
  expect(isBei(jieBei)).toBe(true);
  for(const patch of [{versionKey:"msgs-236-guozhan"},{revision:36816},{name:"刘备"},{hp:3},
    {skills:["仁德","激将"]},{skills:[...jieBei.skills].reverse()},{portable:[]},{faction:"魏"}])
    expect(isBei({...jieBei,...patch})).toBe(false);
  expect(printed236.map(s=>[s.skillId,s.revision])).toEqual([["sk-3460",38732],["sk-3461",38986]]);
  for(const b of ["use","respond"] as const)
    expect(event236(b)).toEqual({versionKey:key236,sourceId:"printed",branchId:b,skillId:"sk-3461"});
  for(const b of ["give","slash","peach","wine"] as const)
    expect(event236(b).skillId).toBe("sk-3460");
});

test("236 · 仁德 one offer when crossing two in one or multiple gifts, reset with phase",()=>{
  for(const cards of [[7,11],[7,11,15],[7,11,15,19]])
    expect(gift236({...input,cards})).toEqual({unlock:true,flags:[recipient(1),one,crossed]});
  const first=gift236(input)!;
  expect(first).toEqual({unlock:false,flags:[recipient(1),one]});
  expect(gift236({...input,flags:first.flags,cards:[11]})).toBe(undefined);
  const second=gift236({...input,flags:first.flags,cards:[11,15],target:2})!;
  expect(second).toEqual({unlock:true,flags:[recipient(2),crossed]});
  const flags=[...first.flags,...second.flags];
  expect(gift236({...input,flags,cards:[19],target:3})).toEqual({unlock:false,flags:[recipient(3)]});
  expect(gift236({...input,at:40,revision:40,flags:[]})).toEqual(first);
});

test("236 · 仁德 declines wrong skill, stale, dead, muted, self, repeated and unpaid choices atomically",()=>{
  for(const patch of [{versionKey:"msgs-236-guozhan"},{skillKey:jieBei.skills[1]},{at:21},{target:0},
    {owner:2},{target:4},{actor:1},{active:false},{phase:"discard"},{cards:[]},{cards:[7,7]},
    {cards:[7,8]},{available:[]},{living:[0,2,3]},{living:[1,2,3]},{flags:[recipient(1)]}]){
    const x={...input,...patch},before=JSON.stringify(x);
    expect(gift236(x)).toBe(undefined);
    expect(JSON.stringify(x)).toBe(before);
  }
});
