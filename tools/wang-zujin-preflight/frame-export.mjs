import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangRewardHostId,wangFlag} from "../../engine/abilities/wangjing-binding.ts";
import {wangForms} from "../../engine/abilities/wangjing-zujin.ts";
import {newMatch,submit,restore,encode} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangRewardHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
const positive=[],negative=[],coverage=new Set(),games=[];
const choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
function row(b,g,a,owner,kind){
 const p=b.players[owner],events=g.events.filter(e=>e.seq>b.sequence);
 return {kind,ownerKey:p.general?.versionKey??"",owner,actor:a.actor,promptActor:b.prompt.actor,stamp:a.at,rev:b.revision,nextRev:g.revision,
  turn:b.turn.number,nextTurn:g.turn.number,phase:b.turn.phase,action:a.type,name:"",raw:"",family:"",hp:p.hp,cap:p.maxHp,
  livingHp:b.players.filter(x=>x.life!=="dead").map(x=>x.hp),target:0,source:0,card:0,costs:[],beforeHand:p.hand,
  beforeFlags:b.turn.flags,afterFlags:g.turn.flags,transfers:g.transfers,beforeMarks:b.wangGift?.marks??[],afterMarks:g.wangGift?.marks??[],
  chosen:[],finalTarget:0,resolving:b.resolving,originActor:0,originCard:0,originTarget:0,cue:events.filter(e=>e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.branchId===kind).length,
  drawCount:0,targetHp:0,closeTurn:0,closeActor:0,closeBaseHp:0,closeCap:0,closeDeltas:[]};
}
function collect(b,g,a,owner){
 const events=g.events.filter(e=>e.seq>b.sequence),step=b.prompt.kind==="pick"&&a.type==="choose"?b.prompt.options[a.index]?.steps[0]:undefined;
 for(const e of events.filter(x=>x.type==="skill"&&x.origin?.versionKey===wangHero.versionKey)){
  const k=e.origin.branchId,r=row(b,g,a,owner,k);
  if(["slash","dodge","counter"].includes(k)){
    if(a.type!=="play"&&a.type!=="respond")throw Error("unexpected conversion action");
    const c=b.scenario.cards[a.card];Object.assign(r,{name:a.as,raw:c.name,family:c.family,card:a.card,costs:[a.card]});
  }else if(k==="give"){
    const pending=b.wangGift.pending;assert.equal(step?.kind,"wangGift");assert.equal(step.stage,"commit");
    Object.assign(r,{target:pending.target,targetHp:b.players[pending.target].hp,costs:pending.selected});
  }else if(k==="redirect"){
    assert.equal(step?.kind,"wangRedirect");assert.equal(step.accept,true);
    const u=step.use,play=b.events.filter(x=>x.type==="play"&&x.actor===u.actor&&x.card===u.card).at(-1);
    // Only a directly witnessed already paid play qualifies for this independent subset.
    if(!play||play.target!==u.target||!b.resolving.includes(u.card))continue;
    const finalTarget=g.trace.filter(t=>t.point==="使用结算开始时"&&t.card===u.card&&t.actor===u.actor).at(-1)?.target;
    if(finalTarget!==owner)continue;
    Object.assign(r,{name:u.as??b.scenario.cards[u.card].name,target:u.target,source:u.actor,card:u.card,chosen:u.wangTargets,
      finalTarget,originActor:play.actor,originCard:play.card,originTarget:play.target,
      drawCount:events.filter(x=>x.type==="draw"&&x.actor===owner&&x.seq<e.seq).reduce((n,x)=>n+x.amount,0)});
  }else continue;
  positive.push(structuredClone(r));coverage.add(k);
 }
 for(const rec of g.wangRewards??[]){
  const k=rec.reward?"reward":"noReward",r=row(b,g,a,owner,k),old=b.wangGift?.marks.find(x=>x.target===rec.target),before=b.players[rec.target],closeDeltas=g.changes[rec.target].slice(0,rec.hpIndex);
  if(!old||rec.hp<=0||(!rec.reward&&rec.hp>=old.hp)||closeDeltas.some(d=>d.kind>2)||rec.reward&&rec.stock<2)continue;
  const closeActor=rec.turn===b.turn.number?b.turn.seat:events.find(x=>x.type==="turn"&&x.turn===rec.turn)?.actor;
  if(closeActor===undefined)continue;
  Object.assign(r,{target:rec.target,targetHp:rec.hp,closeTurn:rec.turn,closeActor,closeBaseHp:before.hp,closeCap:before.maxHp,closeDeltas,
   transfers:g.transfers.slice(rec.start,rec.stop),drawCount:events.filter(x=>x.type==="draw"&&x.actor===owner&&x.seq>rec.seqStart&&x.seq<=rec.seqEnd).reduce((n,x)=>n+x.amount,0)});
  positive.push(structuredClone(r));coverage.add(k);
 }
}
const need=["slash","dodge","counter","give","redirect","reward","noReward"];
for(let seed=0;seed<16&&(games.length<2||!need.every(k=>coverage.has(k)));seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const b=m.state,v=perspective(b,b.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);
  if(i>=0)owner=b.prompt.actor;
  m=submit(m,i>=0?choose(m,i):chooseBotAction(v));
 }
 for(let n=0;n<600&&!m.state.result;n++){
  const b=m.state,q=b.prompt,v=perspective(b,q.actor),step=q.kind==="pick"?q.options[0]?.steps[0]:undefined,marks=b.wangGift?.marks??[];
  let a;
  if(step?.kind==="wangGift"){
   if(step.stage==="target"){const opts=q.options.filter(o=>o.target!==undefined),w=opts.find(o=>o.target===(owner+4)%5)??opts.at(-1);a=choose(m,q.options.indexOf(w));}
   else{const i=q.options.findIndex(o=>o.label==="确认交给");a=choose(m,i>=0?i:0);}
  }else if(step?.kind==="wangRedirect")a=choose(m,seed%2===0?0:1);
  else if(q.actor===owner)a=legalActions(b).find(a=>(a.type==="play"||a.type==="respond")&&a.as&&!a.materials&&wangForms(b,b.players[owner],a.card).includes(a.as));
  else if(q.kind==="play"){
   const options=legalActions(b).filter(x=>x.type==="play"&&x.target!==null&&!x.extra?.length&&marks.some(z=>z.target===x.target)&&["杀","决斗"].includes(x.as??b.scenario.cards[x.card].name));
   a=options.find(x=>(x.as??b.scenario.cards[x.card].name)==="决斗")??options[0];
  }else if(seed%2===1&&["evade","duel"].includes(q.kind)&&marks.some(x=>x.target===q.actor)&&b.players[q.actor].hp>1)a=legalActions(b).find(x=>x.type==="pass");
  m=submit(m,a??chooseBotAction(v));checkState(m.state);collect(b,m.state,m.moves.at(-1),owner);
 }
 assert.ok(m.state.result,"complete game seed "+seed);
 assert.deepEqual(restore(scenario,encode(m)).state,m.state);
 games.push({seed,moves:m.state.revision,result:m.state.result});
}
assert.ok(need.every(k=>coverage.has(k)),JSON.stringify([...coverage]));
// Mutate actual positive row only, independent checker must reject each.
for(const k of need){
 const r=positive.find(x=>x.kind===k),stale=structuredClone(r);stale.stamp++;negative.push(stale);
 const bad=structuredClone(r);
 if(["slash","dodge","counter"].includes(k)){bad.beforeHand=bad.beforeHand.filter(x=>x!==bad.card);negative.push(bad);const quota=structuredClone(r);quota.beforeFlags.push(wangFlag(quota.name));negative.push(quota);}
 else if(k==="give"){bad.costs.push(bad.costs[0]);negative.push(bad);}
 else if(k==="redirect"){bad.finalTarget=bad.target;negative.push(bad);const source=structuredClone(r);source.originActor=source.owner;negative.push(source);}
 else {bad.afterMarks=bad.beforeMarks;negative.push(bad);const count=structuredClone(r);count.drawCount=k==="reward"?1:2;negative.push(count);}
}
writeFileSync(process.argv[2],JSON.stringify({positive,negative}));
console.log(JSON.stringify({games,moves:games.reduce((s,g)=>s+g.moves,0),coverage:[...coverage],positive:positive.length,negative:negative.length}));
