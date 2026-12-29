import {yieldBetweenActions} from "./yield.ts";
import {test,expect} from "nsh/test";
import {submit,trySubmit,newMatch,encode,perspective,restore,legalActions} from "../engine/index.ts";
import {publicSkills,has} from "../engine/abilities/loadout.ts";
import {sun,sunDecision,sunMode} from "./sun-pilot.ts";
import {certify,command,project} from "../engine/kernel.ts";
function at(step:number){
  let m=newMatch(sunMode,1);
  while(m.state.revision<step)m=submit(m,sunDecision(m.state));
  return m;
}
test("SP孙尚香 · 良助私选、弃权、自摸与登记受助者",()=>{
  const m=at(21),g=m.state,actions=legalActions(g),save=encode(m);
  expect(g.players[0].general?.versionKey).toBe(sun);
  expect(perspective(g,1).prompt).toMatchObject({title:"选择中",options:[]});
  expect("h108a" in perspective(g,1)).toBe(false);
  expect("rewards" in perspective(g,1)).toBe(false);
  expect(trySubmit(m,{...actions[0],actor:1}).accepted).toBe(false);
  const refused=submit(m,actions[2]).state,self=submit(m,actions[1]).state;
  expect(refused.events.some(e=>e.seq>g.sequence && e.type==="skill" && e.origin)).toBe(false);
  expect(self.players[0].hand.length-g.players[0].hand.length).toBe(1);
  expect(self.rewards?.patients).toEqual([]);
  const aid=submit(restore(sunMode,save),actions[0]).state;
  expect(aid.players[1].hand.length-g.players[1].hand.length).toBe(2);
  expect(aid.rewards?.patients).toEqual([1]);
  expect(encode(m)).toBe(save);
});
test("SP孙尚香 · 返乡加上限必须消耗一次觉醒，失去良助并获得枭姬",()=>{
  const m=at(71),g=m.state,a=sunDecision(g),next=submit(m,a).state,p=next.players[0];
  expect(p.maxHp-g.players[0].maxHp).toBe(1);
  expect(p.hp-g.players[0].hp).toBe(1);
  expect(has(p,sun+"/sk-3641")).toBe(false);
  expect(publicSkills(p).includes(sun+"/sk-3007")).toBe(true);
  const forged=project(next);
  forged.people[0].returned=false;
  expect(()=>certify(project(g),forged,command(a))).toThrow();
});
test("SP孙尚香 · 枭姬失装后允许放弃，恢复后只结算一次",async()=>{
  const m=at(140),g=m.state,actions=legalActions(g);
  await yieldBetweenActions();
  const decline=submit(m,actions[1]).state,draw=submit(restore(sunMode,encode(m)),actions[0]).state;
  expect(draw.players[0].hand.length-decline.players[0].hand.length).toBe(2);
  for(const after of [decline,draw])expect(after.events.filter(e=>e.seq>g.sequence && e.type==="skill" &&
    e.origin?.sourceId==="derived" && e.origin.skillId==="sk-3007").length).toBe(after===draw?1:0);
});
