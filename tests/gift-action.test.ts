import {yieldBetweenActions} from "./yield.ts";
import {expect,test} from "nsh/test";
import {encode,legalActions,restore,submit} from "../engine/index.ts";
import {certify,command,project} from "../engine/kernel.ts";
import {validIntent} from "../engine/intent.ts";
import {giftActionMatches} from "../engine/atomic/gift-action.ts";
import {giftMatches} from "../engine/atomic/gift-check.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {giftPrograms} from "../engine/skill-dsl/installed.ts";
import {at07} from "./h207.ts";
import {guoAt,guoMode} from "./guo-pilot.ts";
import {giftDecision} from "./gifts.ts";

const denial=readPack(definePack([
  {id:83015,title:"禁止给牌",point:"@canGift",bindTo:"actor",replace:{fix:{n:0}}},
])).rules;

test("gift activation and every reserved price honor the same transfer permission",()=>{
  for(const a of giftPrograms){
    if(a.trigger!=="activate"||a.target==="inspectOther")continue;
    const m=at07(a.versionKey,5),action=giftDecision(m.state,a.versionKey);
    const open=submit(m,action),picked=submit(open,legalActions(open.state)[0]);
    const s=project(m.state),t=project(open.state),c=command(action);
    expect(validIntent(s,c)).toBe(true);
    expect(validIntent({...s,book:denial},c)).toBe(false);
    expect(giftActionMatches(s,t,c)).toBe(true);
    expect(giftActionMatches({...s,book:denial},{...t,book:denial},c)).toBe(false);
    const u=project(picked.state),select=command(legalActions(open.state)[0]);
    expect(giftActionMatches({...t,book:denial},{...u,book:denial},select)).toBe(false);
    if(a.reward[0]==="trackUse"){
      const receiver=legalActions(picked.state)[0],v=project(submit(picked,receiver).state);
      expect(giftMatches(u,v,command(receiver))).toBe(true);
      expect(giftMatches(u,{...v,transfers:[]},command(receiver))).toBe(false);
    }
  }
});

test("all private continuations retain the original recipient and material prefix",()=>{
  for(const rev of [6,7,8,11,12]){
    const g=guoAt(1,rev).state,q=g.prompt;
    if(q?.kind!=="pick")throw Error("Missing private selection");
    const obs=project(g);
    for(const o of q.options){
      const e=o.steps[0];
      if(!e)continue;
      if(e.kind!=="donate")throw Error("Expected gift");
      const original=o.steps;
      o.steps=[{...e,owner:1}];
      expect(()=>project(g)).toThrow();
      o.steps=original;
      if(e.stage==="refill"){
        o.steps=[{...e,yes:!e.yes}];
        expect(()=>project(g)).toThrow();
        o.steps=original;
      }
    }
    expect(project(g)).toEqual(obs);
  }
});

test("a zero draw still binds the refill response for one revision and survives a cold restore",async()=>{
  const m=guoAt(1,65),s=project(m.state),[yes,no]=legalActions(m.state);
  const accepted=submit(m,yes),declined=submit(m,no);
  const t=project(accepted.state),u=project(declined.state);
  expect(t.transfers).toEqual([]);
  expect(u.transfers).toEqual([]);
  const fake={...t,transfers:[{id:s.discard[0],src:1,dst:0,bottom:false}]};
  expect(giftActionMatches(s,fake,command(yes))).toBe(false);
  expect(t.pilot.giftRefill).toBe(true);
  expect(u.pilot.giftRefill).toBe(false);
  expect(()=>certify(s,t,command(no))).toThrow();
  expect(()=>certify(s,u,command(yes))).toThrow();
  for(const match of [accepted,declined]){
    await yieldBetweenActions();
    const loaded=restore(guoMode,encode(match));
    expect(loaded.state).toEqual(match.state);
    const after=submit(loaded,legalActions(loaded.state)[0]);
    expect(project(after.state).pilot.giftRefill).toBe(undefined);
  }
});
