import {expect,test} from "nsh/test";
import {actOn,definePack,readPack,readTable} from "../engine/ruleset/pack.ts";
import {agenda,snapshot} from "../engine/ruleset/core.ts";
import {has,legalActions} from "../engine/rules.ts";
import {encode,newMatch,restore,submit} from "../engine/match.ts";
import {bench} from "./lab.ts";
import {choose,end} from "./position.ts";

const body=actOn("announce");
const gate={id:941,title:"议事",point:"主动发动" as const,bindTo:{skill:{name:"咆哮"}},body,
  requireAll:[{hasSkill:{who:"current" as const,name:"相助"}}]};

function table(skills:unknown) {
  return readTable(JSON.stringify({version:1,id:"test",initialHand:1,drawCount:0,
    seats:[{name:"甲",team:0,hp:4,skills},{name:"乙",team:1,hp:4}],
    cards:[{name:"试锋",aim:"other",copies:[1,2,3].map(rank=>({rank,suit:"♠"}))}],
    pack:JSON.parse(definePack([gate,{id:942,title:"试锋",point:"卡牌效果",
      bindTo:{card:{name:"试锋"}},body}]))}));
}

test("portable skill names authenticate invocation and saves without granting native powers",()=>{
  const cfg=table(["咆哮","相助"]),m=newMatch(cfg,1);
  expect(has(m.state.players[0],"咆哮")).toBe(false);
  const a=legalActions(m.state).find(a=>a.type==="activate")!;
  expect(a).toMatchObject({name:"rule#941"});
  const after=submit(m,a);
  expect(legalActions(after.state).some(a=>a.type==="activate")).toBe(false);
  expect(restore(cfg,encode(after)).state.revision).toBe(1);
  for(const names of [[],["相助"],["咆哮"]]){
    const other=table(names);
    expect(legalActions(newMatch(other,1).state).some(a=>a.type==="activate")).toBe(false);
    expect(()=>restore(other,encode(after))).toThrow();
  }
});

test("membership is recalculated after awakening and hidden or silenced listeners stay absent",()=>{
  const g=bench(["张飞","姜维"]),w=choose(end(g));
  const book=readPack(definePack([
    {id:911,title:"审势",bindTo:{skill:{name:"观星"}},point:"prepare",body},
    {id:912,title:"跟随",bindTo:{general:{name:"姜维"}},point:"prepare",body},
  ])).rules;
  const e={point:"prepare" as const,actor:1,target:null,name:"",family:"",amount:0,card:null};
  const before=snapshot(g),after=snapshot(w);
  expect(agenda(book,before,e)).toEqual([{owner:1,id:912}]);
  expect(agenda(book,after,e)).toEqual([{owner:1,id:911},{owner:1,id:912}]);
  const p=w.players[1];
  p.concealed=true;
  expect(snapshot(w).people[1]).toMatchObject({general:"",skills:[]});
  expect(agenda(book,snapshot(w),e)).toEqual([]);
  p.concealed=false;p.silenced=true;
  expect(agenda(book,snapshot(w),e)).toEqual([]);
  expect(has(p,"观星")).toBe(false);
  expect(has(p,"挑衅")).toBe(false);
  expect(agenda(book,after,e)).toHaveLength(2);
});

test("decoder rejects forged skill names, cross-layer bindings, subjects and duplicates",()=>{
  for(const skills of [42,[""],[null],["相助","相助"],["a".repeat(81)],Array.from({length:129},(_,i)=>"s"+i)])
    expect(()=>table(skills)).toThrow();
  expect(()=>definePack([{...gate,layer:"equipment"}])).toThrow();
  expect(()=>definePack([{...gate,requireAll:[{hasSkill:{who:"owner",name:""}}]}])).toThrow();
  expect(()=>definePack([{...gate,bindTo:{skill:{name:""}}}])).toThrow();
});
