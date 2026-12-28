import {expect,test} from "nsh/test";
import {newMatch,submit,trySubmit,encode,restore,perspective} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {chunHero,chunSkill,chunRange} from "./collection-reference.ts";
import {chunDecision} from "./h4b-chun-policy.ts";
const mode=pilotIdentity(5,chunHero.versionKey);
test("[sk-2476] 缮甲 real identity selection, exact discard cost and private restore",()=>{
  let m=newMatch(mode,0);
  while(m.state.prompt&&m.state.revision<200){
    const a=chunDecision(m.state,"both",true);
    if(a.type==="activate"&&a.name===chunSkill.key)break;
    m=submit(m,a);
  }
  const a=chunDecision(m.state,"both",true),g=m.state;
  expect(a).toMatchObject({type:"activate",name:chunSkill.key});
  expect(g.players[a.actor].general?.versionKey).toBe(chunHero.versionKey);
  expect(trySubmit(m,{actor:a.actor,at:a.at,type:"activate",name:"缮甲"}).accepted).toBe(false);
  const t=submit(m,a),f=project(t.state),s=project(g);
  expect(f.pilot.collection?.cost).toBe(3-(s.people[s.owner].equipmentExits??0));
  expect(f.pilot.collection?.stage).toBe("pay");
  expect(perspective(t.state,(a.actor+1)%5).actions).toHaveLength(0);
  expect(restore(mode,encode(t)).state).toEqual(t.state);
  const one=submit(t,chunDecision(t.state,"both",true));
  expect(project(one.state).pilot.collection?.selected.length).toBe(1);
  expect(()=>certify(s,{...f,people:f.people.map((p,i)=>i===f.owner?{...p,equipmentExits:1}:p)},command(a))).toThrow();
  expect(()=>certify(s,{...f,flags:[...f.flags,chunRange]},command(a))).toThrow();
});
test("[sk-2476] actual identity noncounted virtual slash on the first live accepted window",()=>{
  let m=newMatch(mode,0),events=0;
  while(m.state.prompt&&m.state.revision<1000){
    const a=chunDecision(m.state,"both",true),g=m.state;
    m=submit(m,a);
    events+=m.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===chunHero.versionKey).length;
    if(g.prompt?.kind==="pick"&&g.prompt.title==="缮甲 · 使用一张杀"){
      expect(m.state.modes).toContain(3);expect(m.state.turn.attacks).toBe(g.turn.attacks);
      expect(events).toBeGreaterThan(0);return;
    }
  }
  throw Error("No live accepted virtual slash");
});

test("Classic Cao Chun binds unique exact version and standard five-seat identity",()=>{
 const table=pilotIdentity(5,chunHero.versionKey),cfg=table.identity!,h=cfg.generals.at(-1)!;
 expect(h).toMatchObject({versionKey:chunHero.versionKey,name:chunHero.name,revision:chunHero.revision,hp:4,gender:"男",faction:"魏",skills:[chunSkill.key]});
 for(const changed of [{...h,revision:0},{...h,skills:[]},{...h,versionKey:"msgs-2475-alt"}])
   expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),changed]}},1)).toThrow();
 expect(()=>pilotIdentity(4,chunHero.versionKey)).toThrow();expect(()=>pilotIdentity(5,chunHero.versionKey,"{}")).toThrow();expect(()=>pilotIdentity(5,chunHero.name)).toThrow();
 const other=pilotIdentity(5,"msgs-13676-classic").identity!.generals.at(-1)!;
 expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals,other]}},1)).toThrow();
 const opened=newMatch(table,1);expect(encode(restore(table,encode(opened)))).toBe(encode(opened));
});
