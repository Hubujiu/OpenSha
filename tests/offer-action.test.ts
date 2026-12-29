import {expect,test} from "nsh/test";
import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import type {Game} from "../engine/model.ts";
import {replyFlip} from "../engine/atomic/offer-contract.ts";
import {offerMatches} from "../engine/atomic/offer-check.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pangAt,pangDecision} from "./pang-pilot.ts";
import {caoAt} from "./cao-pilot.ts";

const prohibited=readPack(definePack([
  {id:83013,title:"禁止弃牌",point:"@canDiscard",bindTo:"actor",replace:{fix:{n:0}}},
])).rules;
function boundMenu(g:Game){
  const s=project(g),q=g.prompt;
  if(q?.kind!=="pick"||!s.pilot.offer)throw Error("Expected offer");
  for(const o of q.options){
    const e=o.steps[0];
    if(!e)continue;
    if(e.kind!=="offer")throw Error("Expected continuation");
    for(const wrong of [{...e,turn:e.turn+1},{...e,actor:e.actor+1},{...e,id:e.id+1},{...e,cards:[-1]}]){
      o.steps[0]=wrong;
      expect(()=>project(g)).toThrow();
    }
    o.steps[0]=e;
  }
  expect(project(g)).toEqual(s);
  return s;
}

test("a compulsory physical response preserves its charged attack through target selection",()=>{
  for(const rev of [6,7,8]){
    const m=pangAt(1,rev),s=boundMenu(m.state),a=pangDecision(m.state),c=command(a);
    const t=project(submit(m,a).state);
    expect(s.pilot.lockedAttack).toBe(rev===6?0:29);
    expect(offerMatches(s,t,c)).toBe(true);
    expect(offerMatches({...s,book:prohibited},t,c)).toBe(false);
    for(const edit of [{tag:""},{lockedAttack:1},{offer:undefined}]){
      expect(offerMatches({...s,pilot:{...s.pilot,...edit}},t,c)).toBe(false);
    }
  }
});

test("a private inspection and seated confirmations bind all options",()=>{
  for(const rev of [6,7,12,13,14])boundMenu(caoAt(2,rev).state);
});

test("a family decline is authorized by the matching paid reply and selected turn-over clause",()=>{
  const version="msgs-3300-classic";
  let m=newMatch(pilotIdentity(5,version),1);
  while(m.state.revision<8){
    const g=m.state,v=perspective(g,g.prompt!.actor);
    const i=v.candidates.findIndex(h=>h.versionKey===version);
    const a=g.draft&&i>=0?v.actions[i]:v.prompt?.kind==="pick"?v.actions[0]:
      v.actions.find(action=>action.type==="activate"&&action.name.startsWith(version+"/"))??chooseBotAction(v);
    m=submit(m,a);
  }
  const g=m.state,s=boundMenu(g),w=s.pilot.offer!,r=g.offerDecision!;
  const cmd=command(perspective(g,s.actor).actions.at(-1)!);
  expect(replyFlip(s,cmd,s.actor)).toBe(true);
  expect(replyFlip(s,cmd,s.owner)).toBe(false);
  for(const change of [{id:w.id+1},{paid:[]},{owner:s.actor},{target:s.owner+1},{menu:[1]}]){
    expect(replyFlip({...s,pilot:{...s.pilot,offer:{...w,...change}}},cmd,s.actor)).toBe(false);
  }
  for(const edit of [{turn:r.turn+1},{actor:s.actor},{target:s.owner},{shown:[-1]},{skill:""}]){
    g.offerDecision={...r,...edit};
    expect(()=>project(g)).toThrow();
  }
  g.offerDecision=r;
  expect(project(g)).toEqual(s);
});
