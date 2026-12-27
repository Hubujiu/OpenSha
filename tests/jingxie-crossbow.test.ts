import {expect,test} from "nsh/test";
import {crossbowReplay,mode} from "./jingxie-crossbow.ts";
import {encode,restore} from "../engine/index.ts";
import {certify} from "../engine/kernel.ts";
import {identity} from "../standard/identity.ts";
import {pilotIdentity,pilotRegistry} from "../standard/hero-pilot.ts";
import {maJunVersion} from "../engine/abilities/jingxie-overlay.ts";
test("[sk-2458] exact actual crossbow trial, sealed selection, damage and later holder range",()=>{
 const r=crossbowReplay(0,false,83,true);expect(r.selected).toBe(true);expect(r.upgrades).toBe(1);expect(r.restores).toBe(1);expect(r.stale).toBe(1);
 expect(r.far).toBeGreaterThanOrEqual(5);expect(r.damage).toBeGreaterThan(0);expect(r.responses).toBeGreaterThan(0);expect(r.other).toBeGreaterThan(0);expect(r.repeat).toBeGreaterThan(0);
 expect(r.transfer).toBeGreaterThan(0);expect(r.rangeRejected).toBe(1);
 expect(encode(restore(mode,encode(r.match)))).toBe(encode(r.match));
});
test("[sk-2458] exact real decline/reopen does not issue, actual kernel refuses wrong physical ledger",()=>{
 const r=crossbowReplay(0,true,60,false);expect(r.declines).toBe(1);expect(r.upgrades).toBe(1);
 const i=r.trace.moves.findIndex(x=>x.next.jingxie.issued.length>0);expect(i).toBeGreaterThan(0);
 const before=r.trace.moves[i-1].next,{action,next}=r.trace.moves[i];
 const clone=()=>JSON.parse(JSON.stringify(next)) as typeof next;
 for(const bad of [{card:135},{issuer:0},{stamp:1}]){const t=clone();t.jingxie.issued[0]={...t.jingxie.issued[0],...bad};expect(()=>certify(before,t,action)).toThrow();}
});
test("incomplete Ma Jun trial is not registered in default selectable identity",()=>{
 expect(identity(5).identity?.generals.some(p=>p.versionKey===maJunVersion)).toBe(false);
 expect(pilotRegistry.get(maJunVersion)).toBeUndefined();expect(()=>pilotIdentity(5,maJunVersion)).toThrow();
});
