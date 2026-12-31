import {expect,test} from "nsh/test";
import {submit} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {offerMatches} from "../engine/atomic/offer-check.ts";
import {paymentMenu} from "../engine/atomic/offer-payment.ts";
import {offerAt,offerSettlement} from "../engine/skill-dsl/offer-book.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {decideYue,fourthAt} from "./yuejin-policy.ts";
import {yueKey} from "./offer-trials.ts";

const plan=offerAt("otherEnd",yueKey)!;
const prohibited=readPack(definePack([
  {id:83012,title:"禁止弃牌",point:"@canDiscard",bindTo:"actor",replace:{fix:{n:0}}},
])).rules;

for(const rev of [26,27])test("end-phase program binds each physical choice and pass @"+rev,()=>{
  const m=fourthAt(yueKey,false,1,rev),g=m.state,q=g.prompt;
  if(q?.kind!=="pick")throw Error("Expected offer");
  const before=project(g),w=before.pilot.offer!,a=decideYue(g),cmd=command(a),after=project(submit(m,a).state);
  expect(paymentMenu(before,plan,w)).toEqual(w.menu);
  expect(paymentMenu({...before,book:prohibited},plan,w)).toBe(undefined);
  expect(offerMatches(before,after,cmd)).toBe(true);
  for(const change of [{tag:""},{offer:undefined},{offer:{...w,paid:[0,0]}},{silenced:[w.owner]}]){
    expect(offerMatches({...before,pilot:{...before.pilot,...change}},after,cmd)).toBe(false);
  }
  for(const o of q.options){
    const e=o.steps[0];
    if(e.kind!=="offer"||e.stage!=="pay"&&e.stage!=="reply")throw Error("Expected charge");
    const changed=e.stage==="pay"?{...e,cards:[-1]}:{...e,card:-1};
    for(const wrong of [changed,{...e,turn:g.turn.number+1},{...e,actor:e.target},{...e,target:e.actor},
        {...e,id:e.id+1},{...e,cards:[-1]}]){
      o.steps[0]=wrong;
      expect(()=>project(g)).toThrow();
    }
    o.steps=[];
    expect(()=>project(g)).toThrow();
    o.steps=[e];
  }
  expect(project(g)).toEqual(before);
});

test("settlement comes from the first satisfied clause",()=>{
  const cases=[["noReply",["announce","default"],["damage",3]],
    ["always",["announce","paid"],["draw","target",2]]] as const;
  expect(offerSettlement({...plan,cases},true)).toEqual(["damage",3]);
  expect(offerSettlement({...plan,cases},false)).toEqual(["draw","target",2]);
  expect(offerSettlement({...plan,cases:[cases[1],cases[0]]},true)).toBe(undefined);
});
