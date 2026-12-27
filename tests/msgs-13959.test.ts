import {expect,test} from "nsh/test";
import {bench} from "./lab.ts";
import {take} from "./position.ts";
import {damage} from "../engine/damage.ts";
import {emit} from "../engine/zones.ts";
import type {Hunt} from "../engine/abilities/msgs-13959.ts";
import {
  qiCaoCao,beginHuntTurn,observeHuntDamage,strategy,markHunt,beginHuntPlay,observeHuntPlay,
  huntUse,reclaim,awakenHunt,flyingShadow,pacify,finishPacify,
} from "../engine/abilities/msgs-13959.ts";

function table(){
  const g=bench(["张飞","赵云","吕布","黄盖"]);
  const h:Hunt={versionKey:qiCaoCao.versionKey,owner:0,mode:{kind:"identity"},marked:[]};
  g.players[1].role="主公";
  g.turn.seat=1;
  g.turn.phase="end";
  beginHuntTurn(g,h);
  return {g,h};
}
test("[msgs-13959-classic-sk-13960] 政略 leader, one or two, stale answers and private draw replay",()=>{
  const x=table(),{g,h}=x;
  const saved=JSON.stringify(x);
  expect(strategy(g,h,g.sequence-1,true)).toBe(undefined);
  expect(strategy(g,{...h,versionKey:"msgs-13955-classic"},g.sequence,true)).toBe(undefined);
  expect(strategy(g,{...h,mode:{kind:"landlord",landlord:0}},g.sequence,true)).toBe(undefined);
  expect(JSON.stringify(x)).toBe(saved);
  const copy:typeof x=JSON.parse(saved);
  for(const {g,h} of [x,copy]){
    const seq=g.sequence;
    const q=strategy(g,h,seq,true);
    if(!q)throw Error("expected choice");
    expect(g.players[0].hand.length).toBe(1);
    expect(g.events.some(e=>e.seq>seq && "card" in e)).toBe(false);
    expect(markHunt(g,h,q,seq,[2])).toBe(false);
    for(const bad of [[],[1,1],[1,2,3],[-1]])expect(markHunt(g,h,q,g.sequence,bad)).toBe(false);
    expect(markHunt(g,h,q,g.sequence,[2,3])).toBe(true);
    expect(markHunt(g,h,q,g.sequence,[1])).toBe(false);
    expect(strategy(g,h,g.sequence,true)).toBe(undefined);
    g.turn.number++;
    h.mode={kind:"team"};
    damage(g,{kind:"damage",source:1,target:2,damage:1,nature:"normal",spread:false});
    observeHuntDamage(g,h);
    const single=strategy(g,h,g.sequence,true);
    if(!single)throw Error("missing team choice");
    expect(markHunt(g,h,single,g.sequence,[0,1])).toBe(false);
    expect(markHunt(g,h,single,g.sequence,[2])).toBe(false);
    expect(markHunt(g,h,single,g.sequence,[0])).toBe(true);
  }
  expect(JSON.stringify(x)).toBe(JSON.stringify(copy));
});
test("[msgs-13959-classic-sk-13960] 政略 decline, first use only and once-per-turn reclaim",()=>{
  const {g,h}=table();
  const before=JSON.stringify(g);
  strategy(g,h,g.sequence,false);
  expect(strategy(g,h,g.sequence,true)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  g.turn.seat=0;g.turn.phase="play";h.marked=[1];
  beginHuntPlay(g,h);
  expect(huntUse(g,h,[1,2]).unlimited).toBe(false);
  expect(huntUse(g,h,[1])).toEqual({ignoreDistance:true,unlimited:true,counted:false});
  const card=take(g,"杀");
  g.resolving.push(card);
  emit(g,{type:"play",actor:0,target:2,card});observeHuntPlay(g,h);
  expect(huntUse(g,h,[1])).toEqual({ignoreDistance:true,unlimited:false,counted:true});
  damage(g,{kind:"damage",source:0,target:1,damage:1,nature:"normal",spread:false,card});
  const hit=g.stack.find(e=>e.kind==="afterDamage");
  if(!hit || hit.kind!=="afterDamage")throw Error("expected hit");
  const seq=g.sequence;
  expect(reclaim(g,h,hit,seq,false)).toBe(false);
  expect(reclaim(g,h,hit,seq-1,true)).toBe(false);
  expect(reclaim(g,h,{...hit,actor:2},seq,true)).toBe(false);
  expect(reclaim(g,h,hit,seq,true)).toBe(true);
  expect(g.players[0].hand).toEqual([card]);
  expect(g.resolving.includes(card)).toBe(false);
  const second=take(g,"杀");g.resolving.push(second);
  expect(reclaim(g,h,{...hit,card:second},g.sequence,true)).toBe(false);
  g.turn.number++;
  expect(reclaim(g,h,{...hit,card:second},g.sequence,true)).toBe(true);
});
test("[msgs-13959-classic-sk-13961] 会猎 strict threshold and [msgs-13959-classic-sk-14095] 飞影 incoming only",()=>{
  const {g,h}=table();
  h.marked=[0,1,2];
  expect(awakenHunt(g,h)).toBe(false);
  g.turn.seat=0;g.turn.phase="prepare";
  h.marked.pop();
  expect(awakenHunt(g,h)).toBe(false);
  expect(flyingShadow(g,h,1,0,1)).toBe(1);
  h.marked.push(2);
  const cap=g.players[0].maxHp;
  expect(awakenHunt(g,h)).toBe(true);
  expect(awakenHunt(g,h)).toBe(false);
  expect(g.players[0].maxHp).toBe(cap-1);
  expect(flyingShadow(g,h,1,0,1)).toBe(2);
  expect(flyingShadow(g,h,0,1,1)).toBe(1);
  expect(flyingShadow(g,h,0,0,0)).toBe(0);
});
test("[msgs-13959-classic-sk-13962] 平戎 cancellation, mark cost, round cap and exact extra-turn origin",()=>{
  for(const hit of [true,false]){
    const {g,h}=table();
    h.marked=[1,2];
    expect(pacify(g,h,g.sequence,1)).toBe(false);
    h.awake=true;
    expect(pacify(g,h,g.sequence,null)).toBe(false);
    expect(pacify(g,h,g.sequence,1)).toBe(false);
    g.turn.number++;
    expect(pacify(g,h,g.sequence-1,1)).toBe(false);
    expect(pacify(g,h,g.sequence,3)).toBe(false);
    expect(pacify(g,h,g.sequence,1)).toBe(true);
    expect(h.marked).toEqual([2]);
    expect(g.extraTurns).toEqual([0]);
    const hp=g.players[0].hp;
    g.extraTurns.push(0);
    g.turn.extra=true;
    for(let i=0;i<2;i++){
      g.turn.seat=g.extraTurns.pop()!;
      g.turn.number++;
      beginHuntTurn(g,h);
      if(i && hit){
        damage(g,{kind:"damage",source:0,target:2,damage:1,nature:"normal",spread:false});
        observeHuntDamage(g,h);
      }
      expect(pacify(g,h,g.sequence,2)).toBe(false);
      expect(finishPacify(g,h)).toBe(i===1 && !hit);
      expect(finishPacify(g,h)).toBe(false);
    }
    expect(g.players[0].hp).toBe(hp-Number(!hit));
    g.turn.round++;g.turn.number++;
    expect(pacify(g,h,g.sequence,2)).toBe(true);
  }
});
