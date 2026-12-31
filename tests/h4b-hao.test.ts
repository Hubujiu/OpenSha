import {test,expect} from "nsh/test";
import {newMatch,submit,trySubmit,encode,restore,restoreAsync,perspective} from "../engine/index.ts";
import {yieldBetweenActions} from "./yield.ts";
import {project,certify,command} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {haoHero,haoSkill,haoDelta} from "./h4b-hao-reference.ts";
import {haoDecision} from "./h4b-hao-policy.ts";
import {rule} from "../engine/vm.ts";
const mode=pilotIdentity(5,haoHero.versionKey);

test("[sk-2649] candidate 镇骨 draw cap differs from unchanged legacy discard cap",()=>{
  expect(haoHero.sourceVerified).toBe(true);
  expect(haoDelta(7,8)).toBe(-1);
  expect(haoDelta(7,6)).toBe(0);
  expect(haoDelta(8,3)).toBe(2);
  expect(rule("equalize",5,7,8)).toBe(-3);
  expect(rule("equalize",5,7,6)).toBe(-1);
  for(let p=0;p<=12;p++)for(let q=0;q<=12;q++){
    const n=haoDelta(p,q);
    expect(q+n).toBe(q>p?p:Math.max(q,Math.min(5,p)));
  }
});

test("[sk-2649] real identity private selection and two separate closing orders",async()=>{
  let m=newMatch(mode,0);
  while(m.state.prompt&&project(m.state).pilot.tag!=="orderChoice"){
    m=submit(m,haoDecision(m.state,"draw"));
    if(m.state.revision%16===0)await yieldBetweenActions();
  }
  const q=m.state.prompt!;
  expect(q.kind).toBe("pick");
  expect(m.state.players[q.actor].general?.versionKey).toBe(haoHero.versionKey);
  expect(perspective(m.state,(q.actor+1)%5).actions).toHaveLength(0);
  expect((await restoreAsync(mode,encode(m))).state).toEqual(m.state);
  if(q.kind!=="pick")throw Error("Missing prompt");
  const declined=submit(m,{type:"choose",actor:q.actor,at:m.state.revision,index:q.options.length-1});
  expect(project(declined.state).pilot.handOrders).toHaveLength(0);
  expect(declined.state.events.filter(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.versionKey===haoHero.versionKey)).toHaveLength(0);
  const a=haoDecision(m.state,"draw"),before=project(m.state),next=submit(m,a),after=project(next.state);
  expect(after.pilot.handSettlements.length).toBeGreaterThan(0);
  const r=after.pilot.handSettlements[0];
  expect(r.turn).toBe(r.orderTurn);
  expect(trySubmit(next,a).accepted).toBe(false);
  expect(()=>certify(before,{...after,pilot:{...after.pilot,handSettlements:[{...r,delta:r.delta+1}]}},command(a))).toThrow();
  expect(next.state.events.filter(e=>e.seq>m.state.sequence&&e.type==="skill"&&e.origin?.skillId===haoSkill.id)).toHaveLength(1);
  m=next;
  let later=0;
  while(m.state.prompt&&m.state.revision<1000&&later===0){
    const g=m.state;
    m=submit(m,haoDecision(g,"draw"));
    if(m.state.revision%16===0)await yieldBetweenActions();
    later+=project(m.state).pilot.handSettlements.filter(x=>!x.expired&&x.orderTurn===r.orderTurn&&x.turn>x.orderTurn&&x.target===r.target).length;
  }
  expect(later).toBe(1);
});

test("Classic Hao Zhao binds only the exact frozen version and standard identity",()=>{
 const table=pilotIdentity(5,haoHero.versionKey),cfg=table.identity!,h=cfg.generals.at(-1)!;
 expect(h).toMatchObject({versionKey:haoHero.versionKey,name:haoHero.name,revision:haoHero.revision,hp:4,gender:"男",faction:"魏",skills:[haoSkill.key]});
 for(const changed of [{...h,revision:0},{...h,skills:[]},{...h,versionKey:"msgs-2611-alt"}])
   expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),changed]}},1)).toThrow();
 expect(()=>pilotIdentity(4,haoHero.versionKey)).toThrow();expect(()=>pilotIdentity(5,haoHero.versionKey,"{}")).toThrow();expect(()=>pilotIdentity(5,haoHero.name)).toThrow();
 const other=pilotIdentity(5,"msgs-13676-classic").identity!.generals.at(-1)!;
 expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals,other]}},1)).toThrow();
 const opened=newMatch(table,1);expect(encode(restore(table,encode(opened)))).toBe(encode(opened));
});
