import {expect,test} from "nsh/test";
import {activate,bench,pickCard} from "./lab.ts";
import {can,choose,equip,end,play,respond,run,take} from "./position.ts";
import {createGame} from "../engine/game.ts";
import {laboratory} from "../standard/lab.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";

test("[nzry_cunmu] 存目 changes draws after the deal, not the initial four or a judgment",()=>{
  const start=createGame(laboratory(["许攸","吕布"]),404);
  expect(start.players[0].hand).toEqual([...start.initialOrder.slice(-4).reverse(),...start.initialOrder.slice(0,2)]);
  expect(start.transfers.filter(m=>m.bottom).map(m=>m.id)).toEqual(start.initialOrder.slice(0,2));
  const g=bench(["张飞","许攸"],[["乐不思蜀"]]);
  const top=g.drawPile.at(-1)!;
  const q=end(play(g,"乐不思蜀",1));
  expect(q.events.some(e=>e.type==="judgement" && e.revealed===top)).toBe(true);
  expect(q.players[1].hand.slice(0,2)).toEqual(g.drawPile.slice(0,2));
});

test("[nzry_shicai] 恃才 places the first resolved trick on top, draws from below, and cannot repeat the type",()=>{
  const g=bench(["许攸","张飞"],[["无中生有","无中生有"]]);
  const [first,second]=g.players[0].hand;
  const q=play(g,"无中生有");
  expect(q.prompt).toMatchObject({title:"恃才"});
  expect(q.players[0].hand).toEqual([second,...g.drawPile.slice(0,2)]);
  expect(q.resolving).toEqual([first]);
  expect(perspective(q,1).prompt).toMatchObject({options:[]});
  const t=choose(q);
  expect(t.drawPile.at(-1)).toBe(first);
  expect(t.players[0].hand).toEqual([second,...g.drawPile.slice(0,3)]);
  const r=play(t,"无中生有");
  expect(r.prompt?.kind).toBe("play");
  expect(r.discardPile).toContain(second);
  expect(r.drawPile.at(-1)).toBe(first);
  const skipped=play(choose(q,1),"无中生有");
  expect(skipped.prompt?.kind).toBe("play");
});

test("[nzry_shicai] 恃才 can retain an old weapon and never equips a returned card",()=>{
  const g=bench(["许攸","张飞"],[["青釭剑","寒冰剑"]]);
  equip(g,0,"贯石斧");
  const [blade,ice]=g.players[0].hand,old=g.players[0].equipment.weapon!;
  const q=play(g,"青釭剑");
  expect(q.prompt).toMatchObject({title:"恃才 · 装备"});
  const t=choose(q);
  expect(t.players[0].equipment.weapon).toBe(old);
  expect(t.drawPile.at(-1)).toBe(blade);
  expect(play(t,"寒冰剑").players[0].equipment.weapon).toBe(ice);
  expect(choose(q,1).players[0].equipment.weapon).toBe(blade);
});

test("[nzry_shicai] 恃才 handles a two-card slash and a resolved counter in chosen physical order",()=>{
  const g=bench(["许攸","张飞"],[["闪","闪"]]);
  equip(g,0,"丈八蛇矛");
  const [a,b]=g.players[0].hand;
  const q=choose(play(g,"杀",1));
  expect(q.prompt).toMatchObject({title:"恃才 · 先选最上方的牌"});
  const t=pickCard(q,b);
  expect(t.drawPile.slice(-2)).toEqual([a,b]);
  expect(t.resolving).toHaveLength(0);
  const old=bench(["张飞","许攸"],[["决斗"],["无懈可击"]]);
  const x=respond(play(old,"决斗",1),"无懈可击");
  expect(x.prompt).toMatchObject({title:"恃才"});
  expect(choose(x).drawPile.at(-1)).toBe(old.players[1].hand[0]);
});

test("[nzry_chenglve] 成略 alternates costs, grants only chosen suits, and expires at the turn boundary",()=>{
  const g=bench(["许攸","张飞","吕布","关羽"],[["过河拆桥","桃","杀","杀","顺手牵羊"],[],["酒"]]);
  const [a,b]=g.players[0].hand;
  const q=activate(g,"成略");
  expect(q.players[0].hand).toHaveLength(6);
  expect(q.players[0].yin).toBe(true);
  const part=pickCard(q,a);
  expect(part.players[0].hand).toContain(a);
  const t=pickCard(part,b);
  expect(t.turn.suits).toEqual(["♠","♥"]);
  expect(can(t,"杀",2)).toBe(true);
  expect(can(t,"顺手牵羊",2)).toBe(true);
  expect(legalActions(t).some(a=>a.type==="activate"&&a.name==="成略")).toBe(false);
  const u=choose(play(t,"杀",2),1);
  expect(can(u,"杀",2)).toBe(true);
  const w=play(u,"杀",2);
  expect(w.players[2].hp).toBe(2);
  expect(end(w).turn.suits).toBe(undefined);
  const fresh=bench(["许攸","张飞"],[["杀"]]);
  fresh.players[0].yin=true;
  const v=activate(fresh,"成略");
  expect(v.players[0].hand).toHaveLength(3);
  expect(choose(v).players[0].hand).toHaveLength(2);
  expect(choose(v).players[0].yin).toBe(false);
});

test("[nzry_chenglve] 成略 applies repeat wine only to a matching suit and consumes the entire bonus once",()=>{
  const g=bench(["许攸","张飞"],[["过河拆桥","桃","酒","酒","杀","杀"]]);
  const [a,b]=g.players[0].hand;
  const t=pickCard(pickCard(activate(g,"成略"),a),b);
  const first=choose(play(t,"酒"),1);
  const other=take(first,"酒","♣");
  first.players[0].hand.push(other);
  expect(legalActions(first).some(a=>a.type==="play" && a.card===other)).toBe(false);
  const more=play(first,"酒");
  const hit=play(more,"杀",1);
  expect(hit.players[1].hp).toBe(1);
  expect(hit.turn.wine).toBe(false);
  expect(hit.turn.reserveWine).toBe(0);
  const last=run(hit,a=>a.type==="play" && a.target===1 && hit.scenario.cards[a.card].name==="杀","second");
  expect(last.events.filter(e=>e.type==="damage").map(e=>e.amount)).toEqual([3,1]);
});
