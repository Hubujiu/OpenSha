import assert from "node:assert/strict";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangRedirectHostId} from "../../engine/abilities/wangjing-binding.ts";
import {wangRedirectOffer} from "../../engine/abilities/wangjing-redirect.ts";
import {newMatch,submit,restore,encode,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangRedirectHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
let observed=0,negatives=0,restores=0,controlled=0,seenNames=new Set(),giftActions=0,markedAttacks=0;
const choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
const cues=(a,b)=>b.events.filter(e=>e.seq>a.sequence&&e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.skillId==="sk-13881"&&e.origin.branchId==="redirect");
function cold(m){assert.deepEqual(restore(scenario,encode(m)).state,m.state);restores++;}
function reject(m,a){const saved=encode(m);assert.equal(trySubmit(m,a).accepted,false);assert.equal(encode(m),saved);negatives++;}
function lastTarget(g,u){return g.trace.filter(t=>t.point==="使用结算开始时"&&t.card===u.card&&t.actor===u.actor).at(-1)?.target}
for(let seed=0;seed<60&&(observed<4||!seenNames.has("决斗")||!seenNames.has("杀"));seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);
  if(i>=0)owner=g.prompt.actor;
  m=submit(m,i>=0?choose(m,i):chooseBotAction(v));
 }
 for(let n=0;n<450&&!m.state.result;n++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),step=q.kind==="pick"?q.options[0]?.steps[0]:undefined;
  if(step?.kind==="wangRedirect"){
   assert.equal(q.actor,owner);
   const u=step.use,original=u.target,name=u.as??g.scenario.cards[u.card].name;
   if(observed>=4&&seenNames.has(name)){m=submit(m,choose(m,1));continue;}
   assert.deepEqual(u.wangTargets,[original]);assert.ok(original!==owner&&u.actor!==owner);
   assert.ok(g.wangGift.marks.some(x=>x.target===original));assert.equal(q.options.length,2);
   for(let s=0;s<g.players.length;s++)if(s!==owner)assert.deepEqual(perspective(g,s).prompt.options,[]);
   cold(m);
   const accept=choose(m,0),decline=choose(m,1);
   reject(m,{...accept,actor:(owner+1)%5});reject(m,{...accept,at:accept.at-1});reject(m,{...accept,index:2});
   const yes=submit(m,accept),no=submit(m,decline);
   assert.equal(cues(g,yes.state).length,1);assert.equal(cues(g,no.state).length,0);
   const ev=yes.state.events.filter(x=>x.seq>g.sequence);
   assert.ok(ev.some(x=>x.type==="draw"&&x.actor===owner&&x.amount===1&&x.seq<cues(g,yes.state)[0].seq));
   assert.equal(lastTarget(yes.state,u),owner);assert.equal(lastTarget(no.state,u),original);
   assert.ok(yes.state.turn.flags.includes("wangjing/jiejian/redirect"));
   assert.ok(!no.state.turn.flags.includes("wangjing/jiejian/redirect"));
   checkState(yes.state);checkState(no.state);cold(yes);cold(no);
   // Actual offered use, independent controlled invalid variants; no fabricated replay progress.
   for(const bad of [{...u,wangTargets:[original,owner]},{...u,actor:owner},{...u,wangChecked:true},{...u,judging:true}]){
    const x=structuredClone(g);assert.equal(wangRedirectOffer(x,bad),false);controlled++;
   }
   const x=structuredClone(g);x.turn.flags.push("wangjing/jiejian/redirect");assert.equal(wangRedirectOffer(x,u),false);controlled++;
   const extra=structuredClone(g);extra.turn.extra=true;assert.equal(wangRedirectOffer(extra,u),false);controlled++;
   observed++;seenNames.add(name);
   console.log(JSON.stringify({seed,step:g.revision,owner,original,name,actualTargetAccepted:lastTarget(yes.state,u),actualTargetDeclined:lastTarget(no.state,u),draw:1}));
   break;
  }
  let a;
  if(step?.kind==="wangGift"){
   if(step.stage==="target"){
    // Prefer a marked ally adjacent to Wang Jing; no auto-choice in engine.
    const opts=q.options.filter(o=>o.target!==undefined);const wanted=opts.find(o=>o.target===(owner+4)%5)??opts.at(-1);
    a=choose(m,q.options.indexOf(wanted));
   }else{const idx=q.options.findIndex(o=>o.label==="确认交给");a=choose(m,idx>=0?idx:0);}
  }else if(q.kind==="play"&&q.actor!==owner){
   const candidates=legalActions(g).filter(x=>x.type==="play"&&x.target!==null&&!x.extra?.length&&
    g.wangGift?.marks.some(z=>z.target===x.target)&&["杀","决斗"].includes(x.as??g.scenario.cards[x.card].name));
   a=candidates.find(x=>(x.as??g.scenario.cards[x.card].name)==="决斗")??candidates[0];
  }
  if(step?.kind==="wangGift")giftActions++;if(a?.type==="play"&&g.wangGift?.marks.some(z=>z.target===a.target))markedAttacks++;
  m=submit(m,a??chooseBotAction(v));
 }
}
console.log(JSON.stringify({observed,negatives,restores,controlled,names:[...seenNames],giftActions,markedAttacks}));
assert.ok(observed>=4&&seenNames.has("决斗")&&seenNames.has("杀"));
