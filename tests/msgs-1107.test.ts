import { expect,test } from "nsh/test";
import type { Game,Attack } from "../engine/model.ts";
import { wolong,bazhen,judgeDodge,huoji,kanpoOptions,kanpo } from "../engine/abilities/msgs-1107.ts";
import { bench,fixture,pickCard } from "./lab.ts";
import { choose,equip,play,take } from "./position.ts";
import { perspective } from "../engine/view.ts";

const trigger=(g:Game,key:string,owner=1)=>({owner,key,at:g.revision});

test("[msgs-1107-classic/sk-4534] 八阵 virtual armor, red and black judgments, skip and bypass",()=>{
  const g=bench(["张飞","卧龙诸葛亮"],[["杀"]]);
  const e=trigger(g,wolong.bazhen);
  const attack:Attack={kind:"attack",card:g.players[0].hand[0],source:0,target:1,
    damage:1,nature:"normal",ignoreArmor:false};
  expect(bazhen(g,e)).toBe("八卦阵");
  expect(g.players[1].equipment.armor).toBe(undefined);
  expect(judgeDodge(g,e,{...attack,ignoreArmor:true},true)).toBe(undefined);
  expect(judgeDodge(g,{...e,at:-1},attack,true)).toBe(undefined);
  g.drawPile.push(take(g,"桃","♥"));
  const yes=fixture(g,...judgeDodge(g,e,attack,true)!);
  expect(yes.players[1].hp).toBe(3);
  expect(yes.events.some(x=>x.type==="judge"&&x.name==="八卦阵")).toBe(true);
  const no=fixture(g,...judgeDodge(g,e,attack,false)!);
  expect(no.players[1].hp).toBe(2);
  expect(no.drawPile).toEqual(g.drawPile);
  g.drawPile.push(take(g,"杀","♣"));
  expect(fixture(g,...judgeDodge(g,e,attack,true)!).players[1].hp).toBe(2);
  equip(g,1,"藤甲");
  expect(bazhen(g,e)).toBe(undefined);
  expect(judgeDodge(g,e,attack,true)).toBe(undefined);
});

test("[msgs-1107-classic/sk-4535] 火计 red gear payment, reveal privacy, matching discard and decline",()=>{
  const g=bench(["卧龙诸葛亮","张飞"]);
  const e=trigger(g,wolong.huoji,0);
  equip(g,0,"赤兔");
  const horse=g.players[0].equipment.offensive!;
  const pay=take(g,"桃","♥");
  g.players[0].hand.push(pay);
  g.players[1].hand.push(take(g,"杀","♥"));
  expect(huoji(g,e,null,1)).toBe(undefined);
  expect(huoji(g,e,pay,0)).toBe(undefined);
  expect(huoji(g,{...e,key:"msgs-1107-other/sk-4535"},horse,1)).toBe(undefined);
  const q=fixture(g,...huoji(g,e,horse,1)!);
  expect(q.prompt).toMatchObject({kind:"pick",actor:1,title:"火攻 · 展示手牌"});
  expect(perspective(q,0).prompt).toMatchObject({options:[]});
  expect(q.players[0].equipment.offensive).toBe(undefined);
  const shown=choose(q);
  expect(shown.prompt).toMatchObject({actor:0,title:"火攻 · 弃置 ♥"});
  expect(perspective(shown,1).prompt).toMatchObject({options:[]});
  const done=pickCard(shown,pay);
  expect(done.players[1].hp).toBe(3);
  expect(done.events.some(x=>x.type==="damage" && x.nature==="fire")).toBe(true);
  expect(done.discardPile.includes(horse)).toBe(true);
  expect(done.discardPile.includes(pay)).toBe(true);
  expect(choose(shown,1).players[1].hp).toBe(4);
});

test("[msgs-1107-classic/sk-4535] 火计 rejects black, stale, foreign and empty targets",()=>{
  const g=bench(["卧龙诸葛亮","张飞"]),e=trigger(g,wolong.huoji,0);
  const red=take(g,"桃"),black=take(g,"杀","♠");
  g.players[0].hand.push(red,black);
  expect(huoji(g,e,red,1)).toBe(undefined);
  g.players[1].hand.push(take(g,"闪"));
  expect(huoji(g,e,black,1)).toBe(undefined);
  expect(huoji(g,e,g.players[1].hand[0],1)).toBe(undefined);
  expect(huoji(g,{...e,at:-1},red,1)).toBe(undefined);
  expect(huoji(g,e,red,1)).toHaveLength(2);
  g.turn.lockedHand=0;
  expect(huoji(g,e,red,1)).toBe(undefined);
});

test("[msgs-1107-classic/sk-4536] 看破 equipment counter, private cancel, stale and replay",()=>{
  const g=bench(["张飞","卧龙诸葛亮"],[["决斗"]]);
  const red=take(g,"桃"),black=take(g,"杀","♣");
  g.players[1].hand.push(red,black);
  equip(g,1,"青釭剑");
  const sword=g.players[1].equipment.weapon!;
  const q=play(g,"决斗",1),e=trigger(q,wolong.kanpo);
  if(q.prompt?.kind!=="counter")throw Error("No counter request");
  expect(kanpoOptions(q,e,q.prompt).map(a=>a.card)).toEqual([black,sword]);
  const before=JSON.stringify(q);
  expect(kanpo(q,e,null)).toBe(false);
  expect(kanpo(q,e,red)).toBe(false);
  expect(kanpo(q,{...e,at:-1},sword)).toBe(false);
  expect(JSON.stringify(q)).toBe(before);
  function settle(copy:Game){
    expect(kanpo(copy,e,sword)).toBe(true);
    expect(kanpo(copy,e,sword)).toBe(false);
    // Drive the original response continuation, without an extra play resume.
    return choose({...copy,prompt:{kind:"pick",actor:1,title:"continue",options:[{label:"ok",steps:[]}]}});
  }
  const restored=settle(JSON.parse(before)),done=settle(q);
  expect(done.events).toEqual(restored.events);
  expect(done.events.some(x=>x.type==="cancel")).toBe(true);
  expect(done.players[1].hp).toBe(3);
  expect(done.players[1].hand).toEqual([red,black]);
  expect(done.discardPile.includes(sword)).toBe(true);
});
