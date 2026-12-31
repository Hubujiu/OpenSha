import {newMatch,chooseBotAction,perspective,submit} from "../engine/index.ts";
import {identity} from "../standard/identity.ts";
import {test,expect} from "nsh/test";
import {bench} from "./lab.ts";
import {equip} from "./position.ts";
import {installNext as arm,resolveDuel as compare,revealOwned as declare,depart as lost,mayTarget,
  reserveSlots as muster,bookmarkPhase as ownerPhase,awardRank as reward} from "../engine/atomic/staged.ts";
import {deferredFor,adjusted} from "../engine/skill-dsl/staged-book.ts";
const yangHu=deferredFor("msgs-3670-classic")!;
import type {Bookmark as Command} from "../engine/atomic/staged.ts";

function opening(left:number,right:number){
  const g=bench(["张飞","赵云"]);
  const s:Command={versionKey:yangHu.versionKey,actor:0};
  const [card,other]=[left,right].map((rank,i)=>{
    const [id]=g.drawPile.splice(g.drawPile.findIndex(k=>g.scenario.cards[k].rank===rank),1);
    g.players[i].hand.push(id);
    return id;
  });
  g.turn.phase="end";g.prompt=null;
  expect(declare(g,s,g.sequence,card)).toBe(true);
  expect(g.events.some(e=>e.type==="reveal" && e.card===other)).toBe(false);
  g.turn.number++;
  ownerPhase(g,s,"start");
  g.turn.phase="play";
  ownerPhase(g,s,"play");
  return {g,s,card,other};
}
test("[msgs-3670-classic-sk-3674] 明伐 expiry, decline, departure and private reply",()=>{
  const {g,s,other,card}=opening(7,8);
  const before=JSON.stringify([g,s]);
  expect(compare(g,s,g.sequence-1,{target:1,other})).toBe(undefined);
  expect(compare(g,s,g.sequence,{target:1,other:card})).toBe(undefined);
  expect(JSON.stringify([g,s])).toBe(before);
  expect(compare(g,s,g.sequence,null)).toBe("declined");
  ownerPhase(g,s,"play");
  expect(compare(g,s,g.sequence,{target:1,other})).toBe(undefined);
  const b=opening(7,8);
  lost(b.s,b.card,true);
  expect(b.s.shown?.card).toBe(b.card);
  lost(b.s,b.card);
  expect(b.s.shown).toBe(undefined);
  const c=opening(8,8);
  ownerPhase(c.g,c.s,"finish");
  expect(c.s.shown).toBe(undefined);
});
test("[msgs-3670-classic-sk-3674] 明伐 boost, win, replay, tie and cleanup",()=>{
  expect(adjusted(yangHu,12)).toBe(13);
  const a=opening(7,8);
  const b=JSON.parse(JSON.stringify(a));
  for(const {g,s,other} of [a,b]){
    const ticket=compare(g,s,g.sequence,{target:1,other});
    if(!ticket || typeof ticket==="string")throw Error("expected win");
    reward(g,ticket);reward(g,ticket);
    expect(g.players[0].hand.length).toBe(1);
    expect(g.scenario.cards[g.players[0].hand[0]].rank).toBe(6);
  }
  expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  const {g,s,other}=opening(7,9);
  expect(compare(g,s,g.sequence,{target:1,other})).toBe("blocked");
  expect(mayTarget(g,s,1)).toBe(false);
  expect(mayTarget(g,s,0)).toBe(true);
  ownerPhase(g,s,"finish");
  expect(mayTarget(g,s,1)).toBe(true);
});
test("[msgs-3670-classic-sk-3676] 戎备 rejects closed slots and re-use, commits equipment deterministically",()=>{
  const g=bench(["张飞","赵云"]);
  const s={versionKey:yangHu.versionKey,actor:0};
  equip(g,1,"八卦阵");
  g.players[1].disabled=["weapon","offensive","defensive","treasure"];
  const before=JSON.stringify(g);
  expect(muster(g,s,g.sequence,1)).toBe(undefined);
  expect(muster(g,s,g.sequence-1,0)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  g.players[1].disabled=["offensive","defensive","treasure"];
  const copy=JSON.parse(JSON.stringify(g));
  for(const x of [g,copy]){
    const q=muster(x,s,x.sequence,1);
    if(!q)throw Error("missing slot");
    expect(q.pending).toEqual(["weapon"]);
    expect(arm(x,q)).toBe(true);
    expect(x.events[x.events.length-1].type).toBe("play");
    expect(arm(x,q)).toBe(false);
    expect(muster(x,s,x.sequence,0)).toBe(undefined);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

test("[sk-3676] 戎备 · a buried weapon respects the identity top-card ledger",()=>{
  let m=newMatch(identity(5),0);
  while(m.state.revision<5)m=submit(m,chooseBotAction(perspective(m.state,m.state.prompt!.actor)));
  // Isolated equipment continuation on a real deal. No forged identity action.
  const g=m.state,stock=g.drawPile.slice(),seq=g.sequence;
  g.transfers=[];
  expect(stock.at(-1)).toBe(19);
  expect(arm(g,{target:1,turn:g.turn.number,pending:["weapon"]})).toBe(true);
  for(const t of g.transfers){
    if(t.src===0)expect(stock.pop()).toBe(t.id);
    if(t.dst===0)stock.push(t.id);
  }
  expect(g.drawPile).toEqual(stock);
  expect(g.resolving).toEqual([138]);
  expect(g.events.filter(e=>e.seq>seq).map(e=>e.type)).toEqual(["play"]);
});
