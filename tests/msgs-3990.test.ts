import {expect,test} from "nsh/test";
import {setup} from "./position.ts";
import {attached,hand,trash} from "../engine/movement.ts";
import {locations} from "../engine/ledger.ts";
import {clearZones} from "../engine/zones.ts";
import {li3990,tuifeng,prepare3990,bonus3990} from "../engine/abilities/msgs-3990.ts";

function start(){
  const g=setup([["杀","闪","桃"],[],[],[],[]]);
  g.players[0].general=li3990;
  g.prompt=null;
  g.stack=[{kind:"afterDamage",actor:0,amount:2,source:1}];
  return g;
}
test("[sk-3991] 推锋 per point, attached ledger, prepare draw, expiry and private replay",()=>{
  const g=start(),p=g.players[0],ids=p.hand.slice(0,2);
  for(const id of ids)expect(locations(g)[id]).toBe(hand(0));
  const cue=tuifeng(g,0,g.revision,ids);
  expect(cue?.address).toMatchObject({skillId:"sk-3991",branchId:"store"});
  expect("card" in g.events.at(-1)!).toBe(false);
  for(const id of ids)expect(locations(g)[id]).toBe(attached(0));
  expect(tuifeng(g,0,g.revision,p.hand)).toBe(undefined);
  const saved=JSON.parse(JSON.stringify(g));
  for(const state of [g,saved]){
    state.turn.phase="prepare";
    state.stack=[{kind:"phaseBody",phase:"prepare"}];
    expect(prepare3990(state,0)?.address.branchId).toBe("release");
    expect(prepare3990(state,0)).toBe(undefined);
    for(const id of ids)expect(locations(state)[id]).toBe(trash);
    expect(state.players[0].hand).toHaveLength(5);
    expect(bonus3990(state,0)).toBe(0);
    state.turn.phase="play";
    expect(bonus3990(state,0)).toBe(2);
    expect(bonus3990(state,1)).toBe(0);
    state.turn.flags=[];
    expect(bonus3990(state,0)).toBe(0);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(saved));
});
test("[sk-3991] 推锋 stale, duplicate, excessive, hidden, wrong version and timing",()=>{
  const g=start(),p=g.players[0],id=p.hand[0];
  const before=JSON.stringify(g);
  for(const list of [[id,id],p.hand,[g.drawPile[0]]])expect(tuifeng(g,0,g.revision,list)).toBe(undefined);
  expect(tuifeng(g,0,g.revision+1,[id])).toBe(undefined);
  expect(tuifeng(g,1,g.revision,[id])).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  p.concealed=true;
  expect(tuifeng(g,0,g.revision,[id])).toBe(undefined);
  p.concealed=false;
  const wrong={...li3990,versionKey:"msgs-3990-other"};
  p.general=wrong;
  expect(tuifeng(g,0,g.revision,[id])).toBe(undefined);
  p.general=li3990;
  g.stack=[];
  expect(tuifeng(g,0,g.revision,[id])).toBe(undefined);
});
test("[sk-3991] 推锋 pass closes only this injury, death releases remaining attachments",()=>{
  const g=start(),p=g.players[0],id=p.hand[0],seq=g.sequence;
  tuifeng(g,0,g.revision,null);
  expect(tuifeng(g,0,g.revision,[id])).toBe(undefined);
  expect(g.sequence).toBe(seq);
  g.stack.push({kind:"afterDamage",actor:0,amount:1,source:null});
  expect(tuifeng(g,0,g.revision,[id])?.address.branchId).toBe("store");
  clearZones(g,p);
  expect(locations(g)[id]).toBe(trash);
});
