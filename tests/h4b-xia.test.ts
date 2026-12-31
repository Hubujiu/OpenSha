import {expect,test} from "nsh/test";
import {newMatch,submit,restore,encode,trySubmit,perspective} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {xiaHero,shensu,zhengzi} from "./h4b-xia-data.ts";
import {xiaDecision} from "./h4b-xia-policy.ts";
const mode=pilotIdentity(5,xiaHero.versionKey);
function until(tag:string){let m=newMatch(mode,9);while(m.state.prompt&&project(m.state).pilot.tag!==tag)m=submit(m,xiaDecision(m.state,7,true));return m;}
test("[sk-14402] Mou Xiahou plan overlap, decline, virtual slash and private choice",()=>{
 const m=until("phasePlan"),g=m.state,a=xiaDecision(g,7,true),before=project(g),declined=submit(m,xiaDecision(g,0,false));
 expect(declined.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId===shensu.id)).toHaveLength(0);
 const active=submit(m,a),f=project(active.state),h=a.actor;
 expect(f.pilot.phaseAccount!.mask).toBe(7);expect(f.pilot.phaseAccount!.skipped).toEqual([1,2,3,4]);
 expect(f.people[h].edits.filter(e=>e.kind===5)).toHaveLength(1);
 expect(f.people[h].edits.filter(e=>e.kind===4)).toHaveLength(0);
 const wrong={...f,people:f.people.map((p,i)=>i===h?{...p,edits:p.edits.map(e=>e.kind===5?{...e,kind:4}:e)}:p)};
 expect(()=>certify(before,wrong,command(a))).toThrow();
 expect(perspective(active.state,(h+1)%5).actions).toHaveLength(0);
 expect(restore(mode,encode(active)).state).toEqual(active.state);
 expect(()=>certify(before,{...f,pilot:{...f.pilot,phaseAccount:{...f.pilot.phaseAccount!,mask:3}}},command(a))).toThrow();
 const slash=xiaDecision(active.state,7,true),after=submit(active,slash),s=project(after.state);
 expect(s.modes).toContain(3);expect(s.usage.attacks).toBe(f.usage.attacks);
 expect(trySubmit(after,slash).accepted).toBe(false);
 expect(after.state.events.filter(e=>e.seq>active.state.sequence&&e.type==="skill"&&e.origin?.skillId===shensu.id)).toHaveLength(1);
});
test("[sk-14401] Mou Xiahou real damage threshold, restore and decline",()=>{
 const m=until("phaseSettle"),g=m.state,a=xiaDecision(g,7,true),f=project(g),h=a.actor;
 expect(f.pilot.phaseAccount!.harm).toBeGreaterThanOrEqual(g.players[h].hp);
 const declined=submit(m,xiaDecision(g,7,false));
 expect(declined.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId===zhengzi.id)).toHaveLength(0);
 const active=submit(m,a),s=project(active.state);
 expect(s.people[h].edits.filter(e=>e.kind===6)).toHaveLength(1);
 expect(s.people[h].status.faceDown).toBe(false);expect(s.people[h].status.linked).toBe(false);
 expect(active.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId===zhengzi.id)).toHaveLength(1);
 expect(restore(mode,encode(active)).state).toEqual(active.state);
});

test("Mou Xiahou Yuan exact registration does not alias Qingjian or Cao Ren",()=>{
 const table=pilotIdentity(5,xiaHero.versionKey),config=table.identity!,h=config.generals.at(-1)!;
 expect(h).toMatchObject({versionKey:xiaHero.versionKey,name:xiaHero.name,revision:40986,hp:4,skills:[shensu.key,zhengzi.key]});
 expect(()=>pilotIdentity(4,xiaHero.versionKey)).toThrow();
 expect(()=>pilotIdentity(5,xiaHero.versionKey,"{}")).toThrow();
 expect(()=>pilotIdentity(5,xiaHero.versionKey+"-alt")).toThrow();
 expect(()=>pilotIdentity(5,xiaHero.name)).toThrow();
 for(const key of ["msgs-13676-classic","msgs-1990-classic"]){
  const other=pilotIdentity(5,key).identity!.generals.at(-1)!;
  expect(other.versionKey).toBe(key);
  expect(()=>newMatch({...table,identity:{...config,generals:[...config.generals,other]}},1)).toThrow();
 }
 const bad={...h,revision:0};
 expect(()=>newMatch({...table,identity:{...config,generals:[...config.generals.slice(0,-1),bad]}},1)).toThrow();
 const m=newMatch(table,1);expect(encode(restore(table,encode(m)))).toBe(encode(m));
});
