import {expect,test} from "nsh/test";
import {jinglueTrial} from "../standard/jinglue-pilot.ts";
import {jinglueVersion,jinglueIdentity,jinglueSelfIdentity} from "../engine/abilities/jinglue.ts";
import {pilotIdentity,pilotRegistry} from "../standard/hero-pilot.ts";
import {newMatch,restore,encode} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";

test("Jinglue self trial is explicit, cannot cross-load other-role saves or register as finished pilot",()=>{
 const v1=jinglueTrial(),v2=jinglueTrial(true);
 expect(v1.id).toBe(jinglueIdentity);expect(v2.id).toBe(jinglueSelfIdentity);
 expect(v1.identity).toEqual(v2.identity);
 expect(pilotRegistry.get(jinglueVersion)).toBe(undefined);
 expect(()=>pilotIdentity(5,jinglueVersion)).toThrow();
 const a=newMatch(v1,0),b=newMatch(v2,0);
 expect(project(a.state).pilot.jinglue?.selfTrial).toBe(undefined);
 expect(project(b.state).pilot.jinglue?.selfTrial).toBe(true);
 expect(encode(restore(v2,encode(b)))).toBe(encode(b));
 expect(()=>restore(v2,encode(a))).toThrow();
 expect(()=>restore(v1,encode(b))).toThrow();
 expect(()=>newMatch({...v2,id:"identity-1-5"},0)).toThrow();
});
