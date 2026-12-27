import { expect,test } from "nsh/test";
import { jiangwei,tiaoxin,zhiji,guanxing } from "../engine/abilities/msgs-1791.ts";
import { bench,fixture } from "./lab.ts";
import { choose,respond } from "./position.ts";
import { perspective } from "../engine/view.ts";
import type { Game } from "../engine/model.ts";

const event=(g:Game,key:string)=>({owner:0,at:g.revision,key});
function setup() {
  return bench(["姜维","关羽","张飞","赵云"],[["闪"],["桃"],["杀","闪"],[]]);
}

test("[msgs-1791-classic/sk-4680] 挑衅 permits distant target but not slash, replays blind discard",()=>{
  const g=setup(),e=event(g,jiangwei.tiaoxin);
  const q=fixture(g,...tiaoxin(g,e,2)!);
  expect(q.prompt).toMatchObject({kind:"pick",actor:0,title:"挑衅 · 弃置"});
  if(q.prompt?.kind!=="pick")throw Error();
  expect(q.prompt.options.map(o=>o.label)).toEqual(["随机手牌"]);
  expect(perspective(q,1).prompt).toMatchObject({options:[]});
  const next=choose(q);
  expect(next.players[2].hand).toHaveLength(1);
  expect(choose(JSON.parse(JSON.stringify(q))).discardPile).toEqual(next.discardPile);
  expect(tiaoxin(next,event(next,e.key),1)).toBe(undefined);
});
test("[msgs-1791-classic/sk-4680] 挑衅 conversion, refusal, cancellation and wrong print",()=>{
  const g=setup(),e=event(g,jiangwei.tiaoxin),before=JSON.stringify(g);
  expect(tiaoxin(g,e,null)).toBe(undefined);
  expect(tiaoxin(g,e,0)).toBe(undefined);
  expect(tiaoxin(g,{...e,key:"msgs-1791-other/sk-4680"},1)).toBe(undefined);
  expect(tiaoxin(g,{...e,at:e.at-1},1)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const q=fixture(g,...tiaoxin(g,e,1)!);
  expect(q.prompt).toMatchObject({title:"挑衅 · 出杀",actor:1});
  expect(perspective(q,0).prompt).toMatchObject({options:[]});
  expect(respond(choose(q),"闪").turn.attacks).toBe(0);
  expect(choose(choose(q,1)).players[1].hand).toHaveLength(0);
});

function prepare(count:number) {
  const g=bench(["姜维","关羽","张飞","赵云"].slice(0,count));
  g.turn.phase="prepare";
  g.stack.push({kind:"phase",phase:"play"},{kind:"phase",phase:"draw"},{kind:"phase",phase:"judge"});
  g.players[0].hp=2;
  return g;
}
test("[msgs-1791-classic/sk-4683] 志继 requires empty hand, grants only once after heal/draw",()=>{
  const g=prepare(3),e=event(g,jiangwei.zhiji);
  expect(guanxing(g,event(g,jiangwei.guanxing),true)).toBe(undefined);
  const card=g.drawPile.pop()!;
  g.players[0].hand.push(card);
  expect(zhiji(g,e)).toBe(undefined);
  g.drawPile.push(g.players[0].hand.pop()!);
  const q=fixture(g,...zhiji(g,e)!);
  expect(q.prompt).toMatchObject({actor:0,title:"志继"});
  const heal=choose(q,1),draw=choose(q);
  expect(heal.players[0]).toMatchObject({hp:3,maxHp:3,spent:["志继"]});
  expect(draw.players[0]).toMatchObject({hp:2,maxHp:3,spent:["志继"]});
  expect(draw.players[0].hand.length-heal.players[0].hand.length).toBe(2);
  expect(zhiji(q,event(q,e.key))).toBe(undefined);
});

test("[msgs-1791-classic/sk-4682] 观星 private 3/5, cancellation, bottom only and no second repeat",()=>{
  for(const n of [3,4]){
    const g=prepare(n),e=event(g,jiangwei.guanxing),size=n===3?3:5;
    g.players[0].spent=["志继"];
    const no=fixture(g,...guanxing(g,e,false)!);
    expect(no.turn.flags.includes("尽置底")).toBe(false);
    let q=fixture(g,...guanxing(g,e,true)!);
    expect(q.resolving).toHaveLength(size);
    expect(perspective(q,1).prompt).toMatchObject({options:[]});
    let top=q;
    for(let i=0;i<size;i++){q=choose(q,1);top=choose(top);}
    expect(q.turn.flags.includes("尽置底")).toBe(true);
    top.turn.phase=q.turn.phase="end";
    expect(guanxing(top,event(top,e.key),true)).toBe(undefined);
    const repeat=fixture(q,...guanxing(q,event(q,e.key),true)!);
    expect(repeat.resolving).toHaveLength(size);
    expect(guanxing(repeat,event(repeat,e.key),true)).toBe(undefined);
  }
});
