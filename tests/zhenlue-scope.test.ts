import {expect,test} from "nsh/test";
import {newMatch,restore,encode} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {pilotRoster,trialRoster,roster} from "../engine/generated.ts";
import {identity} from "../standard/identity.ts";
import {pilotRegistry,pilotIdentity} from "../standard/hero-pilot.ts";
import {yongdiTrial} from "../standard/yongdi-pilot.ts";
import {jianshuTrial} from "../standard/jianshu-pilot.ts";
import {zhenlueTrial} from "../standard/zhenlue-pilot.ts";
import {yongdiHero,yongdiVersion,zhenlueIdentity} from "../engine/abilities/yongdi-binding.ts";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";

test("ZhenLue remains exact separate SP Jia Xu provenance scope, not a registered or combined identity",()=>{
 assertPilotRosterContract();expect(pilotRoster.length).toBe(47);expect(trialRoster.length).toBe(2);
 expect(pilotRegistry.get(yongdiVersion)).toBe(undefined);
 expect(()=>pilotIdentity(5,yongdiVersion)).toThrow();
 const mode=zhenlueTrial(),cfg=mode.identity!;
 expect(mode.id).toBe(zhenlueIdentity);expect(cfg.generals.slice(0,-1)).toEqual(roster);expect(cfg.generals.at(-1)).toEqual(yongdiHero);
 const m=newMatch(mode,1),save=encode(m);
 expect(project(m.state).pilot.zhenlue).toEqual({active:[],created:[],vetoes:[],windows:[]});
 expect(project(m.state).pilot.jianshu).toBe(undefined);expect(project(m.state).pilot.yongdi).toBe(undefined);
 expect(encode(restore(mode,save))).toBe(save);
 for(const other of [identity(5),yongdiTrial(),jianshuTrial()]){
  const old=newMatch(other,1);expect(project(old.state).pilot.zhenlue).toBe(undefined);
  expect(()=>restore(other,save)).toThrow();expect(()=>restore(mode,encode(old))).toThrow();
 }
 expect(()=>newMatch({...mode,id:"identity-1-5"},1)).toThrow();
 const forged={...yongdiHero,revision:0};
 expect(()=>newMatch({...mode,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),forged]}},1)).toThrow();
});
