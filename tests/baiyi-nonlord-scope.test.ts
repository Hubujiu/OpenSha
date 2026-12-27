import {expect,test} from "nsh/test";
import {baiyiTrial} from "../standard/baiyi-pilot.ts";
import {identity} from "../standard/identity.ts";
import {jinglueTrial} from "../standard/jinglue-pilot.ts";
import {seatRingTrial} from "../standard/seat-ring-pilot.ts";
import {pilotIdentity,pilotRegistry} from "../standard/hero-pilot.ts";
import {jinglueVersion} from "../engine/abilities/jinglue.ts";
import {baiyiSeatRingId} from "../engine/seat-ring.ts";
import {project} from "../engine/kernel.ts";
import {newMatch,restore,encode} from "../engine/index.ts";

test("The limited two-non-lord Baiyi trial is explicit and rejects cross-scope saves",()=>{
 const mode=baiyiTrial(),m=newMatch(mode,0),save=encode(m);
 expect(mode.id).toBe(baiyiSeatRingId);
 expect(project(m.state).seatRing).toEqual([0,1,2,3,4]);
 expect(project(m.state).pilot.baiyi).toEqual({spent:false,stage:"",first:0,menu:[]});
 expect(encode(restore(mode,save))).toBe(save);
 expect(pilotRegistry.get(jinglueVersion)).toBe(undefined);
 expect(()=>pilotIdentity(5,jinglueVersion)).toThrow();
 for(const other of [identity(5),jinglueTrial(),jinglueTrial(true),seatRingTrial()]){
  expect(()=>restore(other,save)).toThrow();
  expect(()=>restore(mode,encode(newMatch(other,0)))).toThrow();
 }
 expect(()=>newMatch({...mode,seatRing:[0,2,1,3,4]},0)).toThrow();
 expect(()=>newMatch({...mode,id:"identity-1-5"},0)).toThrow();
});
