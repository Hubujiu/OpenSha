import {test,expect} from "nsh/test";
import {bench} from "./lab.ts";
import {emit} from "../engine/zones.ts";
import {bindRank,atlasUse,grant,peiXiu,scale} from "./set-trials.ts";

test("[msgs-4367-classic-sk-4369] 行图 only consecutive uses, divisor and multiple can coincide",()=>{
  const g=bench(["张飞","赵云"],[["杀"]]);
  bindRank(g);
  const s={actor:0,versionKey:peiXiu.versionKey};
  const play=(n?:number)=>{
    emit(g,{type:"play",actor:0,card:g.players[0].hand[0],target:1});
    return atlasUse(g,s,g.sequence,n);
  };
  expect(play(6)).toEqual({unlimited:false,draw:false});
  expect(atlasUse(g,s,g.sequence,2)).toBe(undefined);
  expect(scale(s,12)).toEqual({unlimited:true,draw:false});
  expect(play(3)).toEqual({unlimited:false,draw:true});
  expect(play(3)).toEqual({unlimited:true,draw:true});
  expect(g.stack[g.stack.length-1]).toEqual({kind:"draw",actor:0,count:1});
  play();
  expect(scale(s,3)).toEqual({unlimited:false,draw:false});
});

test("[msgs-4367-classic-sk-4368] 爵制 real price, remainder zero, stale, private seeded replay",()=>{
  const g=bench(["张飞","赵云"]);
  bindRank(g);
  const s={actor:0,versionKey:peiXiu.versionKey};
  const cards=[6,7].map(n=>g.drawPile.splice(g.drawPile.findIndex(i=>g.scenario.cards[i].rank===n),1)[0]);
  g.players[0].hand=cards.slice();
  const before=JSON.stringify(g),seq=g.sequence;
  for(const a of [[],[cards[0]],[cards[0],cards[0]],[cards[0],999]])expect(grant(g,s,seq,a)).toBe(false);
  expect(grant(g,s,seq-1,cards)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  const copy=JSON.parse(before);
  expect(grant(g,s,seq,cards)).toBe(true);
  grant(copy,s,seq,cards);
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  expect(g.discardPile.slice(-2)).toEqual(cards);
  const [id]=g.players[0].hand;
  expect(g.scenario.cards[id].rank).toBe(13);
  expect(g.events.some(e=>e.seq>seq && "card" in e && e.card===id)).toBe(false);
});
