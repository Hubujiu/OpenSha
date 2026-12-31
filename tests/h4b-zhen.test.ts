import {yieldBetweenActions} from "./yield.ts";
import {test,expect} from "nsh/test";
import {newMatch,submit,trySubmit,restore,encode,perspective} from "../engine/index.ts";
import {project,command,authorize,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {zhenHero,luoSkill,qingguoSkill} from "./collection-reference.ts";
import {zhenDecision} from "./h4b-zhen-policy.ts";
import {isBlack} from "../engine/cards.ts";
const mode=pilotIdentity(5,zhenHero.versionKey);
test("[sk-12406] 谋洛神 actual private reveal, exact material and decline",()=>{
 let m=newMatch(mode,0);
 while(m.state.prompt&&project(m.state).pilot.collection?.stage!=="start")m=submit(m,zhenDecision(m.state,true));
 const q=m.state.prompt!;
 expect(q.kind).toBe("pick");
 expect(m.state.players[q.actor].general?.versionKey).toBe(zhenHero.versionKey);
 const before=project(m.state),a=zhenDecision(m.state,true);
 const declined=submit(m,zhenDecision(m.state,false));
 expect(declined.state.events.filter(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.skillId===luoSkill.id)).toHaveLength(0);
 const offered=submit(m,a),after=project(offered.state);
 expect(after.pilot.collection?.stage).toBe("show");
 expect(offered.state.events.filter(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.skillId===luoSkill.id)).toHaveLength(1);
 expect(perspective(offered.state,(offered.state.prompt!.actor+1)%5).actions).toHaveLength(0);
 expect(restore(mode,encode(offered)).state).toEqual(offered.state);
 expect(()=>certify(before,{...after,pilot:{...after.pilot,collection:{...after.pilot.collection!,seats:[...after.pilot.collection!.seats].reverse()}}},command(a))).toThrow();
});
test("[sk-12406] 谋洛神 actual retained exempt discard rejects the protected cost",()=>{
 let m=newMatch(mode,0);
 while(m.state.prompt&&m.state.revision<1200){
  const g=m.state,q=g.prompt!,f=project(g),a=zhenDecision(g,true);
  if(q.kind==="discard"&&(f.people[f.owner].heldExempt??[]).length&&g.players[q.actor].general?.versionKey===zhenHero.versionKey){
    expect(()=>authorize(f,{...command(a),costs:[(f.people[f.owner].heldExempt??[])[0]]})).toThrow();
    return;
  }
  m=submit(m,a);
 }
 throw Error("No actual retained exempt discard window");
});

test("[sk-12407] 谋倾国 actual accepted black hand dodge, red hand and stale command negative",async()=>{
 let m=newMatch(mode,0);
 while(m.state.prompt&&m.state.revision<1200){
   const g=m.state,a=zhenDecision(g,true);
   if(g.players[a.actor].general?.versionKey===zhenHero.versionKey&&a.type==="respond"&&a.as==="闪"){
     expect(g.players[a.actor].hand).toContain(a.card);
     expect(isBlack(g.scenario.cards[a.card])).toBe(true);
     const red=g.players[a.actor].hand.find(id=>!isBlack(g.scenario.cards[id]));
     if(red!==undefined)expect(trySubmit(m,{...a,card:red}).accepted).toBe(false);
     const r=submit(m,a);
     expect(r.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId===qingguoSkill.id)).toHaveLength(1);
     expect(trySubmit(r,a).accepted).toBe(false);
     return;
   }
   m=submit(m,a);
   if(m.state.revision%32===0)await yieldBetweenActions();
 }
 throw Error("No real black-hand response");
});

test("Mou Zhen Ji exemptions never expose hand IDs in any player's perspective",()=>{
 let m=newMatch(mode,0);
 while(m.state.prompt&&m.state.revision<1200){
   const g=m.state,f=project(g);
   if((f.people[f.owner].heldExempt??[]).length){
     const owner=g.players.find(p=>p.general?.versionKey===zhenHero.versionKey)!;
     for(const viewer of g.players)expect("heldExempt" in perspective(g,viewer.seat).players[owner.seat]).toBe(false);
     return;
   }
   m=submit(m,zhenDecision(g,true));
 }
 throw Error("No real exempt hand card");
});

test("Mou Zhen Ji appends one exact pilot without altering earlier names or modes",()=>{
 const table=pilotIdentity(5,zhenHero.versionKey),cfg=table.identity!,h=cfg.generals.at(-1)!;
 expect(h).toMatchObject({versionKey:zhenHero.versionKey,name:zhenHero.name,revision:zhenHero.revision,hp:3,gender:"女",faction:"魏",skills:[luoSkill.key,qingguoSkill.key]});
 for(const changed of [{...h,revision:0},{...h,skills:[]},{...h,versionKey:"msgs-12405-alt"}])
   expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),changed]}},1)).toThrow();
 expect(()=>pilotIdentity(4,zhenHero.versionKey)).toThrow();
 expect(()=>pilotIdentity(5,zhenHero.versionKey,"{}")).toThrow();
 expect(()=>pilotIdentity(5,zhenHero.name)).toThrow();
 const other=pilotIdentity(5,"msgs-13676-classic").identity!.generals.at(-1)!;
 expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals,other]}},1)).toThrow();
 const opened=newMatch(table,1);expect(encode(restore(table,encode(opened)))).toBe(encode(opened));
});
