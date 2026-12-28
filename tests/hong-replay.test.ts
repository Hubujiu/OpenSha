import {setup,equip,can} from "./position.ts";
import {payMount,grant} from "../engine/abilities/msgs-1983.ts";
import {test,expect} from "nsh/test";
import {encode,perspective,submit,trySubmit,legalActions} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {rankedFourthPilot} from "../standard/contest.ts";
import {decideFourth,fourthAt} from "./h3-fourth.ts";
import {hong,yuan,jue,again,repeat} from "../engine/abilities/msgs-1983.ts";
import {distance,has} from "../engine/rules.ts";

test("[1983] no alias, companion, alternate size or ranked entry",()=>{
  expect(()=>pilotIdentity(5,"曹洪")).toThrow();
  expect(()=>pilotIdentity(5,"msgs-1983-guozhan")).toThrow();
  expect(()=>pilotIdentity(8,hong)).toThrow();
  expect(()=>rankedFourthPilot(hong)).toThrow();
});
for(const [seed,v,rev,title] of [
  [1,0,6,"装备"],[1,0,7,"目标"],[1,0,8,"摸牌"],[1,0,10,"坐骑栏"],[1,0,11,"飞影"],
  [1,0,56,"距离一"],[1,0,57,"弃置"],[2,1,16,"装备"],[2,1,17,"目标"],
  [11,0,97,"宝物"],[11,1,97,"宝物"]
] as const)test("[1983] private choice and cold restore "+[seed,v,rev,title].join("/"),()=>{
  const m=fourthAt(hong,false,seed,rev,v),g=m.state,q=g.prompt,a=decideFourth(g,hong,v);
  if(q?.kind!=="pick"||a.type!=="choose")throw Error("Missing choice");
  expect(q.title.endsWith(title)).toBe(true);
  const viewer=(a.actor+1)%5,other=perspective(g,viewer);
  expect(other.prompt).toEqual({kind:"pick",actor:a.actor,title:"选择中",options:[]});
  expect(other.actions).toEqual([]);
  expect("hand" in other.players[a.actor]).toBe(false);
  const saved=encode(m);
  for(const bad of [{...a,actor:viewer},{...a,index:-1},{...a,index:q.options.length},
    {...a,at:rev-1},{actor:a.actor,at:rev,type:"activate" as const,name:jue}]){
    const r=trySubmit(m,bad);
    expect(r.accepted).toBe(false);
    expect(encode(r.match)).toBe(saved);
  }
  const n=submit(m,a),t=n.state;
  expect(submit(load(saved),a).state).toEqual(t);
  expect(trySubmit(n,a).accepted).toBe(false);
  expect(encode(m)).toBe(saved);
  if(seed===1 && [6,7,8,10].includes(rev)){
    const c=submit(m,legalActions(g).at(-1)!).state;
    expect(c.players).toEqual(g.players);
    expect(c.events).toEqual(g.events);
    expect(c.turn.flags).toEqual(g.turn.flags);
    expect(c.turn.flags.includes(again)).toBe(rev===10);
    const key=rev===10?jue:yuan;
    expect(legalActions(c).some(x=>x.type==="activate"&&x.name===key)).toBe(rev!==8);
  }
  if(rev===7){
    expect(t.players[1].equipment.armor).toBe(149);
    expect(t.players[1].hand).toEqual([...g.players[1].hand,2]);
  }
  if(rev===11){
    expect(t.players[0].disabled).toEqual(["offensive"]);
    expect(has(t.players[1],"飞影")).toBe(true);
    expect(t.players[1].noJudge).toBe(true);
    expect(distance(t,0,1)).toBe(2);
    expect(distance(t,1,0)).toBe(1);
    expect(legalActions(t).some(x=>x.type==="activate"&&x.name===jue)).toBe(false);
  }
  if(rev===57)expect(t.discardPile.at(-1)).toBe(140);
  if(rev===17){
    expect(g.turn.phase).toBe("end");
    expect(g.turn.flags.includes(again)).toBe(true);
    expect(t.turn.flags.includes(repeat)).toBe(true);
    expect(t.players[3].equipment.defensive).toBe(156);
  }
  if(rev===97){
    expect(t.players[4].hand.at(-1)).toBe(v?124:57);
    expect(t.players[2].hand.at(-1)).toBe(v?57:124);
    expect(t.drawPile.at(-1)).toBe(136);
  }
});
test("[1983] heal injured Guan Yu and restore only after his actual death",()=>{
  for(const rev of [21,113]){
    const m=fourthAt(hong,false,18,rev,1),s=m.state;
    const a=decideFourth(s,hong,1),t=submit(m,a).state;
    expect(submit(load(encode(m)),a).state).toEqual(t);
    if(rev===21){
      expect(t.players[1].hp).toBe(s.players[1].hp+1);
      expect(t.players[1].equipment.offensive).toBe(158);
    }else{
      expect(s.players[3].disabled).toEqual(["defensive"]);
      expect(t.players[1].life).toBe("dead");
      expect(t.players[3].disabled).toEqual([]);
      expect(t.players[3].spent?.includes(jue)).toBe(true);
    }
  }
});
for(const [variant,rev] of [[21,16],[23,17]] as const)
test("[1983] declining the end window advances once "+variant,()=>{
  const m=fourthAt(hong,false,2,rev,variant),s=m.state;
  const a=decideFourth(s,hong,variant);
  expect(a).toEqual(legalActions(s).at(-1));
  const n=submit(m,a),t=n.state;
  expect(submit(load(encode(m)),a).state).toEqual(t);
  expect(t.turn.number).toBe(s.turn.number+1);
  expect(t.players[2].equipment).toEqual(s.players[2].equipment);
  expect(t.players[2].hand).toEqual(s.players[2].hand);
  expect(t.events.some(e=>e.seq>s.sequence && e.type==="skill" && e.origin?.versionKey===hong)).toBe(false);
  expect(trySubmit(n,a).accepted).toBe(false);
});

test("[1983] no alias activation, forged grant or second debit",()=>{
  for(const [rev,name] of [[5,"援护"],[5,"决助"],[5,"飞影"],[9,yuan],[12,jue]] as const){
    const m=fourthAt(hong,false,1,rev),before=encode(m);
    const r=trySubmit(m,{actor:0,type:"activate",at:rev,name});
    expect(r.accepted).toBe(false);
    expect(encode(r.match)).toBe(before);
  }
});

test("[1983] defensive mount stacks with Feiying and abolished zones are untargetable",()=>{
  const g=setup([["乐不思蜀","绝影","杀"]]);
  const p=g.players[0];
  p.general=pilotIdentity(5,hong).identity!.generals.at(-1)!;
  expect(can(g,"乐不思蜀",1)).toBe(true);
  expect(can(g,"绝影")).toBe(true);
  expect(can(g,"杀",1)).toBe(true);
  expect(payMount(g,p,"defensive")).toBe(true);
  expect(grant(g,p,"defensive",1)).toBe(true);
  expect(can(g,"乐不思蜀",1)).toBe(false);
  expect(can(g,"乐不思蜀",2)).toBe(true);
  expect(can(g,"绝影")).toBe(false);
  expect(can(g,"杀",1)).toBe(false);
  equip(g,1,"的卢");
  expect(distance(g,0,1)).toBe(3);
  equip(g,0,"赤兔");
  expect(distance(g,0,1)).toBe(2);
});
