import {expect,test} from "nsh/test";
import {pilotIdentity,pilotRegistry} from "../standard/hero-pilot.ts";
import {checkScenario} from "../engine/cards.ts";
import {newMatch,encode,restore} from "../engine/index.ts";
import {pilotRoster} from "../engine/generated.ts";
import {jieDaiHero,jieDaiRide,jieDaiAmbush} from "../engine/abilities/h2-jie-dai-binding.ts";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";

test("classic Jie Ma Dai remains a separate 35820 version from the old 1541 scope",()=>{
 const key=jieDaiHero.versionKey,mode=pilotIdentity(5,key),old=pilotIdentity(5,"msgs-1541-classic");
 assertPilotRosterContract();
 expect(pilotRoster.slice(50,52).map(r=>r.name)).toEqual(["msgs-12848-classic",key]);
 expect(pilotRoster.slice(52,54).map(r=>r.name)).toEqual(["msgs-2224-classic","msgs-3120-classic"]);
 expect(pilotRegistry.get(key)).toMatchObject({versionKey:key,name:"界马岱",version:"经典"});
 expect(pilotRegistry.get("msgs-1541-classic")).toMatchObject({name:"马岱"});
 expect(mode.identity?.generals.find(h=>h.versionKey===key)).toMatchObject({name:"界马岱",revision:35820,skills:[jieDaiRide.key,jieDaiAmbush.key]});
 expect(()=>pilotIdentity(4,key)).toThrow();
 expect(()=>pilotIdentity(5,key,"not an allowed rule pack")).toThrow();
 expect(()=>checkScenario({...mode,id:old.id})).toThrow();
 expect(()=>restore(old,encode(newMatch(mode,1)))).toThrow();
});
