import {expect,test} from "nsh/test";
import {submit} from "../engine/index.ts";
import {certify,command,project} from "../engine/kernel.ts";
import {returnMatches} from "../engine/atomic/gift-return.ts";
import {guoAt,guoDecision} from "./guo-pilot.ts";

test("restoration requires the exact ordered discards of this turn, without duplicates",()=>{
  const match=guoAt(1,24),a=guoDecision(match.state);
  const s=project(match.state),t=project(submit(match,a).state);
  const ids=[121,155,28,85,149,123];
  expect(t.pilot.returns).toEqual(ids);
  expect(t.pilot.recovery).toEqual({possible:ids,required:ids,menu:[],played:[]});
  for(const returns of [ids.slice(1),ids.slice().reverse(),[...ids,ids[0]]]){
    const altered={...t,count:returns.length+1,pilot:{...t.pilot,returns}};
    expect(returnMatches(s,altered,command(a))).toBe(false);
    expect(()=>certify(s,altered,command(a))).toThrow();
  }
  const opened=guoAt(1,25),q=opened.state.prompt;
  if(q?.kind!=="pick")throw Error("Missing recovery menu");
  [q.options[1],q.options[2]]=[q.options[2],q.options[1]];
  expect(()=>project(opened.state)).toThrow();
});

test("every physical continuation binds the printed card, private beneficiary and revision",()=>{
  const m=guoAt(1,60),q=m.state.prompt;
  if(q?.kind!=="pick")throw Error("Missing use menu");
  const o=q.options[1],e=o.steps[0];
  if(e.kind!=="donate"||e.stage!=="use"||e.action?.type!=="play")throw Error("Missing physical play");
  const original=o.steps;
  for(const action of [{...e.action,actor:e.actor+1},{...e.action,at:0},{...e.action,card:e.card+1},
    {...e.action,as:"杀"},{...e.action,materials:[e.card]}]){
    o.steps=[{...e,action}];
    expect(()=>project(m.state)).toThrow();
    o.steps=original;
  }
});

test("a reply-only face is a pass-only return and cannot spend a different card",()=>{
  const m=guoAt(1,44),s=project(m.state),a=guoDecision(m.state);
  expect(s.pilot.tag).toBe("followPhysical");
  expect(s.pilot.returns).toEqual([45]);
  expect(s.pilot.recovery!.menu).toEqual([]);
  expect(s.count).toBe(1);
  const next=project(submit(m,a).state);
  expect(next.pilot.recovery).toBe(undefined);
  expect(returnMatches(s,{...next,pilot:{...next.pilot,recovery:{...s.pilot.recovery!,played:[45]}}},command(a))).toBe(false);
});
