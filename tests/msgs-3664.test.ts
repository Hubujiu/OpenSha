import { expect,test } from "nsh/test";
import { answer,compareMenu,cues,donors,hannan,jiebing,startYang,yang } from "../engine/abilities/msgs-3664.ts";
import { bench,fixture } from "./lab.ts";
import { equip,take } from "./position.ts";

test("3664/3668: cancel before payment, seal privately, resume and deal real damage in either direction",()=>{
  for(const [a,b,winner] of [[12,2,0],[2,12,1],[7,7,-1]]){
    const g=bench(["张飞","关羽","赵云"]),s=startYang(0);
    const give=(seat:number,rank:number)=>{
      const index=g.drawPile.findIndex(id=>g.scenario.cards[id].rank===rank);
      const card=g.drawPile.splice(index,1)[0];
      g.players[seat].hand.push(card);
      return card;
    };
    const first=give(0,a),other=give(1,b);
    expect(hannan(g,s,yang.hannan,g.revision,null)).toBe(undefined);
    expect(hannan(g,s,yang.hannan,g.revision,2)).toBe(undefined);
    expect(hannan(g,s,yang.hannan,g.revision,1)).toEqual(cues.challenge);
    const before=JSON.stringify(g);
    expect(compareMenu(g,s,1)).toEqual([]);
    answer(g,s,g.revision,0,first);
    expect(JSON.stringify(g)).toBe(before);
    expect(compareMenu(g,s,1)).toEqual([other]);
    expect(compareMenu(g,s,2)).toEqual([]);
    const copy=JSON.parse(JSON.stringify(s));
    expect(answer(g,copy,g.revision+1,1,other)).toBe(undefined);
    const steps=answer(g,copy,g.revision,1,other)!;
    expect(g.discardPile).toEqual([first,other]);
    expect(g.events.slice(-2).map(e=>e.type)).toEqual(["reveal","reveal"]);
    if(winner===-1)expect(steps).toEqual([]);
    else expect(fixture(g,...steps).players[1-winner].hp).toBe(3);
    expect(hannan(g,copy,yang.hannan,g.revision,1)).toBe(undefined);
  }
});

test("3664/3667: source excluded, one acquisition per hit, revealed equipment is used",()=>{
  const g=bench(["张飞","关羽","赵云"],[[],["闪"]]),s=startYang(0);
  equip(g,2,"青釭剑");
  const hit={seq:1,target:0,source:1,amount:2};
  expect(donors(g,s,yang.jiebing,hit)).toEqual([2]);
  expect(jiebing(g,s,yang.jiebing,hit,1)).toBe(undefined);
  expect(jiebing(g,s,yang.hannan,hit,2)).toBe(undefined);
  const result=jiebing(g,s,yang.jiebing,hit,2)!;
  expect(g.events.slice(-1)[0]).toMatchObject({type:"reveal",card:result.card,actor:0});
  expect(fixture(g,...result.steps).players[0].equipment.weapon).toBe(result.card);
  g.players[2].hand.push(take(g,"酒"));
  expect(jiebing(g,s,yang.jiebing,hit,2)).toBe(undefined);
});

test("3664/3667: source-free damage, seeded random hand acquisition survives replay",()=>{
  const make=()=>bench(["张飞","关羽"],[[],["杀","闪","酒"]]);
  const hit={seq:2,target:0,source:null,amount:1},g=make(),q=make();
  const r=jiebing(g,startYang(0),yang.jiebing,hit,1)!;
  expect(jiebing(q,startYang(0),yang.jiebing,hit,1)).toEqual(r);
  expect(g.rng).toBe(q.rng);
  expect(g.players[0].hand).toEqual([r.card]);
  expect(r.steps).toEqual([]);
});
