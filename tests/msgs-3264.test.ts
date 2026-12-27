import { expect,test } from "nsh/test";
import { bench } from "./lab.ts";
import { take,equip } from "./position.ts";
import { checkState } from "../engine/invariants.ts";
import { resolveEffect } from "../engine/effects.ts";
import { perspective } from "../engine/view.ts";
import type { Game } from "../engine/model.ts";
import type { BrothersState } from "../engine/abilities/msgs-3264.ts";
import { brothers,brothersSlash,derived,inherit,settleBrothers,slashBenefits } from "../engine/abilities/msgs-3264.ts";

function setup(){
  const g=bench(["刘备","马超","关羽","黄盖"],[["桃","闪"]]);
  const s:BrothersState={actor:0,versionKey:brothers.versionKey};
  return {g,s,cards:g.players[0].hand.slice()};
}

// Run actual target, dodge, damage and settlement effects. Stop at the
// play-phase resume boundary so no shared transition entry point is changed.
function resolve(g:Game,s:BrothersState,phase:number){
  const seq=s.pending?.seq;
  while(!g.prompt){
    const e=g.stack.pop()!;
    if(e.kind==="resume"){
      if(seq!=null)settleBrothers(s,seq);
      g.prompt={kind:"play",actor:0};
      break;
    }
    if(e.kind==="afterDamage"&&seq!=null){
      expect(inherit(g,s,phase,seq+1,e)).toBe(false);
      expect(inherit(g,s,phase,seq,e)).toBe(true);
      expect(inherit(g,s,phase,seq,e)).toBe(false);
    }
    if(e.kind==="start"||e.kind==="phase"||e.kind==="skip"||e.kind==="phaseBody"||
       e.kind==="next"||e.kind==="extraTurn")throw Error("Unexpected turn change");
    resolveEffect(g,e);
  }
  checkState(g);
}

test("msgs-3264-classic [sk-4757] 父魂 pays two private hand cards and earns both skills on actual damage",()=>{
  const {g,s,cards}=setup();
  expect(brothersSlash(g,s,8,g.revision,"sk-4757",cards,1)).toBe(true);
  expect(g.players[0].hand).toEqual([]);
  expect(g.resolving).toEqual(cards);
  expect(derived(g,s,"sk-4758")).toBe(false);
  const restored=JSON.parse(JSON.stringify(s));
  resolve(g,restored,8);
  expect(g.players[1].hp).toBe(g.players[1].maxHp-1);
  expect(cards.every(c=>g.discardPile.includes(c))).toBe(true);
  expect(derived(g,restored,"sk-4758")).toBe(true);
  expect(derived(g,restored,"sk-4759")).toBe(true);
  g.turn.number++;
  expect(derived(g,restored,"sk-4758")).toBe(false);
  expect(derived(g,restored,"sk-4759")).toBe(false);
});

test("msgs-3264-classic [sk-4757] 父魂 cancellation, zone, stale, wrong print and range reject privately",()=>{
  const {g,s,cards}=setup();
  equip(g,0,"八卦阵");
  const before=perspective(g,1);
  const play=(ids:number[]|null)=>brothersSlash(g,s,8,g.revision,"sk-4757",ids,1);
  expect(play(null)).toBe(false);
  expect(play([cards[0],cards[0]])).toBe(false);
  expect(play([cards[0],g.players[0].equipment.armor!])).toBe(false);
  expect(brothersSlash(g,{...s,versionKey:"msgs-3264-other"},8,g.revision,"sk-4757",cards,1)).toBe(false);
  expect(brothersSlash(g,s,8,g.revision-1,"sk-4757",cards,1)).toBe(false);
  expect(brothersSlash(g,s,8,g.revision,"sk-4757",cards,2)).toBe(false);
  expect(perspective(g,1)).toEqual(before);
  expect(g.players[0].hand).toEqual(cards);
  g.players[1].shield=1;
  expect(play(cards)).toBe(true);
  resolve(g,s,8);
  expect(s.pending).toBe(undefined);
  expect(derived(g,s,"sk-4759")).toBe(false);
});

test("msgs-3264-classic [sk-4757] 父魂 duel response spends two but grants nothing",()=>{
  const {g,s,cards}=setup();
  g.prompt={kind:"duel",actor:0,source:1};
  expect(brothersSlash(g,s,8,g.revision,"sk-4757",cards,null)).toBe(true);
  expect(g.resolving).toEqual(cards);
  expect(g.events.at(-1)).toMatchObject({type:"respond",as:"杀"});
  expect(g.turn.attacks).toBe(0);
  expect(s.pending).toBe(undefined);
});

test("msgs-3264-classic [sk-4758] 武圣 and [sk-4759] 咆哮 distinguish turn and phase; diamond ignores range",()=>{
  const {g,s}=setup();
  const p=g.players[0];
  const black=take(g,"杀","♠"),red=take(g,"闪","♦");
  p.hand.push(black,red);
  const play=(skill:"sk-4758"|"printed",card:number)=>brothersSlash(g,s,9,g.revision,skill,[card],2);
  expect(play("sk-4758",red)).toBe(false);
  s.grantTurn=g.turn.number;
  g.turn.attacks=1;
  expect(play("sk-4758",black)).toBe(false);
  expect(play("printed",black)).toBe(false);
  expect(play("sk-4758",red)).toBe(true);
  resolve(g,s,9);
  expect(slashBenefits(g,s,10,false)).toEqual({unlimited:true,unranged:false});
  expect(play("printed",black)).toBe(true);
  resolve(g,s,9);
  expect(g.players[2].hp).toBe(g.players[2].maxHp-2);
});
