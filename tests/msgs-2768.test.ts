import {expect,test} from "nsh/test";
import {guard,guardCosts,returnGuarded,supportsWenPin,wenPin} from "../engine/abilities/msgs-2768.ts";
import {resolveEffect} from "../engine/effects.ts";
import {commit} from "../engine/use.ts";
import type {Game} from "../engine/model.ts";
import type {Suit} from "../engine/cards.ts";
import {setup,take,equip} from "./position.ts";

function windowFor(name="杀",suit:Suit="♥",extra?:number[]){
  const g=setup([[],[],["闪"]]),card=take(g,name,suit);
  g.players[0].hand.push(card);
  g.players[1].hp=3;
  g.players[2].general=wenPin;
  g.prompt=null;
  commit(g,{actor:0,target:1,card,extra});
  while(g.stack.at(-1)?.kind==="time" || g.stack.at(-1)?.kind==="bus"){
    const e=g.stack.pop()!;
    if(e.kind==="time" || e.kind==="bus")resolveEffect(g,e);
  }
  expect(g.stack.at(-1)?.kind).toBe("targetCheck");
  const decision={actor:2,revision:g.revision,seq:g.sequence,skillId:"sk-2771",cost:g.players[2].hand[0]};
  return {g,decision,card};
}
function close(g:Game){
  while(g.stack.at(-1)?.kind==="time" || g.stack.at(-1)?.kind==="bus"){
    const e=g.stack.pop()!;
    if(e.kind==="time" || e.kind==="bus")resolveEffect(g,e);
  }
  expect(g.stack.pop()?.kind).toBe("resume");
  g.turn.phase="end";
  g.stack.push({kind:"next",after:0});
  return returnGuarded(g);
}

test("[sk-2771] redirect replaces the actual single slash continuation, private cost, public branch",()=>{
  const {g,decision}=windowFor(),top=g.drawPile.at(-1);
  expect(guardCosts(g,2,0)).toEqual([]);
  expect(guardCosts(g,2,2)).toEqual([decision.cost]);
  const copy:Game=JSON.parse(JSON.stringify(g));
  for(const game of [g,copy]){
    expect(guard(game,{...decision,branch:"redirect"})).toBe(true);
    expect(game.players[2].hand).toEqual([top]);
    expect(game.discardPile.includes(decision.cost)).toBe(true);
    expect(game.stack.find(e=>e.kind==="target")).toMatchObject({use:{target:2}});
    expect(game.events.find(e=>e.seq===decision.seq+1)).toMatchObject({type:"skill",actor:2,
      origin:{versionKey:"msgs-2768-classic",skillId:"sk-2771",branchId:"redirect",sourceId:"printed"}});
    expect(guard(game,{...decision,branch:"redirect"})).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});

test("[sk-2771] black trick and delay are held across serialization, returned once to user",()=>{
  for(const [name,suit] of [["过河拆桥","♠"],["兵粮寸断","♣"]] as const){
    const {g,decision,card}=windowFor(name,suit);
    equip(g,2,"八卦阵");
    expect(guard(g,{...decision,cost:g.players[2].equipment.armor,branch:"hold"})).toBe(true);
    expect(g.players[2].equipment.armor).toBe(undefined);
    expect(g.stack.some(e=>e.kind==="target" || e.kind==="settle")).toBe(false);
    expect(g.resolving.includes(card)).toBe(false);
    expect(returnGuarded(g)).toBe(false);
    const copy:Game=JSON.parse(JSON.stringify(g));
    for(const game of [g,copy]){
      expect(close(game)).toBe(true);
      expect(game.players[0].hand).toEqual([card]);
      expect(returnGuarded(game)).toBe(false);
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  }
});
test("[sk-2771] dead user cannot regain the card",()=>{
  const {g,decision,card}=windowFor();
  expect(guard(g,{...decision,branch:"hold"})).toBe(true);
  g.players[0].life="dead";
  expect(close(g)).toBe(true);
  expect(g.discardPile.includes(card)).toBe(true);
  expect(g.players[0].hand).toEqual([]);
});
test("[sk-2771] wrong skill, stale command, foreign card and pass never pay or announce",()=>{
  const {g,decision,card}=windowFor(),before=JSON.stringify(g);
  for(const change of [{skillId:"sk-16280"},{revision:-1},{seq:-1},{cost:card},{actor:1}]){
    expect(guard(g,{...decision,...change,branch:"hold"})).toBe(false);
    expect(JSON.stringify(g)).toBe(before);
  }
  expect(guard(g,{...decision,branch:"pass",cost:undefined})).toBe(true);
  expect(g.stack.find(e=>e.kind==="target")).toMatchObject({use:{target:1}});
  expect(g.sequence).toBe(decision.seq);
  expect(g.players[2].hand).toEqual([decision.cost]);
});
test("[sk-2771] reject red tricks, multiple targets, concealed or wrong version, equal HP and late use",()=>{
  for(const {g} of [windowFor("决斗","♦"),windowFor("杀","♥",[3])])expect(guardCosts(g,2,2)).toEqual([]);
  const {g}=windowFor();
  g.players[2].concealed=true;
  expect(guardCosts(g,2,2)).toEqual([]);
  g.players[2].concealed=false;
  const wrong={...wenPin,versionKey:"msgs-2768-other"};
  g.players[2].general=wrong;
  expect(guardCosts(g,2,2)).toEqual([]);
  g.players[2].general=wenPin;
  g.players[1].hp=4;
  expect(guardCosts(g,2,2)).toEqual([]);
  g.players[1].hp=3;
  g.stack.pop();
  expect(guardCosts(g,2,2)).toEqual([]);
});
test("[sk-2771] mode flags follow the classic page",()=>{
  expect(["身份","国战","欢乐","3V3"].map(supportsWenPin)).toEqual([true,false,true,false]);
});
