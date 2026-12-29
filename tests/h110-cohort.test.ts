import {expect,test} from "nsh/test";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";
import {pilotIdentity,pilotKeys} from "../standard/hero-pilot.ts";
import {newMatch,encode,restore,submit} from "../engine/index.ts";
import {pilotRoster} from "../engine/generated.ts";
import {maDai,wuYi,benxiFlag} from "../engine/abilities/h110-cohort-binding.ts";
import {runCohortHeadless,cohortDecision} from "./h110-cohort.ts";
import {damage} from "../engine/damage.ts";
import {benxiClose} from "../engine/abilities/h110-cohort.ts";

test("H110 cohort is opt-in, exact revision, not old names or other modes",()=>{
  assertPilotRosterContract();
  const originals=pilotRoster.slice(0,30).map(h=>h.name).sort();
  expect(pilotKeys.slice(0,30).sort()).toEqual(originals);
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
test("[sk-1539] [sk-1540] Ma Dai true accepted five-seat replay, both judgments, passive riding and restore",async()=>{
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
test("[sk-3346] Wu Yi exact real replay, cumulative distance, extra targets, armor, receipt and save",async()=>{
  const r=(await runCohortHeadless(wuYi,0)).summary;
  expect(r.moves).toBe(90);expect(r.selected).toBe(1);expect(r.skills).toBe(5);
  expect(r.extraTargets).toBe(2);expect(r.armorWindows).toBe(1);expect(r.duplicateTargets).toBe(2);
  expect(r.forgedLedger>0).toBe(true);expect(r.voice).toBe(5);expect(r.restoreAtSkill).toBe(1);
  expect(r.intro).toBe(1);expect(r.resultVoice).toBe(1);
});
test("Wu Yi independent long identity replay and stale/foreign negatives",async()=>{
  const r=(await runCohortHeadless(wuYi,1)).summary;
  expect(r.moves).toBe(449);expect(r.skills).toBe(52);expect(r.extraTargets).toBe(7);
  expect(r.counterUses).toBe(2);expect(r.ordinaryResponses).toBe(3);expect(r.offTurnCounters).toBe(1);
  expect(r.armorWindows).toBe(6);expect(r.stale).toBe(r.moves);expect(r.foreign).toBe(r.moves);
  expect(r.forgedLedger>0).toBe(true);expect(r.intro).toBe(1);expect(r.resultVoice).toBe(1);
});

test("Wu Yi own-turn non-Slash damage ignores other armor only when all distances are one",()=>{
  let m=newMatch(pilotIdentity(5,wuYi),1);
  while(m.state.draft)m=submit(m,cohortDecision(m.state,wuYi));
  const owner=m.state.players.find(p=>p.general?.versionKey===wuYi)!.seat;
  expect(owner).toBe(m.state.turn.seat);
  const target=m.state.players.find(p=>p.seat!==owner && p.hp>2)!.seat;
  const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
  const g=clone(m.state),armor=g.scenario.cards.findIndex(c=>c.name==="白银狮子");
  const piles=[g.drawPile,g.discardPile,...g.players.map(p=>p.hand)];
  const pile=piles.find(p=>p.includes(armor))!;
  expect(armor>=0 && !!pile).toBe(true);
  pile.splice(pile.indexOf(armor),1);g.players[target].equipment.armor=armor;
  g.turn.flags=g.turn.flags.filter(f=>f!==benxiFlag);
  const far=clone(g),near=clone(g),off=clone(g);
  near.turn.flags.push(...Array(8).fill(benxiFlag));off.turn.flags.push(...Array(8).fill(benxiFlag));off.turn.seat=target;
  expect(benxiClose(far,owner)).toBe(false);expect(benxiClose(near,owner)).toBe(true);expect(benxiClose(off,owner)).toBe(false);
  for(const [state,amount] of [[far,1],[near,2],[off,1]] as const){
    const hp=state.players[target].hp,seq=state.sequence;
    damage(state,{kind:"damage",source:owner,target,damage:2,nature:"normal",spread:false});
    expect(hp-state.players[target].hp).toBe(amount);
    expect(state.events.filter(e=>e.seq>seq && e.type==="skill").length).toBe(0);
  }
});
