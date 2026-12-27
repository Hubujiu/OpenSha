import { expect, test } from "nsh/test";
import { actOn,definePack,sequence } from "../engine/ruleset/pack.ts";
import type { Definition } from "../engine/ruleset/pack.ts";
import { attackRange, distances, legalActions, turnLimit } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { command,authorize,project,checkFrame } from "../engine/kernel.ts";
import { end,hero,equip,play,run,setup } from "./position.ts";

const limit:Definition={id:620,title:"轻装",point:"@handLimit",bindTo:"actor",replace:{add:{n:-3}}};
const range:Definition={id:621,title:"端射",point:"@reach",bindTo:"actor",replace:{add:{n:1}}};

test("limits are frozen throughout mandatory discard and survive the independent referee",()=>{
  let g=setup([["闪","杀","杀","桃","决斗"]],[limit]);
  expect(turnLimit(g,g.players[0])).toBe(2);
  expect(perspective(g,0).players[0].limit).toBe(2);
  g=end(g);
  for(const n of [3,2,1]){
    expect(g.prompt).toMatchObject({kind:"discard",count:n});
    expect(()=>checkFrame({...project(g),count:n+1})).toThrow();
    g=run(g,a=>a.type==="discard","discard");
  }
  expect(g.players[0].hand.length).toBe(2);
  expect(g.turn.seat).toBe(1);
  for(const guard of [{handAtLeast:{who:"owner" as const,n:1}},{unmarked:{n:1}},{marked:{n:1}}])
    expect(()=>definePack([{...limit,requireAll:[guard]}])).toThrow();
  const min=setup([["杀","杀"]],[{...limit,replace:{fix:{n:-222}}}]);
  expect(end(min).prompt).toMatchObject({kind:"discard",count:1});
});

test("range modifiers agree in the view, the submitted target check and play",()=>{
  const g=setup([["杀"]],[range]);
  expect(perspective(g,0).players[0].range).toBe(2);
  expect(play(g,"杀",2).players[2].hp).toBe(3);
});

for(const point of ["@reach","@distance"] as const){
  test("paying for a transformed slash retires the consumed item from "+point,()=>{
    const name="爪黄飞电";
    const g=setup([["杀"]],[{...range,point,bindTo:{equipment:{name}},requireAll:[{isActor:{who:"owner"}}],
      replace:{add:{n:point==="@reach"?1:-1}}}]);
    hero(g,0,"关羽");
    equip(g,0,name);
    const p=g.players[0],id=p.equipment.defensive!;
    const d=distances(g);
    for(const cost of [null,id,null]){
      const x=cost??undefined;
      expect(attackRange(g,p,x)>=d(0,2,x)).toBe(cost===null);
    }
    const acts=legalActions(g);
    expect(acts.some(a=>a.type==="play" && a.target===2 && a.card===p.hand[0])).toBe(true);
    expect(acts.some(a=>a.type==="play" && a.target===2 && a.card===id)).toBe(false);
    const short=acts.find(a=>a.type==="play" && a.target===1 && a.card===id)!;
    const c=command(short);
    authorize(project(g),c);
    expect(()=>authorize(project(g),{...c,targets:[2]})).toThrow();
  });
}

test("actor or target is a single subscription and an unseen owner cannot spend its mark",()=>{
  const g=setup([["过河拆桥","顺手牵羊"],["杀","杀","杀"]],[{id:623,title:"对阵",point:"成为目标时",
    bindTo:"every",requireAll:[{takesPart:{who:"owner"}},{unmarked:{n:623}}],
    body:sequence(actOn({mark:{n:623}}),actOn("announce"))}]);
  const once=play(g,"过河拆桥",1);
  expect(once.ruleMarks.map(m=>m.owner).sort()).toEqual([0,1]);
  const paid=run(once,a=>a.type==="choose","take");
  const twice=play(paid,"顺手牵羊",1);
  expect(twice.events.filter(e=>e.type==="skill" && e.name==="对阵").length).toBe(2);
});
