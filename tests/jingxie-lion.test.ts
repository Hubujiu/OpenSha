import {expect,test} from "nsh/test";
import {jingxieLionTrial} from "../standard/jingxie-lion-pilot.ts";
import {jingxieBaguaTrial} from "../standard/jingxie-bagua-pilot.ts";
import {jingxieCrossbowTrial} from "../standard/jingxie-crossbow-pilot.ts";
import {jingxieShieldTrial} from "../standard/jingxie-shield-pilot.ts";
import {newMatch,encode,restore} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {checkScenario} from "../engine/cards.ts";
import {pilotRegistry} from "../standard/hero-pilot.ts";
import {maJunVersion} from "../engine/abilities/jingxie-overlay.ts";
import {upgradedLion} from "../engine/abilities/jingxie-lion.ts";
test("Lion v4 is an explicit sealed trial; older saves and scope flags unchanged",()=>{
 const m=jingxieLionTrial(),live=newMatch(m,0);
 const f=project(live.state);
 expect(f.jingxie.lionEnabled).toBe(true);expect(f.jingxie.baguaEnabled).toBe(true);
 expect(f.jingxie.shieldEnabled).toBe(true);expect(upgradedLion(live.state,153)).toBe(false);
 expect(upgradedLion(live.state,150)).toBe(false);
 for(const old of [jingxieCrossbowTrial(),jingxieShieldTrial(),jingxieBaguaTrial()]){
  const s=newMatch(old,0);expect(project(s.state).jingxie.lionEnabled).toBeUndefined();
  expect(()=>restore(m,encode(s))).toThrow();expect(()=>restore(old,encode(live))).toThrow();
 }
 expect(()=>checkScenario({...m,id:"identity-pilot-6-5-"+maJunVersion})).toThrow();
 expect(()=>checkScenario({...m,id:"identity-5"})).toThrow();
 expect(pilotRegistry.get(maJunVersion)).toBeUndefined();
});
