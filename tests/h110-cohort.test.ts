import {expect,test} from "nsh/test";
import {pilotIdentity,pilotRegistry,pilotKeys} from "../standard/hero-pilot.ts";
import {newMatch,encode,restore} from "../engine/index.ts";
import {pilotRoster} from "../engine/generated.ts";
import {maDai,wuYi} from "../engine/abilities/h110-cohort-binding.ts";
import {runCohortHeadless} from "./h110-cohort.ts";

test("H110 cohort is opt-in, exact revision, not old names or other modes",()=>{
  expect(pilotRegistry.size).toBe(31);expect(pilotKeys.length).toBe(31);
  const originals=pilotRoster.slice(0,29).map(h=>h.name).sort();
  expect(pilotKeys.slice(0,29).sort()).toEqual(originals);
  for(const key of originals){
    const old=pilotIdentity(5,key),m=newMatch(old,0);
    expect(old.identity!.generals.at(-1)?.versionKey).toBe(key);
    expect(encode(restore(old,encode(m)))).toBe(encode(m));
  }
  for(const key of [maDai,wuYi]){
    expect(()=>pilotIdentity(4,key)).toThrow();
    expect(()=>pilotIdentity(5,key,"{}")).toThrow();
    expect(()=>pilotIdentity(5,key+"-alt")).toThrow();
    const table=pilotIdentity(5,key),cfg=table.identity!,g=cfg.generals.at(-1)!;
    expect(g.versionKey).toBe(key);
    const wrongRevision={...g,revision:0};
    expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),wrongRevision]}},2)).toThrow();
    expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),{...g,skills:[]}]}},2)).toThrow();
  }
});
test("Ma Dai true accepted five-seat replay, both judgments, passive riding and restore",async()=>{
  const r=(await runCohortHeadless(maDai,2)).summary;
  expect(r.moves).toBe(117);expect(r.selected).toBe(1);expect(r.ambush).toBe(3);
  expect(r.heart).toBe(2);expect(r.nonHeart).toBe(1);expect(r.maxHpReplacement).toBe(1);
  expect(r.heartDamage>0).toBe(true);expect(r.riding>0).toBe(true);
  expect(r.voice).toBe(3);expect(r.privateChoices).toBe(3);
  expect(r.intro).toBe(1);expect(r.resultVoice).toBe(1);expect(r.restoreAtSkill).toBe(1);
});
test("Ma Dai decline all real private offers, no judgment or false speech",async()=>{
  const r=(await runCohortHeadless(maDai,2,true)).summary;
  expect(r.moves).toBe(160);expect(r.decline).toBe(6);expect(r.privateChoices).toBe(6);
  expect(r.skills).toBe(0);expect(r.voice).toBe(0);expect(r.heart+r.nonHeart).toBe(0);
  expect(r.intro).toBe(1);expect(r.resultVoice).toBe(1);
});
test("Wu Yi exact real replay, cumulative distance, extra targets, armor, receipt and save",async()=>{
  const r=(await runCohortHeadless(wuYi,0)).summary;
  expect(r.moves).toBe(90);expect(r.selected).toBe(1);expect(r.skills).toBe(5);
  expect(r.extraTargets).toBe(2);expect(r.armorWindows).toBe(1);expect(r.duplicateTargets).toBe(2);
  expect(r.forgedLedger>0).toBe(true);expect(r.voice).toBe(5);expect(r.restoreAtSkill).toBe(1);
  expect(r.intro).toBe(1);expect(r.resultVoice).toBe(1);
});
test("Wu Yi independent long identity replay and stale/foreign negatives",async()=>{
  const r=(await runCohortHeadless(wuYi,1)).summary;
  expect(r.moves).toBe(447);expect(r.skills).toBe(49);expect(r.extraTargets).toBe(7);
  expect(r.armorWindows).toBe(6);expect(r.stale).toBe(r.moves);expect(r.foreign).toBe(r.moves);
  expect(r.forgedLedger>0).toBe(true);expect(r.intro).toBe(1);expect(r.resultVoice).toBe(1);
});
