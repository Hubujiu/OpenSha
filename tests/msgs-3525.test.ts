import { expect,test } from "nsh/test";
import { bindHuang,cues,finishLiegong,huangSlash,liegongBlocked,mouHuangzhong,
  openLiegong,recordLiegong,type HuangState } from "../engine/abilities/msgs-3525.ts";
import { checkState } from "../engine/invariants.ts";
import { bench,fixture } from "./lab.ts";
import { take } from "./position.ts";

function start(){
  const g=bench(["孙权","黄盖","刘备"]);
  const s=bindHuang(mouHuangzhong.versionKey,0);
  const card=take(g,"杀","♠"),peach=take(g,"桃","♥"),other=take(g,"杀","♣");
  g.players[0].hand.push(card,peach);
  g.players[2].hand.push(other);
  return {g,s,u:{actor:0,target:1,card},peach,other,at:g.revision};
}

test("[sk-3527] unarmed Slashes become normal on use and response, not other attacks or other actors",()=>{
  const {g,s,u,peach}=start();
  expect(()=>bindHuang("msgs-1896-classic",0)).toThrow();
  const fire={...u,card:take(g,"火杀")};
  const reply={...u,target:null,card:take(g,"雷杀")};
  expect(huangSlash(g,s,fire)).toMatchObject({as:"杀",element:"normal"});
  expect(huangSlash(g,s,reply)).toMatchObject({as:"杀",element:"normal"});
  expect(huangSlash(g,s,{...u,card:peach}).as).toBe(undefined);
  expect(huangSlash(g,s,{...fire,actor:2}).as).toBe(undefined);
  g.players[0].equipment.weapon=take(g,"诸葛连弩");
  expect(huangSlash(g,s,fire).as).toBe(undefined);
  expect(huangSlash(g,s,reply).as).toBe(undefined);
});

test("[sk-3527] only own uses and confirmed incoming cards count once; decline retains marks and deck",()=>{
  const {g,s,u,at,peach,other}=start();
  const incoming={actor:2,target:0,card:other};
  expect(recordLiegong(g,s,incoming,"use")).toBe(false);
  expect(recordLiegong(g,s,u,"target")).toBe(false);
  expect(recordLiegong(g,s,{...u,target:0},"target")).toBe(false);
  expect(recordLiegong(g,s,{...u,materials:[u.card,peach]},"use")).toBe(false);
  expect(recordLiegong(g,s,incoming,"target")).toBe(true);
  expect(recordLiegong(g,s,incoming,"target")).toBe(false);
  expect(recordLiegong(g,s,u,"use")).toBe(true);
  const before=JSON.stringify(g);
  expect(openLiegong(g,s,at,1,{...u,extra:[2]},true)).toBe(undefined);
  expect(openLiegong(g,s,at,1,{...u,chosen:[1,2]},true)).toBe(undefined);
  expect(openLiegong(g,s,at,1,{...u,card:peach},true)).toBe(undefined);
  expect(openLiegong(g,s,at-1,1,u,true)).toBe(undefined);
  expect(openLiegong(g,s,at,1,u,false)).toBe(undefined);
  expect(openLiegong(g,s,at,1,u,true)).toBe(undefined);
  expect(finishLiegong(g,s,1)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.turn.number++;
  expect(s.suits).toEqual(["♣","♠"]);
});

test("[sk-3527] X=0 still restricts the specified target for this one Slash only",()=>{
  const {g,s,u,at,peach}=start();
  recordLiegong(g,s,u,"use");
  const out=openLiegong(g,s,at,3,u,true)!;
  expect(out.shown).toEqual([]);
  expect(out.bonus).toBe(0);
  expect(liegongBlocked(g,s,3,1,u)).toBe(true);
  expect(liegongBlocked(g,s,3,2,u)).toBe(false);
  expect(liegongBlocked(g,s,4,1,u)).toBe(false);
  expect(liegongBlocked(g,s,3,1,{card:peach})).toBe(false);
  expect(liegongBlocked(g,s,3,1,{card:u.card,materials:[u.card,peach]})).toBe(false);
  expect(finishLiegong(g,s,3)).toBe(true);
  expect(liegongBlocked(g,s,3,1,u)).toBe(false);
  expect(s.suits).toEqual([]);
});

test("[sk-3527] restored reveal exposes only top X, adds to existing bonus and drives native damage",()=>{
  function run(restore:boolean){
    const {g,s,u,at,peach,other}=start();
    const match=take(g,"杀","♠"),miss=take(g,"闪","♦");
    g.drawPile.push(miss,match);
    const seq=g.sequence,rest=g.drawPile.slice(0,-2);
    recordLiegong(g,s,{...u,card:peach},"use");
    recordLiegong(g,s,{actor:2,target:0,card:other},"target");
    recordLiegong(g,s,u,"use");
    const copy=(s:HuangState):HuangState=>restore?JSON.parse(JSON.stringify(s)):s;
    const pending=copy(s);
    const out=openLiegong(g,pending,at,5,{...u,bonus:1},true)!;
    expect(out.event).toEqual({address:cues.reveal,committed:true,visibility:"public",seq:seq+1});
    expect(out.shown).toEqual([match,miss]);
    expect(g.events.filter(e=>e.seq>seq&&e.type==="reveal").map(e=>"card" in e?e.card:null)).toEqual([match,miss]);
    expect(g.drawPile).toEqual(rest);
    expect(g.discardPile).toEqual([match,miss]);
    expect(out.bonus).toBe(1);
    expect(out.use.bonus).toBe(2);
    const active=copy(pending);
    expect(liegongBlocked(g,active,5,1,{card:peach})).toBe(true);
    const after=fixture(g,{kind:"apply",use:out.use});
    expect(after.players[1].hp).toBe(1);
    expect(finishLiegong(after,active,5)).toBe(true);
    expect(active.suits).toEqual([]);
    checkState(after);
    return {active,events:after.events,hp:after.players[1].hp,deck:after.drawPile};
  }
  expect(run(true)).toEqual(run(false));
});

test("[sk-3527] depleted stock cannot recycle the same physical reveal",()=>{
  const {g,s,u,at}=start();
  s.suits=["♠","♥","♣","♦"];
  const top=g.drawPile.pop()!;
  g.players[2].hand.push(...g.drawPile);
  g.drawPile=[top];
  const out=openLiegong(g,s,at,1,u,true)!;
  expect(out.shown).toEqual([top]);
  expect(out.bonus).toBe(1);
  checkState(g);
});
