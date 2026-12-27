import {expect,test} from "nsh/test";
import {baguaReplay,mode} from "./jingxie-bagua.ts";
import {jingxieCrossbowTrial} from "../standard/jingxie-crossbow-pilot.ts";
import {jingxieShieldTrial} from "../standard/jingxie-shield-pilot.ts";
import {newMatch,encode,restore} from "../engine/index.ts";
import {baguaSuccess,baguaTicket,resolveBagua,verifyBaguaStart} from "../engine/abilities/jingxie-bagua.ts";
import {judgeResult} from "../engine/judge.ts";
import {defend} from "../engine/weapons.ts";
import type {Attack,Game,Judge} from "../engine/model.ts";
import {pilotRegistry} from "../standard/hero-pilot.ts";
import {maJunVersion} from "../engine/abilities/jingxie-overlay.ts";

test("[sk-2458] actual v3 Bagua identity: club succeeds and spade falls through to real evade",()=>{
 // Exact seed 1 reaches diamond at revision 23, spade at 32 and club at 48.
 // Terminal and full-length cold restore are asserted by the mandatory Node/Lean proof driver.
 const r=baguaReplay(1,50,false);expect(r.selected).toBe(true);expect(r.upgrades).toBeGreaterThan(0);expect(r.stale).toBeGreaterThan(0);
 expect(r.judgments.some(j=>j.suit==="♣"&&j.success&&j.next==="play"&&j.armor===149)).toBe(true);
 expect(r.judgments.some(j=>j.suit==="♠"&&!j.success&&j.next==="evade")).toBe(true);expect(r.judgments.some(j=>j.suit==="♦"&&j.success)).toBe(true);
});
test("Bagua real upgraded prefix save restores byte-for-byte",()=>{
 const r=baguaReplay(1,20,false);expect(r.selected).toBe(true);expect(r.upgrades).toBeGreaterThan(0);
 expect(encode(restore(mode,encode(r.match)))).toBe(encode(r.match));
});
test("Bagua exact judgment suit: old red unchanged, upgraded club succeeds",()=>{
 expect(baguaSuccess(false,"♥")).toBe(true);expect(baguaSuccess(false,"♦")).toBe(true);expect(baguaSuccess(false,"♣")).toBe(false);expect(baguaSuccess(false,"♠")).toBe(false);
 expect(baguaSuccess(true,"♥")).toBe(true);expect(baguaSuccess(true,"♦")).toBe(true);expect(baguaSuccess(true,"♣")).toBe(true);expect(baguaSuccess(true,"♠")).toBe(false);
});
test("Bagua controlled live-source direct/assist judge, ignored armor and sealed physical identity",()=>{
 const r=baguaReplay(1,20,false),g=r.match.state,p=g.players.find(p=>p.equipment.armor===149)!;expect(p).toBeDefined();expect(baguaTicket(g,p)).toEqual({jingxieBagua:149});
 const source=p.seat===0?1:0,attack:Attack={kind:"attack",source,target:p.seat,card:50,damage:1,nature:"normal"};
 const judge:Judge={actor:p.seat,reason:"八卦阵",attack,jingxieBagua:149};
 verifyBaguaStart(g,judge,"八卦阵");expect(()=>verifyBaguaStart(g,{...judge,jingxieBagua:148},"八卦阵")).toThrow();expect(()=>verifyBaguaStart(g,judge,undefined)).toThrow();
 expect(()=>verifyBaguaStart(g,{...judge,attack:{...attack,ignoreArmor:true}},"八卦阵")).toThrow();
 // Controlled copy of the genuine upgraded position, not a committed
 // game action. Calls the actual judgeResult and defend functions.
 const copy=():Game=>({...g,events:g.events.slice(),stack:[],prompt:null});
 for(const [card,success] of [[135,true],[158,false]] as const){
  const d=copy();judgeResult(d,judge,card);expect(d.events.at(-1)).toMatchObject({type:"judge",jingxieArmor:149,success});
  expect(d.stack.some(e=>e.kind===(success?"miss":"evade"))).toBe(true);
  const assist={...judge,attack:undefined,assist:{kind:"assist" as const,actor:p.seat,request:{kind:"evade" as const,actor:source,source:p.seat,card:50,damage:1,nature:"normal" as const,attack},rest:[]}};
  const h=copy();judgeResult(h,assist,card);expect(h.stack.some(e=>e.kind===(success?"helped":"assist"))).toBe(true);
 }
 const ordinary=copy();judgeResult(ordinary,{...judge,jingxieBagua:undefined},135);expect(ordinary.stack.some(e=>e.kind==="evade")).toBe(true);
 const carried=copy();carried.players=g.players.map(t=>t.seat===p.seat?{...t,equipment:{}}:t);
 expect(resolveBagua(carried,judge,"♣")).toBe(true);expect(()=>verifyBaguaStart(carried,judge,"八卦阵")).toThrow();
 const ignored=copy();defend(ignored,{...attack,ignoreArmor:true},true);expect(ignored.prompt?.kind).not.toBe("pick");
});
test("v1/v2 saves are distinct from v3 incomplete trial; no default registry change",()=>{
 for(const old of [jingxieCrossbowTrial(),jingxieShieldTrial()]){expect(()=>restore(mode,encode(newMatch(old,0)))).toThrow();expect(()=>restore(old,encode(newMatch(mode,0)))).toThrow();}
 expect(pilotRegistry.get(maJunVersion)).toBeUndefined();
});
