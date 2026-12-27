import { expect, test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { legalActions } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { pack } from "../standard/pack.ts";
import { can, choose, end, equip, hero, pass, play, respond, run, setup, take } from "./position.ts";

const activate = (g:Game,name:string) => run(g,a => a.type==="activate" && a.name===name,name);
const bySeat = (g:Game,s:number) => {
  if (g.prompt?.kind !== "pick") throw new Error("expected target choice");
  return choose(g,g.prompt.options.findIndex(o=>o.target===s));
};

test("[hujia] 护驾 takes priority over 八卦阵 and resumes the armor after an ally passes", () => {
  let g = setup([["闪"],["杀"],["闪"]]);
  hero(g,0,"曹操"); hero(g,2,"郭嘉"); equip(g,0,"八卦阵");
  g = play(end(g),"杀",0);
  expect(g.prompt).toMatchObject({kind:"pick",actor:0,title:"护驾"});
  const assisted = respond(choose(g),"闪");
  expect(assisted.players[0].hand).toHaveLength(1);
  expect(assisted.players[2].hand).toHaveLength(0);
  g = pass(choose(g));
  expect(g.prompt).toMatchObject({kind:"pick",title:"八卦阵"});
  g = choose(g,1);
  expect(g.prompt?.kind).toBe("evade");
  expect(legalActions(g).some(a=>a.type==="activate")).toBe(false);
  g = respond(g,"闪");
  expect(g.players[0].hp).toBe(5);
});

test("an assisting 魏 ally may use their own 八卦阵 without spending a hand card", () => {
  let g=setup([[],["杀"],[]]);
  hero(g,0,"曹操"); hero(g,2,"司马懿"); equip(g,2,"八卦阵");
  g=activate(play(end(g),"杀",0),"护驾");
  g.drawPile.push(take(g,"桃"));
  expect(g.prompt).toMatchObject({kind:"pick",actor:2,title:"护驾 · 八卦阵"});
  g=choose(g);
  expect(g.players[0].hp).toBe(5);
  expect(g.discardPile).toHaveLength(2);
});

test("[jijiang] 激将 uses an ally's real fire slash for armor, linking, damage source and 奸雄", () => {
  let g=setup([[],[],["火杀"]]);
  hero(g,0,"刘备"); hero(g,1,"曹操"); hero(g,2,"张飞");
  equip(g,1,"藤甲");
  g.players[1].linked=g.players[3].linked=true;
  const id=g.players[2].hand[0];
  g=respond(bySeat(activate(g,"激将"),1),"火杀");
  expect(g.prompt).toMatchObject({kind:"pick",actor:1,title:"奸雄"});
  expect(g.resolving).toEqual([id]);
  g=choose(g);
  expect(g.players[1].hand).toEqual([id]);
  expect(g.players[2].hand).toHaveLength(0);
  expect(g.events.flatMap(e=>e.type==="damage"?[[e.source,e.nature,e.amount]]:[])).toEqual([[0,"fire",2],[0,"fire",2]]);
  expect(g.turn.attacks).toBe(1);
});

test("[tuxi] 突袭 replaces the normal draw and keeps the stolen hand faces private", () => {
  let g=setup([["桃"],[],["酒"]]);
  hero(g,1,"张辽");
  const ids=[g.players[0].hand[0],g.players[2].hand[0]];
  const deck=g.drawPile.length;
  g=choose(end(g),1);
  expect(g.players[1].hand).toEqual(ids.reverse());
  expect(g.drawPile).toHaveLength(deck);
  expect(perspective(g,0).events.filter(e=>e.type==="take").every(e=>"card" in e && e.card===null)).toBe(true);
});

test("[fankui] 反馈 cannot take a delay; [ganglie] 刚烈 can discard two or deal one after a non-heart judgement", () => {
  let g=setup([["杀","酒"]]);
  hero(g,1,"司马懿");
  g.players[0].delays.push({card:take(g,"乐不思蜀"),source:3});
  g=play(g,"杀",1);
  expect(legalActions(g)).toHaveLength(2);
  g=choose(g);
  expect(pack[g.players[1].hand[0]].name).toBe("酒");
  expect(g.players[0].delays).toHaveLength(1);
  g=setup([["杀","桃","闪"]]);
  hero(g,1,"夏侯惇");
  g.drawPile.push(take(g,"杀","♠"));
  g=choose(play(g,"杀",1));
  expect(g.prompt).toMatchObject({kind:"pick",actor:0});
  const hurt=choose(g,1);
  expect(hurt.players[0].hp).toBe(4);
  g=choose(g);
  expect(g.players[0].hand).toHaveLength(0);
  expect(g.players[0].hp).toBe(5);
});

test("[luoshen] 洛神 stops on red, [guanxing] 观星 privately orders the next draw with no hidden hands exposed", () => {
  let g=setup([]);
  hero(g,1,"甄姬");
  const red=take(g,"桃"),black=take(g,"杀","♠");
  g.drawPile.push(red,black);
  g=choose(choose(end(g)));
  expect(g.players[1].hand[0]).toBe(black);
  expect(g.players[1].hand).toHaveLength(3);
  expect(g.discardPile).toEqual([red]);
  g=setup([]);
  hero(g,1,"诸葛亮");
  const top=g.drawPile.slice(-5).reverse();
  g=choose(end(g));
  expect(perspective(g,0).prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
  expect("resolving" in perspective(g,0)).toBe(false);
  g=choose(g,1);
  for(let i=0;i<4;i++) g=choose(g);
  expect(g.players[1].hand).toEqual(top.slice(1,3));
  expect(g.drawPile[0]).toBe(top[0]);
  expect(g.resolving).toHaveLength(0);
});

test("[fanjian] 反间 transfers a random card, with damage only for a wrong suit", () => {
  let g=setup([["杀"]]);
  hero(g,0,"周瑜");
  g=choose(bySeat(activate(g,"反间"),1));
  const correct=choose(g);
  expect(correct.players[1].hp).toBe(4);
  g=choose(g,1);
  expect(g.players[1].hp).toBe(3);
  expect(g.players[1].hand.length).toBe(1);
  expect(g.players[0].hand.length).toBe(0);
});

test("[rende] 仁德 with two cards transfers both and heals once without publishing their faces", () => {
  let g=setup([["杀","闪"]]);
  hero(g,0,"刘备");
  g.players[0].hp=3;
  const cards=[...g.players[0].hand];
  g=choose(bySeat(choose(choose(activate(g,"仁德"))),2));
  expect(g.players[0].hp).toBe(4);
  expect(g.players[2].hand).toEqual(cards);
  expect(g.players[0].hand).toHaveLength(0);
  expect(g.events.some(e=>e.type==="reveal" || e.type==="discard")).toBe(false);
});

test("[tieji] 铁骑 red prevents evasion and a 桃 from another 吴 player triggers [jiuyuan] 救援", () => {
  let g=setup([["杀"],["闪"]]);
  hero(g,0,"马超");
  g.drawPile.push(take(g,"桃"));
  g=choose(play(g,"杀",1));
  expect(g.players[1].hp).toBe(3);
  expect(g.players[1].hand.length).toBe(1);
  g=setup([[],["杀"],["桃"]]);
  hero(g,0,"孙权"); hero(g,2,"周瑜");
  g.players[0].hp=1;
  g=respond(play(end(g),"杀",0),"桃");
  expect(g.players[0].hp).toBe(2);
});

test("[kongcheng] 空城, [qianxun] 谦逊 and [longdan] 龙胆 enforce targetability and response conversions", () => {
  let g=setup([["杀","决斗","乐不思蜀","顺手牵羊"],[],[],[],["桃"]]);
  hero(g,1,"诸葛亮"); hero(g,4,"陆逊");
  expect(can(g,"杀",1)).toBe(false);
  expect(can(g,"决斗",1)).toBe(false);
  expect(can(g,"乐不思蜀",4)).toBe(false);
  expect(can(g,"顺手牵羊",4)).toBe(false);
  g=setup([["闪"],["雷杀"]]);
  hero(g,0,"赵云"); hero(g,1,"赵云");
  g=respond(play(g,"杀",1),"闪");
  expect(g.players[1].hp).toBe(4);
  expect(g.discardPile.length).toBe(2);
});

test("[fankui] 反馈 after self damage can reclaim equipment, never the same hand", () => {
  for (const armed of [false,true]) {
    let g = setup([["火攻","杀","杀"]]);
    hero(g,0,"司马懿");
    if (armed) equip(g,0,"青釭剑");
    g = choose(choose(play(g,"火攻",0)));
    expect(g.players[0].hp).toBe(4);
    if (armed) {
      expect(g.prompt).toMatchObject({kind:"pick",actor:0,title:"反馈"});
      expect(legalActions(g)).toHaveLength(2);
      g = choose(g);
      expect(g.players[0].equipment.weapon).toBeUndefined();
      expect(g.players[0].hand.map(i=>pack[i].name)).toEqual(["杀","青釭剑"]);
    }
    expect(g.prompt).toMatchObject({kind:"play",actor:0});
  }
});
