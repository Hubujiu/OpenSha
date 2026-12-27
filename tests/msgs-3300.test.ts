import {expect,test} from "nsh/test";
import {setup} from "./position.ts";
import {resolveEffect} from "../engine/effects.ts";
import {man3300,junxing,reply3300,replies3300,yuce} from "../engine/abilities/msgs-3300.ts";

function start(){
  const g=setup([["决斗","闪","杀"],["乐不思蜀","桃","八卦阵"],[],[],[]]);
  g.prompt=null;
  g.players[0].general=man3300;
  g.stack=[];
  return g;
}
test("[sk-3301] 峻刑 private response, delayed trick and trick share category, replay and phase limit",()=>{
  const g=start(),[a,b]=g.players[0].hand,[delay,peach,armor]=g.players[1].hand;
  expect(junxing(g,0,g.revision,1,[a,b])).toBe(true);
  expect(replies3300(g,0)).toBe(undefined);
  expect(replies3300(g,1)?.cards).toEqual([armor]);
  for(const id of [delay,peach])expect(reply3300(g,1,g.revision,id)).toBe(false);
  const saved=JSON.parse(JSON.stringify(g));
  for(const state of [g,saved]){
    expect(reply3300(state,1,state.revision,armor)).toBe(true);
    expect(state.discardPile.includes(armor)).toBe(true);
    expect(junxing(state,0,state.revision,1,state.players[0].hand)).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(saved));
});
test("[sk-3301] 峻刑 cancel, stale, duplicate, self and wrong phase cost nothing; flip draws X",()=>{
  const g=start(),[a,b]=g.players[0].hand;
  const before=JSON.stringify(g);
  for(const cards of [null,[],[a,a],[g.drawPile[0]]])expect(junxing(g,0,g.revision,1,cards)).toBe(false);
  expect(junxing(g,0,g.revision,0,[a])).toBe(false);
  expect(junxing(g,0,g.revision+1,1,[a])).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.turn.phase="discard";
  expect(junxing(g,0,g.revision,1,[a])).toBe(false);
  g.turn.phase="play";
  junxing(g,0,g.revision,1,[a,b]);
  expect(reply3300(g,1,g.revision,null)).toBe(true);
  expect(g.players[1].faceDown).toBe(true);
  expect(g.players[1].hand).toHaveLength(5);
  expect(g.edits[1].at(-1)).toEqual({kind:5,value:0});
});
test("[sk-3302] 御策 after damage only, hidden and null source rejected, pass consumes opportunity",()=>{
  const g=start(),card=g.players[0].hand[0];
  expect(yuce(g,0,g.revision,card)).toBe(false);
  g.stack.push({kind:"afterDamage",actor:0,source:null,amount:1});
  expect(yuce(g,0,g.revision,card)).toBe(false);
  g.stack.push({kind:"afterDamage",actor:0,source:1,amount:1});
  g.players[0].concealed=true;
  expect(yuce(g,0,g.revision,card)).toBe(false);
  g.players[0].concealed=false;
  const seq=g.sequence;
  yuce(g,0,g.revision,null);
  expect(yuce(g,0,g.revision,card)).toBe(false);
  expect(g.sequence).toBe(seq);
});
test("[sk-3302] 御策 reveal without paying, source chooses different card or one heal",()=>{
  for(const heal of [true,false]){
    const g=start(),p=g.players[0],card=p.hand[0],id=g.players[1].hand[1];
    p.hp=1;
    g.stack.push({kind:"afterDamage",actor:0,source:1,amount:2});
    expect(yuce(g,0,g.revision,card)).toBe(true);
    expect(g.events.at(-1)).toMatchObject({type:"reveal",actor:0,card});
    expect(p.hand.includes(card)).toBe(true);
    expect(reply3300(g,1,g.revision,heal?null:id)).toBe(true);
    if(heal){
      const e=g.stack.pop();
      if(e?.kind!=="heal")throw Error("missing heal");
      resolveEffect(g,e);
    }
    expect(p.hp).toBe(heal?2:1);
    expect(g.discardPile.includes(id)).toBe(!heal);
  }
});
