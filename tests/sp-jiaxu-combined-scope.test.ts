import {expect,test} from "nsh/test";
import {newMatch,restore,encode} from "../engine/index.ts";
import {project,checkOpening,checkFrame} from "../engine/kernel.ts";
import {pilotRoster,trialRoster,roster} from "../engine/generated.ts";
import {identity} from "../standard/identity.ts";
import {pilotRegistry,pilotIdentity} from "../standard/hero-pilot.ts";
import {yongdiTrial} from "../standard/yongdi-pilot.ts";
import {jianshuTrial} from "../standard/jianshu-pilot.ts";
import {zhenlueTrial} from "../standard/zhenlue-pilot.ts";
import {spJiaXuCombined} from "../standard/sp-jiaxu-combined.ts";
import {yongdiHero,yongdiVersion,spCombinedIdentity} from "../engine/abilities/yongdi-binding.ts";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";
test("combined partial SP Jia Xu has one explicit isolated opening and immutable separate saves",()=>{
 assertPilotRosterContract();expect(pilotRoster.length).toBe(47);expect(trialRoster.length).toBe(2);
 expect(pilotRegistry.get(yongdiVersion)).toBe(undefined);
 expect(()=>pilotIdentity(5,yongdiVersion)).toThrow();
 const mode=spJiaXuCombined(),cfg=mode.identity!;
 expect(mode.id).toBe(spCombinedIdentity);expect(cfg.generals.slice(0,-1)).toEqual(roster);expect(cfg.generals.at(-1)).toEqual(yongdiHero);
 const m=newMatch(mode,2),s=project(m.state),save=encode(m);
 expect(s.pilot.spCombined).toBe(true);expect(s.pilot.yongdi).toEqual({grant:[],menu:[]});
 expect(s.pilot.jianshu).toEqual({stage:"",card:0,left:0,menu:[],receipt:null});
 expect(s.pilot.zhenlue).toEqual({active:[],created:[],vetoes:[],windows:[]});
 checkOpening(s);checkFrame(s);expect(encode(restore(mode,save))).toBe(save);
 for(const other of [identity(5),yongdiTrial(),jianshuTrial(),zhenlueTrial()]){
  const old=newMatch(other,2),f=project(old.state);expect(f.pilot.spCombined).toBe(undefined);
  expect(()=>checkOpening({...f,pilot:{...f.pilot,spCombined:true}})).toThrow();
  expect(()=>restore(other,save)).toThrow();expect(()=>restore(mode,encode(old))).toThrow();
 }
 expect(()=>checkOpening({...s,pilot:{...s.pilot,spCombined:false}})).toThrow();
 expect(()=>checkOpening({...s,pilot:{...s.pilot,zhenlue:undefined}})).toThrow();
 expect(()=>checkOpening({...s,pilot:{...s.pilot,jianshu:undefined}})).toThrow();
 expect(()=>checkOpening({...s,pilot:{...s.pilot,yongdi:undefined}})).toThrow();
 expect(()=>newMatch({...mode,id:"identity-1-5"},2)).toThrow();
 const forged={...yongdiHero,revision:0};expect(()=>newMatch({...mode,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),forged]}},2)).toThrow();
});
