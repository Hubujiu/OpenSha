import {expect,test} from "nsh/test";
import {beginFeint,feintDistance,feintHand,finishFeint,rally,resetFeintPhase,spCaoRen} from "../engine/abilities/msgs-3833.ts";
import type {Game} from "../engine/model.ts";
import {resolveEffect} from "../engine/effects.ts";
import {perspective} from "../engine/view.ts";
import {setup} from "./position.ts";

function fixture(hand=["杀","桃"]){
  const g=setup([[],[],hand]);
  g.players[0].general=spCaoRen;
  return g;
}
const request=(g:Game,skillId="sk-3845")=>({actor:0,skillId,seq:g.sequence,revision:g.revision});
function drain(g:Game){
  while(g.stack.at(-1)?.kind==="bus" || g.stack.at(-1)?.kind==="draw"){
    const e=g.stack.pop()!;
    if(e.kind==="bus" || e.kind==="draw")resolveEffect(g,e);
  }
}
function endPhase(g:Game){
  g.prompt=null;
  g.turn.phase="end";
  g.stack.push({kind:"phaseBody",phase:"end"});
}

test("[sk-3845] private inspection, compulsory legal discard and mid-payment JSON replay",()=>{
  const g=fixture(),d=request(g);
  expect(beginFeint(g,d,2)).toBe(true);
  expect(g.players[0].hp).toBe(4);
  drain(g);
  const copy:Game=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    const hand=h.players[2].hand.slice();
    expect(feintHand(h,0)).toEqual(hand);
    expect(feintHand(h,3)).toEqual([]);
    expect(h.events.some(e=>e.type==="reveal")).toBe(false);
    expect(finishFeint(h,d,hand[0])).toBe(false);
    expect(finishFeint(h,request(h))).toBe(false);
    expect(finishFeint(h,request(h),h.drawPile[0])).toBe(false);
    expect(finishFeint(h,request(h),hand[1])).toBe(true);
    expect(h.players[2].hand).toEqual([hand[0]]);
    expect(h.discardPile.includes(hand[1])).toBe(true);
    expect(h.events.at(-2)).toMatchObject({type:"skill",origin:{skillId:"sk-3845",branchId:"discard"}});
    expect(finishFeint(h,request(h),hand[0])).toBe(false);
    expect(feintHand(h,0)).toEqual([]);
    expect(feintDistance(h,0,2)).toBe(2);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[sk-3845] virtual slash with exhausted quota reaches real evade prompt, distance one-way until turn change",()=>{
  const g=fixture(["闪","桃"]);
  g.turn.attacks=1;
  expect(beginFeint(g,request(g),2)).toBe(true);
  drain(g);
  expect(finishFeint(g,request(g),g.players[2].hand[0])).toBe(false);
  expect(finishFeint(g,request(g))).toBe(true);
  expect(g.events.at(-2)).toMatchObject({type:"skill",origin:{skillId:"sk-3845",branchId:"slash"}});
  expect(g.events.at(-1)).toMatchObject({type:"play",actor:0,target:2,as:"杀"});
  expect(g.turn.attacks).toBe(1);
  expect(g.resolving).toEqual([]);
  expect(feintDistance(g,0,2)).toBe(1);
  expect(feintDistance(g,2,0)).toBe(2);
  while(!g.prompt){
    const e=g.stack.pop()!;
    if(e.kind==="bus" || e.kind==="time" || e.kind==="target" || e.kind==="targetCheck" ||
      e.kind==="validate" || e.kind==="perform" || e.kind==="apply" || e.kind==="attack")resolveEffect(g,e);
    else throw Error(e.kind);
  }
  expect(g.prompt).toMatchObject({kind:"evade",actor:2});
  expect(perspective(g,3).events.some(e=>e.type==="reveal")).toBe(false);
  g.turn.number++;
  expect(feintDistance(g,0,2)).toBe(2);
});
test("[sk-3845] no inspection during rescue or after death",()=>{
  const g=fixture();
  g.players[0].hp=1;
  expect(beginFeint(g,request(g),2)).toBe(true);
  drain(g);
  expect(g.players[0].life).toBe("dying");
  expect(feintHand(g,0)).toEqual([]);
  expect(finishFeint(g,request(g))).toBe(false);
  expect(g.stack.pop()?.kind).toBe("rescue");
  drain(g);
  g.players[0].life="dead";
  expect(feintHand(g,0)).toEqual([]);
  expect(finishFeint(g,request(g))).toBe(true);
  expect(g.players[2].hand).toHaveLength(2);
});
test("[sk-3845] exact printed identity, stale command, mode, self, empty and cancellation",()=>{
  const g=fixture(),d=request(g),before=JSON.stringify(g);
  for(const bad of [{skillId:"sk-3848"},{revision:-1},{seq:-1},{actor:1}]){
    expect(beginFeint(g,{...d,...bad},2)).toBe(false);
  }
  expect(beginFeint(g,d,0)).toBe(false);
  expect(beginFeint(g,d,1)).toBe(false);
  expect(beginFeint(g,d,null)).toBe(true);
  expect(JSON.stringify(g)).toBe(before);
  g.players[0].concealed=true;
  expect(beginFeint(g,d,2)).toBe(false);
  g.players[0].concealed=false;
  const wrong={...spCaoRen,versionKey:"msgs-1990-classic"};
  g.players[0].general=wrong;
  expect(beginFeint(g,d,2)).toBe(false);
  g.players[0].general=spCaoRen;
  g.scenario={...g.scenario,identity:undefined};
  expect(beginFeint(g,d,2)).toBe(false);
});
test("[sk-3845] reset on extra play phase only",()=>{
  const g=fixture();
  beginFeint(g,request(g),2);
  drain(g);
  finishFeint(g,request(g),g.players[2].hand[0]);
  drain(g);
  expect(g.stack.pop()?.kind).toBe("resume");
  g.prompt={kind:"play",actor:0};
  expect(beginFeint(g,request(g),2)).toBe(false);
  g.stack.push({kind:"phaseBody",phase:"play"});
  resetFeintPhase(g);
  g.stack.pop();
  expect(beginFeint(g,request(g),2)).toBe(true);
});
test("[sk-3848] end body only, include self, reject duplicate, full, skipped; ordered draws and replay",()=>{
  const g=fixture(),d=request(g,"sk-3848");
  g.players[0].hp=g.players[1].hp=3;
  expect(rally(g,d,[1])).toBe(false);
  endPhase(g);
  g.turn.skipped.push("end");
  expect(rally(g,d,[1])).toBe(false);
  g.turn.skipped.pop();
  expect(rally(g,d,[1,1])).toBe(false);
  expect(rally(g,d,[2])).toBe(false);
  expect(rally(g,request(g),[1])).toBe(false);
  const [second,first]=g.drawPile.slice(-2);
  expect(rally(g,d,[1,0])).toBe(true);
  const copy:Game=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    drain(h);
    expect(h.players[0].hand).toEqual([first]);
    expect(h.players[1].hand).toEqual([second]);
    expect(rally(h,request(h,"sk-3848"),[1])).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[sk-3848] a declined opportunity consumes the window without announcement",()=>{
  const g=fixture(),d=request(g,"sk-3848");
  g.players[1].hp=2;
  endPhase(g);
  expect(rally(g,d,[])).toBe(true);
  expect(rally(g,d,[1])).toBe(false);
  expect(g.sequence).toBe(d.seq);
});
