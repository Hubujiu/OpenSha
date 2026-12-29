import {expect,test} from "nsh/test";
import {legalActions,submit} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {discardGiftStep,discardOffers,requestMatches} from "../engine/atomic/gift-phase.ts";
import {entryBound,paymentBound} from "../engine/skill-dsl/gift-book.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {at07} from "./h207.ts";
import {deng} from "./gift-fixtures.ts";

function end(){
  const m=at07(deng,5),p=submit(m,legalActions(m.state).at(-1)!);
  const a=legalActions(p.state).find(x=>x.type==="end")!;
  const ask=submit(p,a),pay=submit(ask,legalActions(ask.state)[0]);
  return {p,a,ask,pay};
}

test("discard entry and exact payment share permissions and the complete live menu",()=>{
  const {p,a,ask,pay}=end(),s=project(p.state),t=project(ask.state),u=project(pay.state);
  const blocked=readPack(definePack([
    {id:83014,title:"禁止给牌",point:"@canGift",bindTo:"actor",replace:{fix:{n:0}}},
  ])).rules;
  expect(discardOffers(s)).toEqual(t.pilot.giftChoice!.menu.slice(0,-1).map(([seat])=>({seat,amount:1})));
  expect(discardOffers({...s,book:blocked})).toEqual([]);
  expect(discardOffers({...s,pilot:{...s.pilot,silenced:[s.owner]}})).toEqual([]);
  expect(discardGiftStep(s,t,command(a),()=>4)).toBe("settled");
  expect(discardGiftStep({...s,book:blocked},{...t,book:blocked},command(a),()=>4)).toBe("invalid");
  const pick=command(legalActions(ask.state)[0]);
  expect(requestMatches(t,u,pick)).toBe(true);
  expect(requestMatches({...t,book:blocked},{...u,book:blocked},pick)).toBe(false);
  for(const candidate of [ask,pay]){
    const g=candidate.state,before=project(g),q=g.prompt;
    if(q?.kind!=="pick")throw Error("Expected request or payment");
    const o=q.options[1],e=o.steps[0];
    if(e.kind!=="donate")throw Error("Expected transfer");
    const changes=e.stage==="exact"?[{...e,seq:e.seq+1},{...e,depth:e.depth+1},
      {...e,count:e.count+1},{...e,cards:[-1]}]:e.stage==="reveal"?[{...e,target:g.turn.seat}]:[];
    expect(changes.length>0).toBe(true);
    for(const wrong of [...changes,{...e,id:e.id+1},{...e,owner:e.owner+1}]){
      o.steps[0]=wrong;
      expect(()=>project(g)).toThrow();
    }
    o.steps[0]=e;
    expect(project(g)).toEqual(before);
  }
});

test("a paid prefix leaves room for one authenticated loss decision and every incoming discard",()=>{
  for(let due=1;due<=162;due++){
    let remaining=entryBound(due);
    for(let paid=0;paid<due;paid++){
      const n=paymentBound(due,paid);
      if(n>=remaining||n<=due+1)throw Error("Nondecreasing payment countdown");
      remaining=n;
    }
    expect(remaining).toBe(due+2);
  }
});
