import {expect,test} from "nsh/test";
import {shieldReplay,selectShield,mode} from "./jingxie-shield.ts";
import {jingxieCrossbowTrial} from "../standard/jingxie-crossbow-pilot.ts";
import {newMatch,encode,restore} from "../engine/index.ts";
import {validateTarget} from "../engine/use.ts";
import {shieldSlashBlocked} from "../engine/abilities/jingxie-shield.ts";
import {certify} from "../engine/kernel.ts";
import {pilotRegistry} from "../standard/hero-pilot.ts";
import {maJunVersion} from "../engine/abilities/jingxie-overlay.ts";
import type {Game,Use} from "../engine/model.ts";

test("[sk-2458] actual v2 shield upgrade, heart immunity and diamond reaches resolution",()=>{
 const r=shieldReplay(28,111,false);expect(r.selected).toBe(true);expect(r.upgrades).toBe(1);expect(r.stale).toBe(1);
 expect(r.attacks.some(x=>x.suit==="♥"&&x.immune&&!x.damage)).toBe(true);expect(r.attacks.some(x=>x.suit==="♦"&&!x.immune)).toBe(true);
 expect(r.match.state.result).not.toBe(null);expect(encode(restore(mode,encode(r.match)))).toBe(encode(r.match));
});
test("shield exact effective material suit, ordinary black behavior, no guessed multi-material heart",()=>{
 expect(shieldSlashBlocked(true,true,["♥"],true)).toBe(true);expect(shieldSlashBlocked(true,true,["♥"],false)).toBe(false);
 for(const suit of ["♠","♣"] as const){expect(shieldSlashBlocked(true,true,[suit],true)).toBe(true);expect(shieldSlashBlocked(true,true,[suit],false)).toBe(true);}
 expect(shieldSlashBlocked(true,true,["♠","♣"],false)).toBe(true);expect(shieldSlashBlocked(true,true,["♠","♥"],true)).toBe(false);
 expect(shieldSlashBlocked(true,true,["♥","♥"],true)).toBe(false);expect(shieldSlashBlocked(true,true,["♦"],true)).toBe(false);
 expect(shieldSlashBlocked(false,true,["♥"],true)).toBe(false);expect(shieldSlashBlocked(true,false,["♥"],true)).toBe(false);expect(shieldSlashBlocked(true,true,[],true)).toBe(false);
});
test("shield actual validateTarget on controlled derived live shield position: Qinggang and armor suppression override upgraded heart immunity",()=>{
 const r=shieldReplay(28,89,false),g=r.match.state,a=selectShield(g);
 expect(a.type).toBe("play");if(a.type!=="play"||a.target===null)throw Error("Expected actual heart attack");
 expect(g.players[a.target].equipment.armor).toBe(150);expect(g.jingxie?.entries.some(x=>x.card===150)).toBe(true);
 // Use the actual validated branch on a controlled copy of the preceding
 // selected game. Weapon/suppression variations are fixtures, not legal
 // actions or full standard-mode replays. Never commit these snapshots.
 const use:Use={actor:a.actor,card:a.card,target:a.target,as:a.as,materials:a.materials};
 const fixture=(mode:"original"|"base"|"sword"|"suppressed"):Game=>({...g,players:g.players.map(p=>p.seat===a.actor?{...p,...(mode==="sword"?{equipment:{...p.equipment,weapon:137}}:mode==="suppressed"?{breaches:[a.target!]}:{})}:p),
   ...(mode==="base"?{jingxie:undefined}:{}),events:g.events.slice(),stack:[],prompt:null});
 for(const key of ["original","base","sword","suppressed"] as const){
  const f=fixture(key);validateTarget(f,use);const immune=f.events.some(e=>e.seq>g.sequence&&e.type==="immune"&&e.actor===a.target&&e.card===a.card);
  expect(immune).toBe(key==="original");expect(f.stack.some(e=>e.kind==="perform")).toBe(key!=="original");
 }
});
test("v2 scope and exact physical ledger cannot be changed, v1 save remains separate and neither trial is default",()=>{
 const r=shieldReplay(28,87,false),i=r.trace.moves.findIndex(x=>x.next.jingxie.issued.some(e=>e.card===150));expect(i).toBeGreaterThan(0);
 const before=r.trace.moves[i-1].next,{action,next}=r.trace.moves[i];
 for(const transform of [(t:typeof next)=>{delete t.jingxie.shieldEnabled;},(t:typeof next)=>{t.jingxie.issued[0].card=148;},(t:typeof next)=>{t.jingxie.issued[0].stamp=1;}]){
  const t=JSON.parse(JSON.stringify(next)) as typeof next;transform(t);expect(()=>certify(before,t,action)).toThrow();
 }
 const old=jingxieCrossbowTrial();expect(old.id).not.toBe(mode.id);expect(()=>restore(mode,encode(newMatch(old,0)))).toThrow();expect(()=>restore(old,encode(newMatch(mode,0)))).toThrow();
 expect(pilotRegistry.get(maJunVersion)).toBeUndefined();
});
