import {test,expect} from "nsh/test";
import {finishExchange,exchangePrice,payGather,gatherCosts,trackMaterials} from "../engine/atomic/stocks.ts";
import {catalogHero} from "../content/hero-catalog.ts";
import {stockLimit} from "../engine/skill-dsl/stock-book.ts";
import {setup,take} from "./position.ts";
import {locations} from "../engine/ledger.ts";
import {perspective} from "../engine/view.ts";
import type {Game} from "../engine/model.ts";

function board(){
  const g=setup([["杀","无中生有","桃"],[],[],[],[]]),p=g.players[0];
  p.general=catalogHero("msgs-14393-classic").general;p.hp=p.maxHp=3;
  p.equipment.weapon=take(g,"青釭剑");
  g.prompt=null;g.stack=[];return g;
}
test("[sk-14394] 灌沙取消、错误时机、过期、基本牌不足皆不修改牌序",()=>{
  const g=board(),p=g.players[0],before=JSON.stringify(g);
  expect(finishExchange(g,0,g.sequence,false)).toBe(false);
  expect(finishExchange(g,1,g.sequence,true)).toBe(false);
  expect(finishExchange(g,0,g.sequence+1,true)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.turn.phase="draw";expect(exchangePrice(g,p)).toEqual([]);
  g.turn.phase="play";g.drawPile=g.drawPile.slice(0,3);
  const short=JSON.stringify(g);
  expect(finishExchange(g,0,g.sequence,true)).toBe(false);
  expect(JSON.stringify(g)).toBe(short);
});
test("[sk-14394] 灌沙等量替换手牌和装备，牌名计数，未取走牌保序，限定技",()=>{
  const g=board(),p=g.players[0],stock=g.drawPile.slice(),seq=g.sequence;
  const old=exchangePrice(g,p);
  expect(finishExchange(g,0,seq,true)).toBe(true);
  expect(old.every(id=>g.discardPile.includes(id))).toBe(true);
  expect(p.hand.length).toBe(4);expect(p.equipment.weapon).toBe(undefined);
  expect(p.hand.every(id=>g.scenario.cards[id].family==="基本")).toBe(true);
  expect(g.drawPile).toEqual(stock.filter(id=>!p.hand.includes(id)));
  expect(stockLimit(p.general?.versionKey,g.turn.flags)).toBe(new Set(p.hand.map(i=>g.scenario.cards[i].name)).size);
  expect(perspective(g,1).events.some(e=>e.seq>seq && "card" in e)).toBe(false);
  expect(finishExchange(g,0,g.sequence,true)).toBe(false);
  expect(locations(g).length).toBe(162);
});
test("[sk-14395] 急御不能弃装备或伪造成本，不因失去而重置，使用全部后只追加一次",()=>{
  const g=board(),p=g.players[0],saved=JSON.stringify(g);
  for(const id of [null,p.equipment.weapon!,999])expect(payGather(g,0,g.sequence,id)).toBe(false);
  expect(payGather(g,0,g.sequence+1,p.hand[0])).toBe(false);
  expect(JSON.stringify(g)).toBe(saved);
  expect(payGather(g,0,g.sequence,p.hand[0])).toBe(true);
  const [first,second]=p.hand.slice(-2);
  expect(["锦囊","延时"].includes(g.scenario.cards[first].family!)).toBe(true);
  expect(g.scenario.cards[second].family).toBe("装备");
  const restored:Game=JSON.parse(JSON.stringify(g));
  for(const x of [g,restored]){
    const owner=x.players[0];
    trackMaterials(x,{actor:0,card:first});
    trackMaterials(x,{actor:1,card:second});
    expect(gatherCosts(x,owner)).toEqual([]);
    trackMaterials(x,{actor:0,card:second});
    expect(payGather(x,0,x.sequence,owner.hand[0])).toBe(true);
    trackMaterials(x,{actor:0,card:second,materials:owner.hand});
    expect(gatherCosts(x,owner)).toEqual([]);locations(x);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(restored));
});
