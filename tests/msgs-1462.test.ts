import {test,expect} from "nsh/test";
import {key1462,meng,mengSkills,isMeng,revealCount,splitReveal,mengCue} from "../engine/abilities/msgs-1462.ts";

test("1462 · exact classic loadout, no same-name fallbacks",()=>{
  expect(isMeng(meng)).toBe(true);
  for(const patch of [{versionKey:"msgs-1462-guozhan"},{versionKey:"msgs-12997-classic"},
    {revision:41795},{name:"谋孟获"},{hp:3},{portable:[]},{faction:"群"},
    {skills:["祸首","再起"]},{skills:[...meng.skills,"酋首"]},{skills:[...meng.skills].reverse()}])
    expect(isMeng({...meng,...patch})).toBe(false);
  expect(mengSkills.map(s=>s.revision)).toEqual([20604,20605]);
  for(const b of ["source","immune"] as const)expect(mengCue(b)).toEqual({
    name:"祸首",origin:{versionKey:key1462,skillId:"sk-1464",sourceId:"printed",branchId:b}});
});

test("1462 · 再起 reveals lost HP exactly, never the laboratory extra card",()=>{
  for(const cap of [4,5])for(let hp=1;hp<=cap;hp++)
    expect(revealCount(key1462,hp,cap,"draw")).toBe(cap-hp);
  expect(revealCount(key1462,0,4,"draw")).toBe(0);
  expect(revealCount(key1462,1,4,"play")).toBe(0);
  expect(revealCount("msgs-1462-guozhan",1,4,"draw")).toBe(0);
});

test("1462 · every suit partition at both possible health caps preserves gain order",()=>{
  for(let n=1;n<=4;n++)for(let mask=0;mask<1<<n;mask++){
    const ids=[3,1,0,2].slice(0,n);
    const {gain,heal,cue}=splitReveal(ids,id=>!!(mask & (1<<id)));
    expect(gain).toEqual(ids.filter(id=>(mask & (1<<id))===0));
    expect(heal).toEqual(ids.filter(id=>(mask & (1<<id))!==0));
    expect(gain.length+heal.length).toBe(n);
    expect(cue.origin.skillId).toBe("sk-1463");
    expect(cue.origin.branchId).toBe(heal.length===0?"gain":gain.length===0?"heal":"mixed");
  }
});
