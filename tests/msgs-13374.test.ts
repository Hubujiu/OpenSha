import { expect,test } from "nsh/test";
import { bench,fixture } from "./lab.ts";
import { emit } from "../engine/zones.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { cues,jiangChoices,jiangGive,jiangPhase,jichou,jichouAllowed,jichouCounter,jilun,jilunCount,startJiang } from "../engine/abilities/msgs-13374.ts";
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
function setup(){
  const g=bench(["张飞","关羽","赵云","孙尚香"],[["无中生有","决斗","杀","无懈可击"]]);
  const s=startJiang(0);
  emit(g,{type:"phase",actor:0,phase:"play"});
  jiangPhase(g,s);
  return {g,s,p:g.players[0]};
}
test("13374 · record ordinary trick once without consuming physical hand, reject physical replay",()=>{
  const {g,s,p}=setup(),depth=g.stack.length;
  const u=jiangChoices(g,s,"急筹").find(u=>u.as==="无中生有")!;
  const view=JSON.stringify(perspective(g,1));
  expect(jichou(g,s,0,g.revision,null)).toBeUndefined();
  expect(jichou(g,s,0,g.revision+1,u)).toBeUndefined();
  expect(JSON.stringify(perspective(g,1))).toBe(view);
  expect(jichou(g,s,0,g.revision,u)).toEqual(cues.record);
  expect(jiangChoices(g,s,"急筹")).toEqual([]);
  const after=fixture(g,...g.stack.splice(depth).reverse());
  expect(after.players[0].hand.length).toBe(6);
  expect(after.players[0].hand.includes(p.hand[0])).toBe(true);
  expect(jichouAllowed(g,s,g.prompt!,{actor:0,at:g.revision,type:"play",card:p.hand[0],target:null})).toBe(false);
});

test("13374 · cannot answer recorded incoming trick, chain tail and zero-cost counter",()=>{
  const {g,s,p}=setup();
  s.names=["决斗"];
  g.prompt={kind:"counter",actor:0,rest:[],use:{actor:1,target:0,card:p.hand[1]},cancelled:false};
  const a={actor:0,at:g.revision,type:"respond",card:p.hand[3]} as const;
  expect(jichouAllowed(g,s,g.prompt,a)).toBe(false);
  expect(jichouCounter(g,s,0,g.revision,true)).toBeUndefined();
  g.prompt.chain=[{actor:2,target:1,card:p.hand[3]}];
  expect(jichouAllowed(g,s,g.prompt,a)).toBe(true);
  expect(jichouCounter(g,s,0,g.revision,false)).toBeUndefined();
  expect(jichouCounter(g,s,0,g.revision,true)?.reply.materials).toEqual([]);
  expect(jichouCounter(g,s,0,g.revision,true)).toBeUndefined();
  expect(p.hand).toHaveLength(4);
});

test("13374 · only recorded names may be given once per phase, restored private payment",()=>{
  const {g,s,p}=setup();
  s.names=["决斗","无中生有"];
  const [x,y,z]=p.hand;
  for(const bad of [[],[x,x],[z]])expect(jiangGive(g,s,0,g.revision,1,bad)).toBeUndefined();
  const saved=clone({g,s});
  expect(jiangGive(g,s,0,g.revision,1,[x])).toEqual(cues.give);
  jiangGive(saved.g,saved.s,0,g.revision,1,[x]);
  expect(JSON.stringify(saved)).toBe(JSON.stringify({g,s}));
  expect(jiangGive(g,s,0,g.revision,1,[y])).toBeUndefined();
  emit(g,{type:"phase",actor:0,phase:"play"});
  jiangPhase(g,s);
  expect(jiangGive(g,s,0,g.revision,2,[y])).toEqual(cues.give);
  checkState(g);
});

test("13374 · one decision per damage event, clamp draw, per-name imitation, AoE cap",()=>{
  const {g,s,p}=setup(),hit={actor:0,amount:2};
  expect(jilunCount(s)).toBe(1);
  expect(jilun(g,s,1,0,g.revision,hit,null)).toBeUndefined();
  expect(jilun(g,s,1,0,g.revision,hit,"draw")).toBeUndefined();
  s.names=["南蛮入侵"];
  expect(jiangChoices(g,s,"机论").some(u=>u.as==="南蛮入侵")).toBe(false);
  s.names.push("决斗","无中生有","顺手牵羊");
  expect(jilun(g,s,2,0,g.revision,hit,"draw")).toEqual(cues.draw);
  expect(p.hand.length).toBe(7);
  const u=jiangChoices(g,s,"机论").find(u=>u.as==="南蛮入侵")!;
  expect(jilun(g,s,3,0,g.revision,hit,u)).toEqual(cues.imitate);
  expect(jilun(g,s,4,0,g.revision,hit,u)).toBeUndefined();
  p.withheld="急筹";
  expect(jilun(g,s,5,0,g.revision,hit,"draw")).toBeUndefined();
});
