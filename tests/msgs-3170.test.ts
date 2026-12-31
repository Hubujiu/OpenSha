import {expect,test} from "nsh/test";
import {equip,setup} from "./position.ts";
import {settleBill,distanceCue,distanceCredit,quoteHit} from "../engine/atomic/intercepts.ts";
import type {DamageEffect} from "../engine/model.ts";
const hit:DamageEffect={kind:"damage",source:0,target:1,damage:1,nature:"normal",spread:true,slash:true};
function fixture(){
  const g=setup([[],["杀","闪","桃"]]);
  const versionKey="msgs-3170-classic";
  const c={versionKey,name:"曹休",hp:4,gender:"男",faction:"魏",skills:["sk-3173","sk-3174"].map(k=>versionKey+"/"+k)} as const;
  g.players[0].general=c;
  equip(g,0,"青釭剑");
  return g;
}
test("[sk-3173] only owner wounds reduce outward distance; queries never publish",()=>{
  const g=fixture(),s=g.sequence;
  expect(distanceCredit(g,0)).toBe(0);
  g.players[0].hp=2;
  expect(distanceCredit(g,0)).toBe(3);
  expect(distanceCredit(g,1)).toBe(0);
  expect(g.sequence).toBe(s);
  expect(distanceCue(g,0,"wound")).toBe(true);
  g.players[0].concealed=true;
  expect(distanceCredit(g,0)).toBe(0);
  expect(distanceCue(g,0,"wound")).toBe(false);
});
test("[sk-3174] exact weapon reach cost, no stale, duplicate or foreign payments; restore determinism",()=>{
  const g=fixture(),[a,b,c]=g.players[1].hand;
  expect(quoteHit(g,hit)?.count).toBe(2);
  const copy:typeof g=JSON.parse(JSON.stringify(g));
  for(const cards of [[a],[a,a],[a,g.drawPile[0]]])expect(settleBill(g,hit,g.sequence,cards)).toBe(false);
  expect(settleBill(g,hit,-1,[a,b])).toBe(false);
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  for(const h of [g,copy]){
    expect(settleBill(h,hit,h.sequence,[a,b])).toBe(true);
    expect(h.players[1].hand).toEqual([c]);
    expect(h.players[0].equipment.weapon).toBe(undefined);
    expect(h.events.some(e=>e.type==="reveal")).toBe(false);
    expect(h.discardPile).toHaveLength(3);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[sk-3174] increased slash only, no propagation and no weaponless trigger",()=>{
  const g=fixture();
  expect(quoteHit(g,{...hit,propagated:true})).toBe(undefined);
  expect(quoteHit(g,{...hit,slash:false})).toBe(undefined);
  expect(settleBill(g,hit,g.sequence,null)).toBe(true);
  expect(g.stack.at(-1)).toMatchObject({kind:"applyDamage",hit:{damage:2}});
  expect(g.players[1].hand).toHaveLength(3);
  delete g.players[0].equipment.weapon;
  expect(quoteHit(g,hit)).toBe(undefined);
});
