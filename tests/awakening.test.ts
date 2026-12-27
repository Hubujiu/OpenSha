import { expect,test } from "nsh/test";
import { activate,bench,pickSeat } from "./lab.ts";
import { choose,end,play,run,take } from "./position.ts";
import { has,legalActions,turnLimit } from "../engine/rules.ts";
import { nextVitals,trialVitals } from "../engine/health.ts";
import { rule } from "../engine/vm.ts";
import { perspective } from "../engine/view.ts";
import type { Game } from "../engine/model.ts";

const active=(g:Game,name:string)=>legalActions(g).some(a=>a.type==="activate" && a.name===name);
const discardToLimit=(g:Game)=>{
  while(g.prompt?.kind==="discard")g=run(g,a=>a.type==="discard","discard to limit");
  return g;
};

test("single-use thresholds include ties and isolate promotion from normal health deltas",()=>{
  for(let n=0;n<=10;n++){
    for(let k=0;k<4;k++){
      expect(rule("unlock",k,0,n,2)).toBe(+[n===0,n===1,n>=3,n<=2][k]);
      expect(rule("unlock",k,1,n,2)).toBe(0);
    }
    expect(rule("survey",n)).toBe(n<4?3:5);
  }
  const v={hp:2,cap:3,life:0},d={kind:5,amount:1};
  expect(()=>nextVitals(v,d)).toThrow();
  expect(trialVitals(v,d,true)).toEqual({...v,cap:4});
  expect(()=>trialVitals(v,d,false)).toThrow();
  expect(()=>trialVitals(v,{kind:5,amount:2},true)).toThrow();
  expect(()=>trialVitals({...v,hp:0,life:1},d,true)).toThrow();
});

test("[zhiji] 志继 grants [reguanxing] 观星 and putting all three on the bottom opens the end window exactly once",()=>{
  const g=bench(["张飞","姜维"]);
  g.players[1].hp=2;
  const q=end(g);
  expect(q.prompt).toMatchObject({title:"志继",actor:1});
  const heal=choose(q,1);
  expect(heal.players[1]).toMatchObject({hp:3,maxHp:3,spent:["志继"]});
  expect(has(heal.players[1],"观星")).toBe(true);
  const draw=choose(q);
  expect(draw.players[1].hand).toHaveLength(2);
  expect(draw.players[1].maxHp).toBe(3);
  const stars=choose(heal);
  expect(stars.resolving).toHaveLength(3);
  expect(perspective(stars,0).prompt).toMatchObject({options:[]});
  const bottom=choose(choose(choose(stars,1),1),1);
  const again=end(bottom);
  expect(again.prompt).toMatchObject({title:"观星"});
  expect(choose(again,1).turn.seat).toBe(0);
  const top=choose(choose(choose(stars)));
  expect(end(top).turn.seat).toBe(0);
  const keep=bench(["张飞","姜维"],[[],["杀"]]);
  expect(end(keep).players[1].spent).toBe(undefined);
});

test("[hunzi] 魂姿 at one HP grants 英魂 and mandatory [reyingzi] 英姿, with cap-based hand limit",()=>{
  const g=bench(["张飞","孙策"]);
  g.players[1].hp=1;
  const q=end(g);
  expect(q.prompt).toMatchObject({title:"英魂",actor:1});
  expect(q.players[1]).toMatchObject({hp:1,maxHp:3,spent:["魂姿"]});
  if(q.prompt?.kind!=="pick")throw Error();
  const start=choose(q,q.prompt.options.length-1);
  expect(start.players[1].hand).toHaveLength(3);
  expect(turnLimit(start,start.players[1])).toBe(3);
  expect(has(start.players[1],"英姿")).toBe(true);
  const twice=end(end(start));
  expect(twice.players[1]).toMatchObject({maxHp:3,spent:["魂姿"]});
  expect(twice.prompt).toMatchObject({title:"英魂"});
});

test("[jiang] 激昂 is optional for a red attack, its victim or either role in a duel",()=>{
  const g=bench(["孙策","张飞"]);
  g.players[0].hand=[take(g,"杀","♥")];
  const red=play(g,"杀",1);
  expect(red.prompt).toMatchObject({actor:0,title:"激昂"});
  expect(choose(red).players[0].hand.length).toBe(1);
  expect(choose(red,1).players[0].hand.length).toBe(0);
  const black=bench(["孙策","张飞"]);
  black.players[0].hand=[take(black,"杀","♠")];
  expect(play(black,"杀",1).prompt?.kind).toBe("play");
  const duel=play(bench(["张飞","孙策"],[["决斗"]]),"决斗",1);
  expect(duel.prompt).toMatchObject({actor:1,title:"激昂"});
  const other=bench(["关羽","孙策"],[["桃"]]);
  expect(play(other,"杀",1).prompt).toMatchObject({actor:1,title:"激昂"});
});

test("[zhiba] 制霸 is restricted to a Wu ally, ties feed the captain and the reply is sealed",()=>{
  const g=bench(["吕蒙","孙策"],[],1);
  g.players[0].hand=[take(g,"杀","♥",10)];
  g.players[1].hand=[take(g,"杀","♠",10)];
  const q=activate(g,"制霸"), other=choose(q);
  expect(other.prompt).toMatchObject({actor:1,title:"制霸 · 拼点"});
  expect(other.players[0].hand).toEqual(g.players[0].hand);
  expect(other.events.filter(e=>e.type==="reveal")).toHaveLength(0);
  const tie=choose(other);
  expect(tie.prompt).toMatchObject({actor:1,title:"制霸"});
  const keep=choose(tie);
  expect(keep.players[1].hand).toEqual([...g.players[0].hand,...g.players[1].hand]);
  expect(keep.discardPile).toHaveLength(0);
  expect(choose(tie,1).discardPile).toHaveLength(2);
  expect(active(bench(["张飞","孙策"],[["杀"],["闪"]],1),"制霸")).toBe(false);
  expect(active(bench(["吕蒙","孙策"],[["杀"],["闪"]]),"制霸")).toBe(false);
});

test("[zhiba] 制霸 can be refused by a captain after [hunzi] 魂姿",()=>{
  const g=bench(["吕蒙","孙策"],[["杀"],["闪"]],1);
  g.players[1].spent=["魂姿"];g.players[1].maxHp=g.players[1].hp=3;
  const q=activate(g,"制霸");
  expect(q.prompt).toMatchObject({actor:1,title:"制霸 · 应战"});
  const no=choose(q,1);
  expect(no.players.map(p=>p.hand)).toEqual(g.players.map(p=>p.hand));
  expect(active(no,"制霸")).toBe(false);
});

test("[xiangle] 享乐 invalidates an unpaid attack but does not refund its usage",()=>{
  const g=bench(["关羽","刘禅"],[["杀","决斗"]]);
  const no=play(g,"杀",1);
  expect(no.players[1].hp).toBe(3);
  expect(no.turn.attacks).toBe(1);
  expect(no.discardPile).toHaveLength(1);
  const withCost=bench(["关羽","刘禅"],[["杀","闪","决斗"]]);
  const q=play(withCost,"杀",1);
  if(q.prompt?.kind!=="pick")throw Error();
  expect(q.prompt.options.map(o=>o.card)).toEqual([withCost.players[0].hand[1],undefined]);
  expect(choose(q).players[1].hp).toBe(2);
  expect(choose(q,1).players[1].hp).toBe(3);
});

test("[fangquan] 放权 costs a hand card at turn end and gives one turn without moving the round anchor",()=>{
  const g=bench(["张飞","刘禅","关羽"]);
  const q=end(g);
  expect(q.prompt).toMatchObject({actor:1,title:"放权 · 跳过出牌阶段"});
  const cost=choose(q);
  expect(cost.prompt).toMatchObject({actor:1,title:"放权 · 指定额外回合"});
  const extra=pickSeat(cost,0);
  expect(extra.turn).toMatchObject({extra:true,seat:0,anchor:1,round:1});
  expect(extra.players[1].hand.length).toBe(1);
  const normal=discardToLimit(end(extra));
  expect(normal.turn).toMatchObject({extra:false,seat:2,round:1});
  expect(choose(q,1).prompt).toMatchObject({kind:"play",actor:1});
});

test("[ruoyu] 若愚 requires captain and a minimum tie, grants [rejijiang] 激将 without stacking growth",()=>{
  const g=bench(["张飞","刘禅","关羽"],[["杀"],[],[]],1);
  g.players[0].hp=3;
  const q=end(g);
  expect(q.players[1]).toMatchObject({hp:4,maxHp:4,spent:["若愚"]});
  expect(q.changes[1]).toEqual([{kind:5,amount:1},{kind:2,amount:1}]);
  const a=choose(q,1);
  expect(active(a,"激将")).toBe(true);
  const called=pickSeat(activate(a,"激将"),2);
  expect(called.prompt).toMatchObject({kind:"assist",actor:0});
  const accepted=run(called,a=>a.type==="respond","respond on behalf");
  expect(accepted.prompt).toMatchObject({kind:"pick",actor:0,title:"激将"});
  const helped=choose(accepted);
  expect(helped.players[1].hand.length).toBe(a.players[1].hand.length+1);
  const low=bench(["张飞","刘禅"],[],1);
  low.players[0].hp=1;
  expect(end(low).players[1].spent).toBe(undefined);
  expect(end(bench(["张飞","刘禅"])).players[1].maxHp).toBe(3);
});
