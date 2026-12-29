import {test,expect} from "nsh/test";
import {encode,legalActions,perspective,restore,submit,trySubmit,turnLimit} from "../engine/index.ts";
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

test("[sk-2773] 2762 巨贾 · lord cap 4, 资援 private sum 13 and heal only injured recipient",()=>{
  const key="msgs-2762-classic";
  let m=offer(key,5);
  expect(m.state.players[0].hand.length).toBe(10);
  const lord=m.state.players[0],events=m.state.events.length;
  expect(lord.maxHp).toBe(4);
  expect(turnLimit(m.state,lord)).toBe(8);
  expect(turnLimit(m.state,{...lord,hp:2})).toBe(6);
  expect(turnLimit(m.state,{...lord,silenced:true})).toBe(8);
  expect(m.state.events.length).toBe(events);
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

test("2828 秉清 · each use unwinds before a private, optional, seat-bound choice",()=>{
  const key="msgs-2828-classic";
  let m=at07(key,5);
  for(const [rev,branch] of [[11,"draw"],[14,"discard"],[18,"damage"]] as const){
    while(m.state.revision<rev)m=submit(m,giftDecision(m.state,key));
    const g=m.state,a=giftDecision(g,key),q=g.prompt;
    if(q?.kind!=="pick")throw Error("Missing Bingqing choice");
    expect(perspective(g,1).actions.length).toBe(0);
    expect(trySubmit(m,{...a,actor:1}).accepted).toBe(false);
    expect(trySubmit(m,{...a,type:"choose",index:q.options.length}).accepted).toBe(false);
    if(branch==="discard"){
      expect(q.options.filter(o=>o.target===0 && o.label.includes("手牌 · ")).length).toBe(g.players[0].hand.length);
      expect(q.options.some(o=>o.target===0 && o.label.includes("装备 · "))).toBe(true);
      expect(q.options.filter(o=>o.target===4).map(o=>o.label)).toEqual(["许褚 · 随机手牌"]);
    }
    if(branch==="damage")expect(q.options.some(o=>o.target===0)).toBe(false);
    const cancel=submit(m,legalActions(g).at(-1)!);
    expect(cancel.state.events.some(e=>e.seq>g.sequence && e.type==="skill" && e.origin)).toBe(false);
    expect(cancel.state.mao?.pending.length).toBe(0);
    const saved=encode(m);
    m=submit(restore(pilotIdentity(5,key),saved),a);
    expect(m.state.events.some(e=>e.seq>g.sequence && e.type==="skill" && e.origin?.branchId===branch)).toBe(true);
    expect(g.mao?.pending.length).toBe(1);
    if(branch==="draw")expect(m.state.players[0].hand.length).toBe(g.players[0].hand.length+2);
    if(branch==="discard")expect(m.state.transfers.some(t=>t.dst===1)).toBe(true);
    if(branch==="damage")expect(m.state.players[1].hp).toBe(g.players[1].hp-1);
  }
});
