import {yieldBetweenActions} from "./yield.ts";
import { test,expect } from "nsh/test";
import { newMatch,submit,restore,restoreAsync,encode,SAVE_VERSION } from "../engine/match.ts";
import { legalActions,distances } from "../engine/rules.ts";
import { saveIdentity } from "../engine/ruleset/pack.ts";
import { identity } from "../standard/identity.ts";
import { contest } from "../standard/contest.ts";
import { automatic } from "../ui/session.ts";
import { equip,hero,setup } from "./position.ts";

test("only compact canonical commands survive a save and restore",()=>{
  const cfg=identity(6);
  const open=newMatch(cfg,93);
  const action=legalActions(open.state)[0];
  const m=submit(open,action);
  const text=encode(m);
  action.actor=100;
  expect(encode(m)).toBe(text);
  expect(restore(cfg,text)).toEqual(m);
  const data=JSON.parse(text);
  expect(data.version).toBe(4);
  expect(data.moves).toEqual([[m.moves[0].at,m.moves[0].actor,0,0]]);
  expect(()=>restore(cfg,JSON.stringify({...data,moves:m.moves}))).toThrow();
  for(const row of [[0,0,4], [0,0,1], [0,0,99],null,[...JSON.parse(text).moves[0],42]]){
    expect(()=>restore(cfg,JSON.stringify({...JSON.parse(text),moves:[row]}))).toThrow();
  }
});

test("invalid envelopes and earlier versions fail before layout lookup, sync and async",async()=>{
  const cfg=identity(5), data=JSON.parse(encode(newMatch(cfg,0)));
  let lookups=0;
  const lookup=(id:string)=>{lookups++;return id===cfg.id?cfg:undefined};
  for(const overrides of [
    ...[undefined,1,2,3,SAVE_VERSION+1,String(SAVE_VERSION)].map(version=>({version})),
    ...[undefined,null,"0",-1,0.1,0x100000000].map(seed=>({seed})),
    {scenario:null},{rules:null},{moves:{}},{moves:Array(50001).fill([])},
    {state:{}},{rulePack:""},{extra:false},
  ]){
    const text=JSON.stringify({...data,...overrides});
    expect(()=>restore(lookup,text)).toThrow("Unsupported save");
    let message="";
    try{await restoreAsync(lookup,text)}catch(e){message=String(e)}
    expect(message.includes("Unsupported save")).toBe(true);
  }
  expect(lookups).toBe(0);
  expect(()=>restore(()=>identity(6),JSON.stringify(data))).toThrow();
  for(const seed of [0,0xffffffff]){
    const m=newMatch(cfg,seed);
    expect(await restoreAsync(lookup,encode(m))).toEqual(m);
  }
  expect(lookups).toBe(2);
});

test("same-id edited cards and shallowly frozen options cannot reuse a cached save key",()=>{
  const s=identity(5);
  const seats=s.seats.map(p=>({...p}));
  const cfg=Object.freeze({...s,seats});
  const m=newMatch(cfg,7);
  const save=encode(m);
  const copy={...cfg,cards:cfg.cards.map(c=>({...c}))};
  expect(saveIdentity(copy,m.state.rules)).toBe(saveIdentity(s,m.state.rules));
  copy.cards[0].rank=copy.cards[0].rank===1?2:1;
  expect(()=>restore(copy,save)).toThrow();
  seats[0].maxHp++;
  expect(()=>restore(cfg,save)).toThrow();
  expect(()=>restore({...s,baseRange:2},save)).toThrow();
});

test("a save shorter than one history page yields before completing its replay",async()=>{
  const s=contest("streak");
  let m=newMatch(s,158);
  for(let i=0;i<20;i++)m=automatic(m);
  let yielded=false;
  const timer=setTimeout(()=>{yielded=true},0);
  const resumed=await restoreAsync(s,encode(m));
  clearTimeout(timer);
  expect(yielded).toBe(true);
  expect(resumed).toEqual(m);
});

test("asynchronous restore yields, matches synchronous state and rejects a later noncanonical command",async()=>{
  const s=contest("streak");
  let m=newMatch(s,158);
  for(let i=0;i<140;i++){
    m=automatic(m);
    if(i%16===15)await yieldBetweenActions();
  }
  await yieldBetweenActions();
  const text=encode(m),synchronous=restore(s,text);
  await yieldBetweenActions();
  let yielded=false;
  const timer=setTimeout(()=>{yielded=true},0);
  const restored=await restoreAsync(s,text);
  clearTimeout(timer);
  expect(yielded).toBe(true);
  expect(restored).toEqual(synchronous);
  expect(encode(restored)).toBe(text);
  const invalid=JSON.parse(text);
  const index=invalid.moves.findIndex((row:unknown[],i:number)=>i>=32 && row.length<8);
  expect(index>=32).toBe(true);
  invalid.moves[index].push(null);
  const malformed=JSON.stringify(invalid);
  expect(()=>restore(s,malformed)).toThrow(/Noncanonical move/);
  let rejected="";
  try{await restoreAsync(s,malformed)}catch(error){rejected=error instanceof Error?error.message:String(error)}
  expect(rejected).toBe("Noncanonical move");
});

test("one distance enumeration distinguishes paid horses, marks and live seats",()=>{
  const g=setup([[]]);
  equip(g,0,"赤兔");
  const measure=distances(g);
  expect(measure(0,2)).toBe(1);
  expect(measure(0,2,g.players[0].equipment.offensive)).toBe(2);
  expect(measure(0,2)).toBe(1);
  hero(g,0,"马超");
  expect(distances(g)(0,2,g.players[0].equipment.offensive)).toBe(1);
  g.players[1].life="dead";
  expect(distances(g)(0,1)).toBe(Infinity);
  expect(distances(g)(1,1)).toBe(Infinity);
});

test("sealed command pages survive forks, page boundaries and a mid-response cold restore",async()=>{
  const s=contest("streak");
  let m=newMatch(s,158);
  for(let i=0;i<140;i++){
    if(i>0&&i%32===0)await yieldBetweenActions();
    const backup=encode(m);
    expect(backup).toBe(encode({state:m.state,moves:m.moves}));
    expect(Object.isFrozen(m.moves)).toBe(true);
    if(i>0)expect(Object.isFrozen(m.moves[i-1])).toBe(true);
    if(i===31 || i===32 || i===64 || i===99) {
      const other=submit(m,legalActions(m.state).at(-1)!);
      expect(encode(other)).toBe(encode({state:other.state,moves:other.moves}));
      const next=restore(s,backup);
      expect(encode(next)).toBe(backup);
      expect(encode(automatic(next))).toBe(encode(automatic(m)));
    }
    const before=m;
    m=automatic(m);
    expect(encode(before)).toBe(backup);
    expect(m.moves.length).toBe(i+1);
  }
  expect(restore(s,encode(m))).toEqual(m);
});
