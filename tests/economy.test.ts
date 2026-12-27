import { expect,test } from "nsh/test";
import { activate,bench,fixture,hurt,pickCard,pickSeat } from "./lab.ts";
import { choose,end,equip,play,take } from "./position.ts";
import { perspective } from "../engine/view.ts";
import { legalActions } from "../engine/rules.ts";
import { checkState } from "../engine/invariants.ts";
import type { Game } from "../engine/model.ts";
import { rule } from "../engine/vm.ts";

const hasAction=(g:Game,name:string)=>legalActions(g).some(a=>a.type==="activate"&&a.name===name);
const skills=(g:Game)=>g.events.flatMap(e=>e.type==="skill"?[e.name]:[]);

test("[huoshou] 祸首 changes only damage credit, [juxiang] 巨象 claims the surviving material once",()=>{
  const g=bench(["关羽","孟获","祝融","张飞"],[["南蛮入侵"]]);
  const card=g.players[0].hand[0];
  const x=play(g,"南蛮入侵");
  expect(x.players.map(p=>p.hp)).toEqual([4,4,4,3]);
  expect(x.events.find(e=>e.type==="play")).toMatchObject({actor:0,card});
  expect(x.events.find(e=>e.type==="damage")).toMatchObject({actor:3,source:1});
  expect(x.players[2].hand).toEqual([card]);
  expect(x.resolving.length+x.discardPile.length).toBe(0);
  const self=play(bench(["祝融","张飞"],[["南蛮入侵"]]),"南蛮入侵");
  expect(self.players[0].hand).toEqual([]);
});

test("[juxiang] 巨象 cannot recover material that 奸雄 already claimed",()=>{
  const g=bench(["张飞","曹操","祝融"],[["南蛮入侵"]]);
  const x=choose(play(g,"南蛮入侵"));
  expect(x.players[1].hand).toEqual(g.players[0].hand);
  expect(x.players[2].hand).toEqual([]);
});

test("[twqiushou] 酋首 follows an individual raid and requires four damage or a death",()=>{
  function raid(count:number,kill:boolean,captain?:number){
    const g=bench(["孟获","张飞","吕布","关羽","许褚"].slice(0,count+1),[["南蛮入侵"]],captain);
    if(kill)g.players[1].hp=1;
    return play(g,"南蛮入侵");
  }
  expect(raid(3,false,0).players.map(p=>p.hand.length)).toEqual([0,0,0,0]);
  expect(raid(4,false,0).players.map(p=>p.hand.length)).toEqual([1,1,1,1,0]);
  expect(raid(3,true,0).players.map(p=>p.hand.length)).toEqual([1,0,1,1]);
  expect(raid(4,false).players.map(p=>p.hand.length)).toEqual([0,0,0,0,0]);
});

test("[zaiqixx] 再起 uses lost HP plus one, rejects hearts, heals only to the cap",()=>{
  const g=bench(["张飞","孟获"]);
  g.players[1].hp=3;
  const heart=take(g,"桃","♥"),black=take(g,"杀","♠");
  g.drawPile.push(heart,black);
  const x=end(g);
  expect(x.prompt).toMatchObject({title:"再起"});
  const y=choose(x);
  expect(y.players[1].hand).toEqual([black]);
  expect(y.players[1].hp).toBe(4);
  expect(y.discardPile).toContain(heart);
  expect(choose(x,1).players[1].hand).toEqual([black,heart]);
});

test("[lieren] 烈刃 requires slash damage and a strict comparison, then takes one card",()=>{
  const g=bench(["祝融","张飞"]);
  g.players[0].hand=[take(g,"杀"),take(g,"桃","♥",12)];
  g.players[1].hand=[take(g,"杀","♠",8),take(g,"桃")];
  const after=play(g,"杀",1);
  expect(after.prompt).toMatchObject({title:"烈刃"});
  const pending=choose(choose(after));
  expect(pending.prompt).toMatchObject({actor:1,title:"烈刃 · 拼点"});
  expect(perspective(pending,1).events.filter(e=>e.type==="reveal")).toHaveLength(0);
  const won=choose(pending);
  expect(won.prompt).toMatchObject({title:"烈刃 · 获得牌"});
  expect(choose(won).players[0].hand).toEqual([g.players[1].hand[1]]);
  expect(skills(fixture(g,hurt(1,0)))).not.toContain("烈刃");
});

test("[xingshang] 行殇 recovers hand and equipped cards, leaving delays in discard",()=>{
  const g=bench(["张飞","许褚","曹丕"],[[],["闪"]]);
  equip(g,1,"贯石斧");
  const delay=take(g,"乐不思蜀");
  g.players[1].delays.push({card:delay,source:0});
  const x=fixture(g,hurt(1,0,4));
  expect(x.prompt).toMatchObject({actor:2,title:"行殇"});
  const y=choose(x);
  expect(y.players[2].hand).toEqual([g.players[1].hand[0],g.players[1].equipment.weapon]);
  expect(y.discardPile).toEqual([delay]);
  expect(choose(x,1).players[2].hand).toEqual([]);
});

test("[fangzhu] 放逐 draws the total lost HP and turns over in either direction",()=>{
  const g=bench(["张飞","曹丕","关羽"]);
  g.players[1].hp=2;
  g.players[2].faceDown=true;
  const x=fixture(g,hurt(1,0));
  expect(pickSeat(x,2).players[2]).toMatchObject({faceDown:false});
  expect(pickSeat(x,2).players[2].hand).toHaveLength(2);
  expect(pickSeat(x,0).players[0].faceDown).toBe(true);
  expect((x.prompt as {options:{target?:number}[]}).options.some(o=>o.target===1)).toBe(false);
});

test("[songwei] 颂威 belongs to the other Wei seat, after a final black judgement",()=>{
  function judged(black:boolean,captain?:number){
    const g=bench(["夏侯惇","曹丕"],[],captain);
    g.drawPile.push(black?take(g,"杀","♠"):take(g,"桃","♥"));
    return fixture(g,{kind:"judgeStart",judge:{actor:0,reason:"暴虐"}});
  }
  const x=judged(true,1);
  expect(x.prompt).toMatchObject({actor:0,title:"颂威"});
  expect(choose(x).players[1].hand).toHaveLength(1);
  expect(judged(false,1).prompt?.kind).toBe("play");
  expect(judged(true).prompt?.kind).toBe("play");
});

test("[haoshi] 好施 sends half, rounded down, to exactly one of the tied poorest",()=>{
  const g=bench(["张飞","鲁肃","关羽","吕布"],[[],["闪","杀","桃"],[],["酒"]]);
  const x=choose(end(g));
  expect(x.players[1].hand.length).toBe(7);
  if(x.prompt?.kind!=="pick")throw Error("Missing distribution");
  expect(x.prompt.options.map(o=>o.target)).toEqual([0,2]);
  const first=x.players[1].hand.slice(0,3);
  let y=pickSeat(x,2);
  for(const id of first){
    expect(y.players[1].hand).toHaveLength(7);
    expect(perspective(y,0).prompt).toMatchObject({options:[]});
    y=pickCard(y,id);
  }
  expect(y.players[2].hand).toEqual(first);
  expect(y.players[1].hand).toHaveLength(4);
  expect(y.prompt?.kind).toBe("play");
  for(let n=0;n<=162;n++)expect(rule("halfShare",n,Math.floor(n/2))).toBe(+(n>5));
});

function trade(hands:string[][]){
  // Give seat 1 its natural draw and decline the optional extra cards.
  const x=choose(end(bench(["张飞","鲁肃","关羽","吕布"],hands)),1);
  checkState(x);
  return x;
}
test("[dimeng] 缔盟 validates stock, pays exact difference once and swaps two private hands",()=>{
  const g=trade([[],[],["杀","杀","桃"],["闪"]]);
  expect(hasAction(g,"缔盟")).toBe(true);
  let x=pickSeat(pickSeat(activate(g,"缔盟"),2),3);
  const cost=x.players[1].hand.slice();
  for(const id of cost){
    expect(x.players[2].hand).toEqual(g.players[2].hand);
    x=pickCard(x,id);
  }
  expect(x.players[2].hand).toEqual(g.players[3].hand);
  expect(x.players[3].hand).toEqual(g.players[2].hand);
  expect(x.players[1].hand).toEqual([]);
  expect(hasAction(x,"缔盟")).toBe(false);
  expect(x.events.filter(e=>e.type==="reveal")).toEqual([]);
  const tied=trade([[],[],["杀"],["桃"]]);
  const free=pickSeat(pickSeat(activate(tied,"缔盟"),2),3);
  expect(free.players[1].hand).toEqual(tied.players[1].hand);
  expect(free.players[2].hand).toEqual(tied.players[3].hand);
  expect(free.discardPile).toEqual([]);
});

test("[hongyan] 红颜 changes the owner's revealed suit for 火攻 without rewriting the physical card",()=>{
  const g=bench(["张飞","小乔"],[["火攻"]]);
  const heart=take(g,"桃","♥"),spade=take(g,"杀","♠");
  g.players[0].hand.push(heart);
  g.players[1].hand.push(spade);
  const shown=choose(play(g,"火攻",1));
  expect(shown.prompt).toMatchObject({title:"火攻 · 弃置 ♥"});
  expect(shown.scenario.cards[spade].suit).toBe("♠");
  expect(pickCard(shown,heart).prompt).toMatchObject({title:"天香 · 转移伤害"});
});
