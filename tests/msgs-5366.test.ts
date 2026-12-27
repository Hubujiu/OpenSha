import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { closeTurn,cues,gold,grant,guanzong,heldBy,modifiers,phaseStart,prevents,
  skipNext,song,startSong,treasury,turnStart } from "../engine/abilities/msgs-5366.ts";
import { bench,fixture } from "./lab.ts";
import { choose,hero,setup as identity } from "./position.ts";

const key=song.yijin;
function setup(){
  const g=bench(["张飞","关羽","司马懿"],[[],["闪"]]),s=startSong(0);
  const opening:Game={...g,turn:{...g.turn,number:0}};
  expect(treasury(opening,s,key)).toEqual(cues.treasury);
  expect(treasury(opening,s,key)).toBe(undefined);
  return {g,s};
}
function recipient(g:Game):Game{return {...g,turn:{...g.turn,seat:1,number:g.turn.number+1}}}

test("5366/5369: six distinct, no duplicate recipient, consume once, expire after recipient, direct death next own turn",()=>{
  const {g,s}=setup();
  expect(new Set(s.reserve).size).toBe(6);
  expect(grant(g,s,key,g.revision,0,"膴仕")).toBe(undefined);
  expect(grant(g,s,song.guanzong,g.revision,1,"膴仕")).toBe(undefined);
  for(const item of gold){
    expect(grant(g,s,key,g.revision,1,item)).toEqual(cues.grant);
    expect(grant(g,s,key,g.revision,2,"拥蔽")).toBe(undefined);
    expect(grant(g,s,key,g.revision,1,"拥蔽",99)).toBe(undefined);
    expect(heldBy(s,1)?.gold).toBe(item);
    const t=recipient(g);
    expect(turnStart(t,s,key)).toBe(undefined);
    closeTurn(t,s);
    expect(heldBy(s,1)).toBe(undefined);
    g.turn.number+=2;
  }
  const before=JSON.stringify(s);
  expect(turnStart(g,s,key)).toBe(undefined);
  g.turn.phase="prepare";
  expect(turnStart({...g,turn:{...g.turn,number:s.gave!}},s,key)).toBe(undefined);
  expect(turnStart(recipient(g),s,key)).toBe(undefined);
  expect(turnStart(g,s,song.guanzong)).toBe(undefined);
  expect(JSON.stringify(s)).toBe(before);
  expect(turnStart(g,s,key)).toEqual({kind:"death",target:0,source:null,address:cues.ruin});
  expect(turnStart(g,s,key)).toBe(undefined);
});

test("5366/5369: draw, slash limit, recovery and non-thunder prevention",()=>{
  const {g,s}=setup(),t=recipient(g);
  grant(g,s,key,g.revision,1,"膴仕");
  expect(modifiers(t,s,1).extraSlash).toBe(1);
  t.turn.phase="draw";
  expect(modifiers(t,s,1).extraDraw).toBe(4);
  closeTurn(t,s);
  grant(g,s,key,g.revision,1,"厚任",2);
  g.players[1].hp=1;
  const heal=closeTurn(t,s)!;
  expect(fixture(g,heal).players[1].hp).toBe(4);
  grant(g,s,key,g.revision,1,"通神",3);
  expect(prevents(s,1,"fire")).toBe(true);
  expect(prevents(s,1,"normal")).toBe(true);
  expect(prevents(s,1,"thunder")).toBe(false);
  expect(prevents(s,2,"fire")).toBe(false);
});

test("5366/5369: one-shot skips, preparation required, actual loss and hand cap after restore",()=>{
  const {g,s}=setup(),t=recipient(g);
  grant(g,s,key,g.revision,1,"金迷");
  expect(skipNext(t,s,"play")).toBe(true);
  expect(skipNext(t,s,"play")).toBe(false);
  expect(skipNext(t,s,"discard")).toBe(true);
  closeTurn(t,s);
  grant(g,s,key,g.revision,1,"拥蔽",2);
  expect(skipNext(t,s,"draw")).toBe(false);
  t.turn.phase="prepare";
  phaseStart(t,s);
  expect(skipNext(t,s,"draw")).toBe(true);
  expect(skipNext(t,s,"draw")).toBe(false);
  closeTurn(t,s);
  grant(g,s,key,g.revision,1,"贾凶",3);
  const copy=JSON.parse(JSON.stringify(s));
  expect(modifiers(t,s,1).handDelta).toBe(0);
  t.turn.phase="play";
  const loss=phaseStart(t,s)!;
  expect(phaseStart(t,copy)).toEqual(loss);
  expect(phaseStart(t,s)).toBe(undefined);
  expect(fixture(g,loss).players[1].hp).toBe(3);
  expect(modifiers(t,s,1).handDelta).toBe(-3);
});

test("5366/5370: cancel, reject self and identical seats, virtual injury triggers feedback without HP loss",()=>{
  const g=identity([[],["闪"]]),s=startSong(0);
  hero(g,2,"司马懿");
  const use=(pair:[number,number]|null)=>guanzong(g,s,song.guanzong,g.revision,pair);
  expect(use(null)).toBe(undefined);
  expect(use([1,1])).toBe(undefined);
  expect(use([0,2])).toBe(undefined);
  const result=use([1,2])!;
  expect(result.address).toEqual(cues.provoke);
  expect(use([2,1])).toBe(undefined);
  const q=fixture(g,result.step);
  expect(q.prompt).toMatchObject({kind:"pick",actor:2,title:"反馈"});
  expect(q.players[2].hp).toBe(g.players[2].hp);
  expect(q.events.some(e=>e.type==="damage")).toBe(false);
  const t=choose(q);
  expect(t.players[2].hand).toEqual(g.players[1].hand);
});
