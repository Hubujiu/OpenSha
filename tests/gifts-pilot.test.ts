import {test,expect} from "nsh/test";
import {encode,legalActions,perspective,restore,submit,trySubmit} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {at07} from "./h207.ts";
import {giftDecision} from "./gifts.ts";

function offer(key:string,step:number){
  const m=at07(key,step),a=giftDecision(m.state,key);
  expect(a.type).toBe("activate");
  const t=submit(m,a),observed=perspective(t.state,1).prompt;
  expect(observed?.kind==="pick" && observed.options).toEqual([]);
  const before=encode(t);
  expect(trySubmit(t,a).accepted).toBe(false);
  expect(trySubmit(t,{...legalActions(t.state)[0],actor:1}).accepted).toBe(false);
  expect(encode(t)).toBe(before);
  const decline=submit(t,legalActions(t.state).at(-1)!);
  expect(decline.state.sequence).toBe(m.state.sequence);
  expect(decline.state.players[0].hand).toEqual(m.state.players[0].hand);
  const r=restore(pilotIdentity(5,key),before);
  expect(r.state).toEqual(t.state);
  return r;
}
test("3986 抚蛮 · private Slash then distinct recipient, silent cancellation",()=>{
  const key="msgs-3986-classic";
  const t=offer(key,5),u=submit(t,legalActions(t.state)[0]);
  const v=submit(u,legalActions(u.state)[0]);
  const gift=v.state.h109c!.gifts[0];
  expect(gift.target).toBe(1);
  expect(v.state.players[1].hand.includes(gift.id)).toBe(true);
  expect(v.state.players[0].hand.includes(gift.id)).toBe(false);
  expect(v.state.turn.flags.includes("抚蛮/1")).toBe(true);
  expect(u.state.h109c).toBe(undefined);
});

test("2762 巨贾 · lord cap 4, 资援 private sum 13 and heal only injured recipient",()=>{
  const key="msgs-2762-classic";
  let m=offer(key,5);
  expect(m.state.players[0].hand.length).toBe(10);
  const original=m.state.players[0].hand;
  for(let n=0;n<3;n++)m=submit(m,giftDecision(m.state,key));
  const full=submit(m,giftDecision(m.state,key));
  expect(full.state.players[1].hp).toBe(m.state.players[1].maxHp);
  const donated=original.filter(id=>!full.state.players[0].hand.includes(id));
  expect(donated.reduce((n,i)=>n+m.state.scenario.cards[i].rank,0)).toBe(13);
  expect(donated.every(i=>full.state.players[1].hand.includes(i))).toBe(true);
  expect(legalActions(full.state).some(a=>a.type==="activate" && a.name.startsWith(key))).toBe(false);
  const p=m.state.players[1];
  p.hp--;
  const healed=submit(m,giftDecision(m.state,key));
  expect(healed.state.players[1].hp).toBe(p.maxHp);
});
