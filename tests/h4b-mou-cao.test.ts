import {expect,test} from "nsh/test";
import {newMatch,submit,restore,encode,trySubmit,perspective} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {mouCao,mouJian,mouQing,mouHu,suitMask} from "./h4b-mou-cao-data.ts";
import {mouCaoDecision} from "./h4b-mou-cao-policy.ts";
import {yieldBetweenActions} from "./yield.ts";
const mode=pilotIdentity(5,mouCao.versionKey);
async function until(tag:string,seed=1,initial=2){
 let m=newMatch(mode,seed);
 while(m.state.prompt&&project(m.state).pilot.tag!==tag){
  m=submit(m,mouCaoDecision(m.state,initial,true,true));
  if(m.state.revision%24===0)await yieldBetweenActions();
 }
 if(project(m.state).pilot.tag!==tag)throw Error("Missing "+tag);
 await yieldBetweenActions();
 return m;
}
const decision=(g:Parameters<typeof mouCaoDecision>[0])=>mouCaoDecision(g,2,true,true);
test("[sk-4644] Mou Cao Cao marks 0, 1, 2 and real recovery receipt",async()=>{
 const opening=await until("claim-initial"),g=opening.state,f=project(g);
 for(const i of [0,1,2]){const r=submit(opening,mouCaoDecision(g,i,true,true));expect(project(r.state).pilot.claimLedger!.seats[0].meter).toBe(i);}
 const m=await until("claim-reclaim",0,0),b=project(m.state),a=decision(m.state);
 expect(b.pilot.claimLedger!.seats[0].meter).toBe(0);expect(b.pilot.claimLedger!.window!.cards.length).toBeGreaterThan(0);
 const refused=submit(m,mouCaoDecision(m.state,0,false,false));
 expect(refused.state.events.filter(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.skillId===mouJian.id)).toHaveLength(0);
 const r=submit(m,a);expect(r.state.events.filter(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.skillId===mouJian.id)).toHaveLength(1);
 expect(restore(mode,encode(r)).state).toEqual(r.state);expect(trySubmit(r,a).accepted).toBe(false);expect(f.pilot.claimLedger!.seats[0].meter!==null).toBe(false);
});
test("[sk-4645] Mou Cao Cao full suit payment and private suit selection",async()=>{
 const m=await until("claim-pay"),g=m.state,f=project(g),a=decision(g);
 if(a.type!=="choose")throw Error("Expected menu decision");
 const paid=g.players[a.actor].hand.filter(id=>suitMask(f.pilot.claimLedger!.window!.choices[a.index]).includes(g.scenario.cards[id].suit));
 const r=submit(m,a),b=project(r.state);expect(b.pilot.claimLedger!.window!.paid).toEqual(paid);
 expect(r.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId===mouQing.id)).toHaveLength(1);
 expect(()=>certify(f,{...b,pilot:{...b.pilot,claimLedger:{...b.pilot.claimLedger!,window:{...b.pilot.claimLedger!.window!,paid:[]}}}},command(a))).toThrow();
 const look=submit(r,decision(r.state));const viewer=(a.actor+1)%5;
 expect(perspective(look.state,viewer).actions).toHaveLength(0);expect(perspective(look.state,viewer).prompt).toMatchObject({kind:"pick",options:[]});
 expect(restore(mode,encode(look)).state).toEqual(look.state);
});
test("[sk-4646] Mou Cao Cao lord-only real transfer and decline",async()=>{
 const m=await until("claim-redirect"),g=m.state,f=project(g),a=decision(g);
 if(a.type!=="choose")throw Error("Expected transfer decision");
 expect(g.players[a.actor].role).toBe("主公");const target=f.pilot.claimLedger!.window!.choices[a.index]-1;
 expect(g.players[target].general?.faction).toBe("魏");
 const declined=submit(m,mouCaoDecision(g,2,false,false));
 expect(declined.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId===mouHu.id)).toHaveLength(0);
 const r=submit(m,a),t=project(r.state);expect(t.pilot.applied![0].target).toBe(target);
 expect(t.pilot.claimLedger!.seats[0].round).toBe(f.round);expect(r.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId===mouHu.id)).toHaveLength(1);
 expect(trySubmit(r,a).accepted).toBe(false);expect(restore(mode,encode(r)).state).toEqual(r.state);
});
