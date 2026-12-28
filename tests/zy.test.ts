import {test,expect} from "nsh/test";
import {setup,equip,take} from "./position.ts";
import {hero,answer,guard,prepare,type Board} from "../engine/abilities/zy.ts";
import {emit} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import {lose} from "../engine/damage.ts";

function start(){
  const g:Board=setup([]);
  g.players[1].general=hero;
  g.players[1].maxHp=3;
  g.players[1].hp=2;
  g.turn.seat=1;
  g.turn.phase="prepare";
  g.stack=[];g.prompt=null;
  emit(g,{type:"phase",actor:1,phase:"prepare"});
  return g;
}
function deal(g:Board,i:number,n:number){
  const k=g.drawPile.findIndex(id=>g.scenario.cards[id].rank===n);
  if(k<0)throw Error("rank");
  const id=g.drawPile.splice(k,1)[0];
  g.players[i].hand.push(id);
  return id;
}
function menu(g:Board){
  const q=g.prompt;
  if(q?.kind!=="pick")throw Error("missing menu");
  return q;
}
function commit(g:Board,i=0){
  const q=menu(g);
  g.prompt=null;g.revision++;
  const before=JSON.stringify(g);
  expect(answer(g,q,q.options.length)).toBe(false);
  expect(answer(g,{...q,actor:(q.actor+1)%5},i)).toBe(false);
  expect(answer(g,{...q,options:[{label:"fake",steps:[]}]},0)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.revision++;
  expect(answer(g,q,i)).toBe(false);
  g.revision--;
  expect(answer(g,q,i)).toBe(true);
  expect(answer(g,q,i)).toBe(false);
}
function debate(g:Board,n=13){
  const a=deal(g,1,n),b=deal(g,2,6);
  expect(prepare(g,1)).toBe(true);
  commit(g);
  const seq=g.sequence;
  commit(g);
  expect(g.sequence).toBe(seq);
  expect(g.players[1].hand).toEqual([a]);
  const view=perspective(g,2);
  expect("zy" in view).toBe(false);
  expect(menu(g).options.map(o=>o.card)).toEqual([b]);
  const copy=JSON.parse(JSON.stringify(g));
  commit(g);commit(copy);
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  expect(g.discardPile.slice(-2)).toEqual([a,b]);
}
test("[msgs-3683-classic-sk-3687] 直辩 timing, eligibility, revision and decline",()=>{
  const g=start();
  expect(prepare(g,1)).toBe(false);
  deal(g,1,10);
  expect(prepare(g,1)).toBe(false);
  deal(g,2,8);
  g.turn.phase="play";
  expect(prepare(g,1)).toBe(false);
  g.turn.phase="prepare";
  g.players[1].general={...hero,revision:1} as typeof hero;
  expect(prepare(g,1)).toBe(false);
  g.players[1].general=hero;
  expect(prepare(g,1)).toBe(true);
  expect(menu(g).options.map(o=>o.target)).toEqual([2,undefined]);
  const seq=g.sequence;
  commit(g,1);
  expect(g.sequence).toBe(seq);
  expect(prepare(g,1)).toBe(false);
  expect(g.players[1].hand.length).toBe(1);
});
test("[msgs-3683-classic-sk-3687] 直辩 tie and lower both lose HP",()=>{
  for(const n of [2,6]){
    const g=start();
    debate(g,n);
    const e=g.stack.pop();
    if(e?.kind!=="loseHp")throw Error("missing loss");
    lose(g,e);
    expect(g.players[1].hp).toBe(1);
    expect(g.prompt).toBe(null);
  }
});
test("[msgs-3683-classic-sk-3687] 直辩 move, heal, both and pass",()=>{
  for(const label of ["移动","背水","回复","放弃"]){
    const g=start();
    equip(g,2,"青釭剑");
    const id=g.players[2].equipment.weapon;
    debate(g);
    commit(g,menu(g).options.findIndex(o=>o.label.startsWith(label)));
    expect(g.players[1].equipment.weapon).toBe(["移动","背水"].includes(label)?id:undefined);
    expect(g.players[1].hp).toBe(["回复","背水"].includes(label)?3:2);
    expect(g.turn.skipped.includes("draw")).toBe(label==="背水");
  }
});
test("[msgs-3683-classic-sk-3687] 直辩 occupied slot, no duplicate judgment and no overheal",()=>{
  const g=start();
  g.players[1].hp=3;
  equip(g,1,"青釭剑");equip(g,2,"诸葛连弩");
  for(const i of [1,2])g.players[i].delays.push({source:0,card:take(g,"乐不思蜀")});
  const d={source:0,card:take(g,"闪电")};
  g.players[2].delays.push(d);
  debate(g);
  expect(menu(g).options.map(o=>o.card)).toEqual([d.card,undefined]);
  commit(g);
  expect(g.players[1].delays.at(-1)).toEqual(d);
  expect(g.players[2].delays.length).toBe(1);
});
function strike(g:Board){
  const card=take(g,"杀");
  g.resolving.push(card);
  return {actor:2,target:1,card};
}
test("[msgs-3683-classic-sk-3688] 御严 only higher HP and real natural slash",()=>{
  const g=start(),u=strike(g);
  for(const x of [{...u,as:"杀"},{...u,materials:[u.card]},{...u,target:0},{...u,card:take(g,"桃")}])
    expect(guard(g,x)).toBe(false);
  g.players[2].hp=2;
  expect(guard(g,u)).toBe(false);
  g.players[2].hp=1;
  expect(guard(g,u)).toBe(false);
  g.players[2].hp=4;
  g.resolving=[];
  expect(guard(g,u)).toBe(false);
});
test("[msgs-3683-classic-sk-3688] 御严 strict payment threshold, resume or cancel only this target",()=>{
  for(const pay of [true,false]){
    const g=start(),u=strike(g);
    deal(g,2,g.scenario.cards[u.card].rank);
    const id=deal(g,2,13);
    expect(guard(g,u)).toBe(true);
    expect(menu(g).options.map(o=>o.card)).toEqual([id,undefined]);
    commit(g,pay?0:1);
    expect(g.players[1].hand.includes(id)).toBe(pay);
    expect(g.players[2].hand.includes(id)).toBe(!pay);
    expect(g.stack.some(e=>e.kind==="target" && e.use.card===u.card)).toBe(pay);
  }
});
test("[msgs-3683-classic-sk-3688] 御严 no payment forces cancellation and a paid slash cannot charge twice",()=>{
  const g=start(),u=strike(g);
  expect(guard(g,u)).toBe(true);
  expect(menu(g).options.map(o=>o.card)).toEqual([undefined]);
  commit(g);
  expect(g.stack.length).toBe(0);
  const h=start(),v=strike(h);
  deal(h,2,13);
  expect(guard(h,v)).toBe(true);
  commit(h);
  const targets=h.stack.filter(e=>e.kind==="target");
  expect(targets.length).toBe(1);
  const resumed=targets[0];
  if(resumed?.kind!=="target")throw Error("missing paid slash");
  expect(guard(h,resumed.use)).toBe(false);
});
