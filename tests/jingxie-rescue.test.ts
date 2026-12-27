import {expect,test} from "nsh/test";
import {jingxieRescueTrial} from "../standard/jingxie-rescue-pilot.ts";
import {jingxieVineTrial} from "../standard/jingxie-vine-pilot.ts";
import {jingxieLionTrial} from "../standard/jingxie-lion-pilot.ts";
import {jingxieBaguaTrial} from "../standard/jingxie-bagua-pilot.ts";
import {jingxieShieldTrial} from "../standard/jingxie-shield-pilot.ts";
import {jingxieCrossbowTrial} from "../standard/jingxie-crossbow-pilot.ts";
import {newMatch,encode,restore} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {pilotRegistry} from "../standard/hero-pilot.ts";
import {maJunVersion} from "../engine/abilities/jingxie-overlay.ts";
import {checkScenario} from "../engine/cards.ts";
test("Sealed dying recast v6 preserves older exact save and scope",()=>{
 const mode=jingxieRescueTrial(),live=newMatch(mode,0),frame=project(live.state).jingxie;
 expect(frame.rescueEnabled).toBe(true);expect(frame.rescueOffer).toEqual([]);
 expect(frame.vineEnabled).toBe(true);
 for(const old of [jingxieCrossbowTrial(),jingxieShieldTrial(),jingxieBaguaTrial(),jingxieLionTrial(),jingxieVineTrial()]){
  const m=newMatch(old,0),f=project(m.state).jingxie;
  expect(f.rescueEnabled).toBeUndefined();expect(f.rescueOffer).toBeUndefined();
  expect(()=>restore(mode,encode(m))).toThrow();expect(()=>restore(old,encode(live))).toThrow();
 }
 expect(()=>checkScenario({...mode,id:"identity-pilot-7-5-"+maJunVersion})).toThrow();
 expect(pilotRegistry.get(maJunVersion)).toBeUndefined();
});
