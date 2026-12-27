import { expect,test } from "nsh/test";
import { bindWang,chooseGushe,cues,gusheChoice,openGushe,wanglang,type WangState } from "../engine/abilities/msgs-1637.ts";
import { checkState } from "../engine/invariants.ts";
import { bench } from "./lab.ts";

function start(ranks:number[]){
  const g=bench(["孙权","黄盖","刘备","张飞","吕蒙"]);
  const s=bindWang(wanglang.versionKey,0);
  const cards=ranks.map((rank,i)=>{
    const j=g.drawPile.findIndex(id=>g.scenario.cards[id].rank===rank);
    if(j<0)throw Error("No rank");
    const id=g.drawPile.splice(j,1)[0];
    g.players[i].hand.push(id);
    return id;
  });
  return {g,s,cards,at:g.revision};
}
test("[sk-1635] cancellation, version, timing, self, duplicate, empty or too many targets",()=>{
  expect(()=>bindWang("msgs-16924-classic",0)).toThrow();
  const {g,s,at}=start([4,9,10,11]);
  const seq=g.sequence;
  for(const list of [[],[0],[1,1],[4],[1,2,3,4]])expect(openGushe(g,s,at,list)).toBe(undefined);
  g.turn.phase="discard";
  expect(openGushe(g,s,at,[1])).toBe(undefined);
  expect(g.sequence).toBe(seq);
  expect(s.used).toBe(0);
});

test("[sk-1635] simultaneous sealed ranks, three ordered results, tie penalizes both; private resume",()=>{
  function run(restore:boolean){
    const {g,s,at,cards}=start([7,6,7,10]);
    const copy=(x:WangState):WangState=>restore?JSON.parse(JSON.stringify(x)):x;
    const spare=g.drawPile.pop()!;
    g.players[1].hand.push(spare);
    expect(openGushe(g,s,at,[1,2,3])?.address).toEqual(cues.compare);
    const before=JSON.stringify(g);
    expect(chooseGushe(g,s,at,0,cards[1])).toBe(undefined);
    expect(chooseGushe(g,s,at-1,0,cards[0])).toBe(undefined);
    chooseGushe(g,s,at,0,cards[0]);
    chooseGushe(g,s,at,2,cards[2]);
    chooseGushe(g,s,at,3,cards[3]);
    expect(gusheChoice(g,s,4)).toBe(undefined);
    expect(gusheChoice(g,s,0)).toBe(undefined);
    expect(JSON.stringify(g)).toBe(before);
    const t=copy(s);
    chooseGushe(g,t,at,1,cards[1]);
    expect(g.events.filter(x=>x.type==="reveal").map(x=>"card" in x?x.card:null)).toEqual(cards);
    expect(gusheChoice(g,t,1)).toEqual({kind:"penalty",cards:[spare]});
    expect(t.marks).toBe(0);
    chooseGushe(g,t,at,1,spare);
    expect(t.marks).toBe(1);
    expect(gusheChoice(g,t,0)?.kind).toBe("penalty");
    const state=copy(t);
    expect(chooseGushe(g,state,at,2,null)).toBe(undefined);
    chooseGushe(g,state,at,0,null);
    chooseGushe(g,state,at,2,null);
    expect(state.marks).toBe(2);
    chooseGushe(g,state,at,0,null);
    expect(state.pending).toBe(undefined);
    expect(g.players[0].hand).toHaveLength(3);
    expect(g.discardPile).toEqual([...cards,spare]);
    g.players[1].hand.push(g.drawPile.pop()!);
    expect(openGushe(g,state,at,[1])).toBe(undefined);
    checkState(g);
    return {state,events:g.events,players:g.players};
  }
  expect(run(true)).toEqual(run(false));
});
test("[sk-1636] optional boost evaluated once using marks at reveal, cancellation retains printed rank",()=>{
  for(const accept of [false,true]){
    const {g,s,at,cards}=start([2,5]);
    s.marks=4;
    openGushe(g,s,at,[1]);
    chooseGushe(g,s,at,0,cards[0]);
    chooseGushe(g,s,at,1,cards[1]);
    expect(gusheChoice(g,s,0)?.kind).toBe("boost");
    expect(gusheChoice(g,s,1)).toBe(undefined);
    expect(chooseGushe(g,s,at,0,accept)?.event?.address).toEqual(accept?cues.boost:undefined);
    expect(s.marks).toBe(accept?4:5);
    expect(gusheChoice(g,s,accept?1:0)?.kind).toBe("penalty");
    expect(s.limit).toBe(1);
  }
});
test("[sk-1636] equality increases this phase's limit, never the next phase",()=>{
  const {g,s,at,cards}=start([4,1,3]);
  s.marks=4;
  openGushe(g,s,at,[1]);
  chooseGushe(g,s,at,0,cards[0]);
  expect(chooseGushe(g,s,at,1,cards[1])?.event?.address).toEqual(cues.extra);
  chooseGushe(g,s,at,1,null);
  expect(s.limit).toBe(2);
  expect(openGushe(g,s,at,[2])?.address).toEqual(cues.compare);
  expect(s.used).toBe(2);
  const next=start([4,1,3]);
  next.s.limit=2;next.s.used=2;next.s.marks=4;
  openGushe(next.g,next.s,next.at,[1],5);
  expect(next.s.limit).toBe(1);
  expect(next.s.marks).toBe(4);
});
test("[sk-1635] seventh mark ends the contest immediately without a rescue or a damage event",()=>{
  const {g,s,at,cards}=start([8,9]);
  s.marks=6;
  openGushe(g,s,at,[1]);
  chooseGushe(g,s,at,0,cards[0]);
  chooseGushe(g,s,at,1,cards[1]);
  expect(g.players[0].life).toBe("dead");
  expect(g.events.some(e=>e.type==="death"&&e.actor===0)).toBe(true);
  expect(g.events.some(e=>e.type==="damage"||e.type==="loseHp")).toBe(false);
  expect(g.stack.some(e=>e.kind==="rescue")).toBe(false);
  expect(s.marks).toBe(7);
  expect(s.pending).toBe(undefined);
});
