import {expect,test} from "nsh/test";
import {newMatch,restore,encode} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {pilotRoster,trialRoster,roster} from "../engine/generated.ts";
import {identity} from "../standard/identity.ts";
import {pilotRegistry,pilotKeys,pilotIdentity} from "../standard/hero-pilot.ts";
import {yongdiTrial} from "../standard/yongdi-pilot.ts";
import {yongdiHero,yongdiVersion,yongdiIdentity} from "../engine/abilities/yongdi-binding.ts";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";

test("Only the explicit, incomplete Yongdi-Hujia source trial may contain the frozen SP Jia Xu",()=>{
 assertPilotRosterContract();
 expect(pilotRoster.length).toBe(47);
 expect(pilotKeys.includes(yongdiVersion)).toBe(false);
 expect(pilotRegistry.get(yongdiVersion)).toBe(undefined);
 expect(()=>pilotIdentity(5,yongdiVersion)).toThrow();
 expect(trialRoster[0]).toEqual({name:"msgs-2211-classic",hp:4,gender:"男",faction:"魏",skills:["msgs-2211-classic/sk-2245","msgs-2211-classic/sk-2246","msgs-2211-classic/sk-2247"]});
 expect(trialRoster[1]).toEqual({name:yongdiVersion,hp:3,gender:"男",faction:"魏",skills:["缜略","间书","拥嫡"]});
 const mode=yongdiTrial(),cfg=mode.identity!;
 expect(mode.id).toBe(yongdiIdentity);expect(cfg.generals.slice(0,-1)).toEqual(roster);expect(cfg.generals.at(-1)).toEqual(yongdiHero);
 const m=newMatch(mode,2),save=encode(m),legacy=identity(5),old=encode(newMatch(legacy,11));
 expect(project(m.state).pilot.yongdi).toEqual({grant:[],menu:[]});
 expect(project(newMatch(legacy,11).state).pilot.yongdi).toBe(undefined);
 expect(encode(restore(mode,save))).toBe(save);
 expect(()=>restore(legacy,save)).toThrow();expect(()=>restore(mode,old)).toThrow();
 expect(()=>newMatch({...mode,id:"identity-1-5"},2)).toThrow();
 expect(()=>newMatch({...mode,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),{...yongdiHero,revision:0}]}},2)).toThrow();
 expect(()=>newMatch({...mode,identity:{...cfg,generals:[...cfg.generals.slice(1)]}},2)).toThrow();
});
