import { test,expect } from "nsh/test";
import { distance,legalActions } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { pack } from "../standard/pack.ts";
import { can, choose, end, equip, hero, play, respond, setup, take } from "./position.ts";
import { activate,pickCard,pickSeat } from "./lab.ts";

test("[guicai] 鬼才 replaces the physical judgement and [tiandu] 天妒 receives only its effective card",()=>{
  let g=setup([["乐不思蜀"]]);
  hero(g,1,"郭嘉");hero(g,2,"司马懿");
  const replacement=take(g,"桃","♥"), old=take(g,"杀","♠");
  g.players[2].hand.push(replacement);g.drawPile.push(old);
  g=end(play(g,"乐不思蜀",1));
  expect(g.prompt?.kind==="pick" && g.prompt.title.startsWith("鬼才")).toBe(true);
  const replaced=pickCard(g,replacement);
  expect(replaced.prompt?.kind==="pick" && replaced.prompt.title.startsWith("天妒")).toBe(true);
  expect(perspective(replaced,3).prompt).toMatchObject({title:"选择中",options:[]});
  const claim=choose(replaced);
  expect(claim.discardPile.includes(old)).toBe(true);
  expect(claim.discardPile.includes(replacement)).toBe(false);
  expect(claim.players[1].hand.includes(replacement)).toBe(true);
  expect(claim.turn).toMatchObject({seat:1,phase:"play"});
  expect(choose(replaced,1).discardPile.includes(replacement)).toBe(true);
});

test("[yiji] 遗计 asks again for each point, keeping both allocations and the deck face private",()=>{
  let g=setup([["酒","杀"]]);hero(g,1,"郭嘉");
  const [a,b]=g.drawPile.slice(-2).reverse();
  g=play(play(g,"酒"),"杀",1);
  expect(g.prompt).toMatchObject({actor:1,title:"遗计"});
  g=choose(g);
  expect(perspective(g,0).prompt).toMatchObject({title:"选择中",options:[]});
  g=pickSeat(pickSeat(g,2),1);
  expect(g.players[2].hand).toEqual([a]);
  expect(g.players[1].hand).toEqual([b]);
  expect(g.prompt).toMatchObject({actor:1,title:"遗计"});
  g=choose(g,1);
  expect(g.resolving).toHaveLength(0);
  expect(g.events.some(e=>e.type==="reveal")).toBe(false);
});

test("[luoyi] 裸衣 reduces draw, boosts the owner's 杀 and 决斗 and expires on the next turn",()=>{
  const g=setup([[],["杀","决斗"]]);hero(g,1,"许褚");
  const ask=end(g);
  expect(ask.prompt).toMatchObject({title:"裸衣"});
  expect(choose(ask,1).players[1].hand).toHaveLength(4);
  let n=choose(ask);
  expect(n.players[1].hand).toHaveLength(3);
  n=play(n,"杀",2);
  expect(n.players[2].hp).toBe(2);
  n=play(n,"决斗",3);
  expect(n.players[3].hp).toBe(2);
  expect(end(n).turn.flags.includes("裸衣")).toBe(false);
});

test("[qingguo] 倾国 permits only a black hand card for 闪, never black equipment",()=>{
  const g=setup([["杀"]]);hero(g,1,"甄姬");equip(g,1,"青釭剑");
  const black=take(g,"杀","♠"),red=take(g,"桃");
  g.players[1].hand.push(red,black);
  const q=play(g,"杀",1);
  const options=legalActions(q).filter(a=>a.type==="respond");
  expect(options).toHaveLength(1);
  expect(options[0]).toMatchObject({card:black,as:"闪"});
  const n=respond(q,"闪");
  expect(n.players[1].hand).toEqual([red]);
  expect(n.players[1].hp).toBe(4);
  expect(n.players[1].equipment.weapon).toBe(g.players[1].equipment.weapon);
});

test("[paoxiao] 咆哮 permits consecutive attacks without removing the attack range restriction",()=>{
  let g=setup([["杀","杀","火杀"]]);hero(g,0,"张飞");
  for(let i=0;i<3;i++){
    expect(can(g,i===2?"火杀":"杀",2)).toBe(false);
    g=play(g,i===2?"火杀":"杀",1);
  }
  expect(g.turn.attacks).toBe(3);
  expect(g.players[1].hp).toBe(1);
});

test("[mashu] 马术 modifies the owner's distance only, [qicai] 奇才 lifts trick range but leaves slash range intact",()=>{
  const g=setup([["顺手牵羊","兵粮寸断","杀"],[],["酒"]]);
  expect(distance(g,0,2)).toBe(2);
  expect(can(g,"顺手牵羊",2)).toBe(false);
  hero(g,0,"马超");
  expect(distance(g,0,2)).toBe(1);
  expect(distance(g,2,0)).toBe(2);
  hero(g,0,"黄月英");
  expect(can(g,"兵粮寸断",2)).toBe(true);
  expect(can(g,"顺手牵羊",2)).toBe(true);
  expect(can(g,"杀",2)).toBe(false);
  const n=play(g,"兵粮寸断",2);
  expect(n.players[2].delays).toHaveLength(1);
});

test("[zhiheng] 制衡 pays both hand and equipped costs exactly once and draws the same count",()=>{
  const g=setup([["桃","闪"]]);hero(g,0,"孙权");equip(g,0,"贯石斧");
  const a=g.players[0].hand[1],b=g.players[0].equipment.weapon!;
  const q=pickCard(pickCard(activate(g,"制衡"),b),a);
  expect(q.prompt?.kind==="pick" && !q.prompt.options.some(o=>o.card===b || o.card===a)).toBe(true);
  const n=choose(q,1);
  expect(n.players[0].hand).toHaveLength(3);
  expect(n.players[0].equipment.weapon).toBe(undefined);
  expect(n.discardPile).toEqual([b,a]);
  expect(legalActions(n).some(a=>a.type==="activate" && a.name==="制衡")).toBe(false);
});

test("[qixi] 奇袭 converts a black equipped weapon and [guose] 国色 attaches the original diamond as a virtual delay",()=>{
  const g=setup([[],["桃"]]);hero(g,0,"甘宁");equip(g,0,"青釭剑");
  const b=g.players[0].equipment.weapon!;
  const q=play(g,"过河拆桥",1);
  const n=q.prompt?.kind==="pick"?choose(q):q;
  expect(n.discardPile.includes(b)).toBe(true);
  expect(n.players[1].hand).toHaveLength(0);
  const s=setup([[]]);hero(s,0,"大乔");
  const d=take(s,"闪","♦");s.players[0].hand.push(d,take(s,"闪","♦"));
  const delay=play(s,"乐不思蜀",1);
  expect(delay.players[1].delays).toEqual([{source:0,card:d,as:"乐不思蜀"}]);
  expect(can(delay,"乐不思蜀",1)).toBe(false);
});

test("[yingzi] 英姿 changes the draw count and [biyue] 闭月 can be declined without drawing a card",()=>{
  const g=setup([[]]);hero(g,1,"周瑜");hero(g,0,"貂蝉");
  const q=end(g);
  expect(q.prompt).toMatchObject({title:"闭月",actor:0});
  const n=choose(q);
  expect(n.players[0].hand).toHaveLength(1);
  expect(n.prompt).toMatchObject({title:"英姿",actor:1});
  expect(choose(n).players[1].hand).toHaveLength(3);
  expect(choose(n,1).players[1].hand).toHaveLength(2);
  expect(choose(q,1).players[0].hand).toHaveLength(0);
});

test("[jieyin] 结姻 requires two hand cards and a wounded male, [xiaoji] 枭姬 rewards real equipment loss",()=>{
  const g=setup([["闪","杀","诸葛连弩"]]);hero(g,0,"孙尚香");
  hero(g,1,"大乔");hero(g,2,"周瑜");
  g.players[0].hp--;g.players[1].hp--;g.players[2].hp--;
  const pay=choose(choose(activate(g,"结姻")));
  expect(pay.prompt?.kind==="pick" && pay.prompt.options.filter(o=>o.target!=null).map(o=>o.target)).toEqual([2]);
  const n=choose(pickSeat(pay,2));
  expect(n.players[0].hp).toBe(5);
  expect(n.players[2].hp).toBe(4);
  equip(n,0,"青釭剑");
  const q=play(n,"诸葛连弩");
  expect(q.prompt).toMatchObject({title:"枭姬",actor:0});
  expect(choose(q).players[0].hand).toHaveLength(2);
  expect(choose(q,1).players[0].hand).toHaveLength(0);
});

test("[jijiu] 急救 spends red equipment on another turn, never on the owner's own turn",()=>{
  const g=setup([["杀"]]);hero(g,2,"华佗");equip(g,2,"赤兔");
  expect(pack[g.players[2].equipment.offensive!].suit).toBe("♥");
  g.players[1].hp=1;
  const q=play(g,"杀",1);
  expect(q.prompt).toMatchObject({actor:2,kind:"rescue"});
  const n=respond(q,"桃");
  expect(n.players[1].hp).toBe(1);
  expect(n.players[2].equipment.offensive).toBe(undefined);
  const own=setup([["杀","闪"]]);hero(own,0,"华佗");own.players[1].hp=1;
  expect(play(own,"杀",1).players[1].life).toBe("dead");
});

test("[lijian] 离间 spends one card and directs an uncounterable duel between two distinct males",()=>{
  const g=setup([["酒"],["无懈可击"]]);hero(g,0,"貂蝉");hero(g,1,"张飞");hero(g,2,"马超");hero(g,3,"黄月英");
  const paid=choose(activate(g,"离间"));
  expect(paid.prompt?.kind==="pick" && paid.prompt.options.some(o=>o.target===3)).toBe(false);
  const first=pickSeat(paid,1);
  expect(first.prompt?.kind==="pick" && first.prompt.options.some(o=>o.target===1)).toBe(false);
  const n=choose(pickSeat(first,2));
  expect(n.players[2].hp).toBe(3);
  expect(n.players[0].hand).toHaveLength(0);
  expect(n.players[1].hand).toHaveLength(1);
  expect(n.events.some(e=>e.type==="damage" && e.source===1 && e.actor===2)).toBe(true);
});
