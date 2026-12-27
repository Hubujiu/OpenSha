import { expect,test } from "nsh/test";
import { bench,fixture } from "./lab.ts";
import { take } from "./position.ts";
import { emit } from "../engine/zones.ts";
import { perspective } from "../engine/view.ts";
import { checkState } from "../engine/invariants.ts";
import { closeDangxian,cues,dangxian,discardedSlashes,fuli,startLiao } from "../engine/abilities/msgs-2759.ts";
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function setup(){
  const g=bench(["关羽","曹操","孙权","吕布"]);
  const s=startLiao(0);
  g.prompt=null;
  g.turn.phase="prepare";
  g.stack.push({kind:"phase",phase:"prepare"});
  emit(g,{type:"turn",actor:0});
  return {g,s,p:g.players[0],seq:g.sequence};
}
test("2759 · choose a physical elemental slash, preserve other discards, restore nested phase",()=>{
  const {g,s,p,seq}=setup();
  const [plain,fire,thunder,aoe]=["杀","火杀","雷杀","万箭齐发"].map(n=>take(g,n));
  g.discardPile.push(plain,fire,thunder,aoe);
  expect(discardedSlashes(g)).toEqual([plain,fire,thunder]);
  const before=JSON.stringify({g,s});
  expect(dangxian(g,s,seq,aoe)).toBeUndefined();
  expect(dangxian(g,s,seq-1,plain)).toBeUndefined();
  expect(JSON.stringify({g,s})).toBe(before);
  const saved=clone({g,s});
  expect(dangxian(g,s,seq,fire)).toEqual(cues.gain);
  dangxian(saved.g,saved.s,seq,fire);
  expect(JSON.stringify(saved)).toBe(JSON.stringify({g,s}));
  expect(dangxian(g,s,seq,plain)).toBeUndefined();
  expect(g.discardPile).toEqual([plain,thunder,aoe]);
  expect(p.hand).toEqual([fire]);
  expect(perspective(g,1).hand).toEqual([]);
  expect(g.stack.slice(-2)).toEqual([{kind:"phase",phase:"prepare"},{kind:"phase",phase:"play"}]);
  const phase=g.stack.pop()!;
  const next=fixture(g,phase);
  expect(next.prompt?.kind).toBe("play");
  expect(closeDangxian(next,s)).toBe(false);
  next.prompt=null;next.turn.attacks=1;next.turn.flags.push("keep");
  expect(closeDangxian(next,s)).toBe(true);
  expect(next.turn.attacks).toBe(0);
  expect(next.turn.flags.includes("keep")).toBe(true);
  expect(closeDangxian(next,s)).toBe(false);
});

test("2759 · no slash still grants play, face down and foreign prints never do",()=>{
  const {g,s,p,seq}=setup();
  for(const versionKey of ["msgs-2741-classic","msgs-2759-guozhan"])
    expect(dangxian(g,{...s,versionKey},seq)).toBeUndefined();
  p.faceDown=true;
  expect(dangxian(g,s,seq)).toBeUndefined();
  p.faceDown=false;
  expect(dangxian(g,s,seq)).toEqual(cues.start);
  expect(p.hand).toEqual([]);
  expect(g.stack.at(-1)).toEqual({kind:"phase",phase:"play"});
});

function dying(){
  const x=setup(),{g,p}=x;
  p.hp=-1;p.life="dying";
  emit(g,{type:"dying",actor:0});
  g.stack.push({kind:"rescue",target:0,source:null,seats:[0,1,2,3]});
  return x;
}
test("2759 · optional dying rescue declines once per window, tie never flips, one lifetime use",()=>{
  const {g,s,p}=dying();
  const before=JSON.stringify(g);
  expect(fuli(g,s,1,g.revision,g.sequence,true)).toBeUndefined();
  expect(fuli(g,s,0,g.revision+1,g.sequence,true)).toBeUndefined();
  expect(fuli(g,s,0,g.revision,g.sequence,false)).toBeUndefined();
  expect(fuli(g,s,0,g.revision,g.sequence,true)).toBeUndefined();
  expect(JSON.stringify(g)).toBe(before);
  emit(g,{type:"dying",actor:0});
  const saved=clone({g,s});
  expect(fuli(g,s,0,g.revision,g.sequence,true)).toEqual(cues.recover);
  fuli(saved.g,saved.s,0,g.revision,saved.g.sequence,true);
  expect(JSON.stringify(saved)).toBe(JSON.stringify({g,s}));
  expect(p.hp).toBe(4);
  expect(p.life).toBe("alive");
  expect(p.faceDown).toBe(false);
  expect(g.stack.some(e=>e.kind==="rescue")).toBe(false);
  p.hp=0;p.life="dying";
  emit(g,{type:"dying",actor:0});
  g.stack.push({kind:"rescue",target:0,source:null,seats:[0]});
  expect(fuli(g,s,0,g.revision,g.sequence,true)).toBeUndefined();
});

test("2759 · live factions only, hidden seat blocks, unique high flips from either side",()=>{
  for(const down of [true,false]){
    const {g,s,p}=dying();
    p.faceDown=down;
    g.players[3].life="dead";g.players[3].hp=0;
    g.players[1].hp=2;g.players[2].hp=1;
    g.players[1].concealed=true;
    expect(fuli(g,s,0,g.revision,g.sequence,true)).toBeUndefined();
    g.players[1].concealed=false;
    expect(fuli(g,s,0,g.revision,g.sequence,true)).toEqual(cues.flip);
    expect(p.hp).toBe(3);
    expect(p.faceDown).toBe(!down);
    g.turn.phase="play";g.prompt={kind:"play",actor:0};
    checkState(g);
  }
});
