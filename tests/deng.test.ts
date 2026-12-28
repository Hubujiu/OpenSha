import {test,expect} from "nsh/test";
import {encode,legalActions,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {certify,command,project} from "../engine/kernel.ts";
import {deng} from "../engine/abilities/deng.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {at07} from "./h207.ts";
function offered(){
  const m=at07(deng,5);
  const declined=submit(m,legalActions(m.state).at(-1)!);
  expect(declined.state.events.some(e=>e.type==="skill" && e.origin)).toBe(false);
  return submit(declined,legalActions(declined.state).find(a=>a.type==="end")!);
}
test("2797 急盟 blind take and distinct private return, restore mid-payment",()=>{
  const m=at07(deng,5),a=legalActions(m.state)[0];
  const t=submit(m,a),p=t.state.players[0];
  expect(p.hand.length).toBe(7);
  expect(t.state.events.some(e=>e.type==="take" && e.card===null)).toBe(true);
  const observed=perspective(t.state,1).prompt;
  expect(observed?.kind==="pick" && observed.options).toEqual([]);
  expect(trySubmit(t,a).accepted).toBe(false);
  const second=submit(t,legalActions(t.state)[0]);
  const menu=second.state.prompt;
  expect(menu?.kind==="pick" && menu.options.every(o=>o.card!==p.hand[0])).toBe(true);
  let r=restore(pilotIdentity(5,deng),encode(second));
  expect(r.state).toEqual(second.state);
  for(let i=0;i<3;i++)r=submit(r,legalActions(r.state)[0]);
  expect(r.state.players[0].hand.length).toBe(3);
  expect(r.state.players[1].hand.length).toBe(7);
  expect(t.state.players[0].hand.length).toBe(7);
});
test("2797 率言 decline preserves ordinary excess, public reveal and a private mandatory gift recalculate it",()=>{
  const m=offered(),old=encode(m);
  expect(m.state.players[0].hand.length).toBe(6);
  const declined=submit(m,legalActions(m.state).at(-1)!);
  expect(declined.state.prompt).toEqual({kind:"discard",actor:0,count:2});
  expect(declined.state.events.some(e=>e.type==="skill" && e.origin)).toBe(false);
  const t=submit(m,legalActions(m.state)[0]);
  const view=perspective(t.state,2);
  expect(view.prompt).toEqual({kind:"pick",actor:1,title:"选择中",options:[]});
  expect(view.events.flatMap(e=>e.type==="reveal" && e.seq>m.state.sequence?[e.card]:[])).toEqual(m.state.players[0].hand);
  const r=restore(pilotIdentity(5,deng),encode(t));
  expect(r.state).toEqual(t.state);
  const a=legalActions(r.state)[0];
  expect(trySubmit(r,{...a,actor:0}).accepted).toBe(false);
  let next=submit(r,a);
  const bad=project(next.state);
  bad.count=2;
  expect(()=>certify(project(r.state),bad,command(a))).toThrow();
  for(let i=3;i>0;i--){
    expect(next.state.prompt).toEqual({kind:"discard",actor:0,count:i});
    expect(next.state.players[0].hand.length).toBe(4+i);
    next=submit(next,legalActions(next.state)[0]);
  }
  expect(next.state.players[0].hand.length).toBe(4);
  expect(encode(m)).toBe(old);
});
