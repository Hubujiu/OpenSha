import {expect,test} from "nsh/test";
import {pilotRoster,trialRoster,roster} from "../engine/generated.ts";
import {pilotKeys,pilotRegistry,pilotIdentity} from "../standard/hero-pilot.ts";
import {jinglueTrial} from "../standard/jinglue-pilot.ts";
import {jinglueVersion} from "../engine/abilities/jinglue.ts";
import {identity} from "../standard/identity.ts";
import {newMatch,encode,restore} from "../engine/index.ts";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";

test("Jinglue-only trial never enters all 47 registered identity pilots or default roster",()=>{
 assertPilotRosterContract();
 expect(pilotRoster.length).toBe(47);
 expect(pilotRoster.some(h=>String(h.name)===jinglueVersion)).toBe(false);
 expect(pilotKeys.includes(jinglueVersion)).toBe(false);
 expect(pilotRegistry.get(jinglueVersion)).toBe(undefined);
 expect(()=>pilotIdentity(5,jinglueVersion)).toThrow();
 expect(trialRoster).toEqual([{name:jinglueVersion,hp:4,gender:"男",faction:"魏",skills:[jinglueVersion+"/sk-2245",jinglueVersion+"/sk-2246",jinglueVersion+"/sk-2247"]},{name:"msgs-1190-classic",hp:3,gender:"男",faction:"魏",skills:["缜略","间书","拥嫡"]}]);
 const mode=jinglueTrial(),cfg=mode.identity!,h=cfg.generals.at(-1)!;
 expect(cfg.generals.slice(0,-1)).toEqual(roster);
 expect(h).toMatchObject({versionKey:jinglueVersion,name:"司马师",revision:41555,hp:4});
 const m=newMatch(mode,0);
 expect(encode(restore(mode,encode(m)))).toBe(encode(m));
 expect(()=>restore(identity(5),encode(m))).toThrow();
 expect(()=>newMatch({...mode,id:"identity-1-5"},0)).toThrow();
 expect(()=>newMatch({...mode,identity:{...cfg,generals:[...cfg.generals.slice(1,-1),h]}},0)).toThrow();
 const forgedRevision={...h,revision:0};
 expect(()=>newMatch({...mode,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),forgedRevision]}},0)).toThrow();
 expect(()=>newMatch({...mode,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),{...h,versionKey:undefined}]}},0)).toThrow();
});
