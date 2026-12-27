import {expect,test} from "nsh/test";
import {jingxieVineTrial} from "../standard/jingxie-vine-pilot.ts";
import {jingxieLionTrial} from "../standard/jingxie-lion-pilot.ts";
import {jingxieBaguaTrial} from "../standard/jingxie-bagua-pilot.ts";
import {jingxieShieldTrial} from "../standard/jingxie-shield-pilot.ts";
import {jingxieCrossbowTrial} from "../standard/jingxie-crossbow-pilot.ts";
import {newMatch,encode,restore} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {checkScenario} from "../engine/cards.ts";
import {maJunVersion} from "../engine/abilities/jingxie-overlay.ts";
import {pilotRegistry} from "../standard/hero-pilot.ts";
test("Vine v5 sealed trial preserves older save identities and scope",()=>{
 const mode=jingxieVineTrial(),live=newMatch(mode,0);
 const frame=project(live.state).jingxie;expect(frame.vineEnabled).toBe(true);expect(frame.lionEnabled).toBe(true);expect(frame.baguaEnabled).toBe(true);expect(frame.shieldEnabled).toBe(true);
 for(const old of [jingxieCrossbowTrial(),jingxieShieldTrial(),jingxieBaguaTrial(),jingxieLionTrial()]){
  const before=newMatch(old,0);expect(project(before.state).jingxie.vineEnabled).toBeUndefined();
  expect(()=>restore(mode,encode(before))).toThrow();expect(()=>restore(old,encode(live))).toThrow();
 }
 expect(()=>checkScenario({...mode,id:"identity-pilot-7-5-"+maJunVersion})).toThrow();
 expect(pilotRegistry.get(maJunVersion)).toBeUndefined();
});
