import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangTrickHostId} from "../../engine/abilities/wangjing-binding.ts";
import {wangRedirectOffer} from "../../engine/abilities/wangjing-redirect.ts";
import {newMatch,submit,restore,encode,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState,distance} from "../../engine/index.ts";
import {hand,gear,delay,stored,trash,table} from "../../engine/movement.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangTrickHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
const types=["过河拆桥","顺手牵羊"],counts=Object.fromEntries(types.map(n=>[n,0]));
let rejected=0,restores=0,controlled=0;
const positive=[],negative=[],missing=[];const hash=s=>createHash("sha256").update(s).digest("hex");
function zones(g,seat){const p=g.players[seat];return [...p.hand.map(id=>({id,zone:hand(seat)})),...Object.values(p.equipment).map(id=>({id,zone:gear(seat)})),...p.delays.map(d=>({id:d.card,zone:delay(seat)})),...p.storage.map(id=>({id,zone:stored(seat)}))];}
function paidOrigin(m,u,play){
 const decoded=restore(scenario,encode(m));let r=newMatch(scenario,decoded.state.seed),origin;
 for(const a of decoded.moves){const b=r.state;r=submit(r,a);if(r.state.events.some(e=>e.seq===play.seq&&e.type==="play"&&e.actor===u.actor&&e.card===u.card&&e.target===u.target)&&b.sequence<play.seq){
   assert.equal(a.type,"play");assert.equal(a.actor,u.actor);assert.equal(a.card,u.card);assert.equal(a.target,u.target);
   const owned=zones(b,u.actor),payment=r.state.transfers.filter(x=>x.id===u.card&&x.dst===table&&owned.some(z=>z.id===x.id&&z.zone===x.src));
   assert.equal(payment.length,1);origin={originRev:r.state.revision,originActor:a.actor,originStamp:a.at,originTarget:a.target,originCard:a.card,originAction:a.type,originOwned:owned,originPaid:payment};
 }}
 assert.ok(origin);assert.deepEqual(r.state,m.state);return origin;
}
const choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
const cues=(a,b)=>b.events.filter(e=>e.seq>a.sequence&&e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.skillId==="sk-13881"&&e.origin.branchId==="redirect");
function cold(m){assert.deepEqual(restore(scenario,encode(m)).state,m.state);restores++;}
function settle(m,u,target,name,anchor,initial){
 const moved=[];let event,operation,operationOwned,operationTransfers;
 function inspect(g,b){
  const e=g.events.find(e=>e.seq>anchor&&e.type==="take"&&e.actor===u.actor&&e.target===target&&e.obtain===(name==="顺手牵羊"));
  if(e&&!event){event=e;operationOwned=zones(b,target);operationTransfers=g.transfers.slice();const dest=name==="顺手牵羊"?hand(u.actor):trash;const x=g.transfers.filter(x=>[hand(target),gear(target),delay(target)].includes(x.src)&&x.dst===dest&&operationOwned.some(z=>z.id===x.id&&z.zone===x.src));assert.equal(x.length,1);operation=x[0];}
  moved.push(...g.transfers);
 }
 inspect(m.state,initial);
 for(let n=0;n<30&&!event&&!m.state.result;n++){
   const g=m.state,q=g.prompt;
   let a=q.kind==="counter"?legalActions(g).find(x=>x.type==="pass"):q.kind==="pick"?choose(m,0):undefined;
   assert.ok(a,"unexpected ordinary trick continuation "+q.kind);
   m=submit(m,a);checkState(m.state);inspect(m.state,g);
 }
 assert.ok(event,"actual operation did not resolve");
 const dest=name==="顺手牵羊"?hand(u.actor):trash;
 assert.ok(moved.some(x=>[hand(target),gear(target),delay(target)].includes(x.src)&&x.dst===dest),"actual target-zone transfer");
 assert.ok(!moved.some(x=>x.id===u.card&&x.src>=3),"no second physical cost");
 assert.ok(m.state.discardPile.includes(u.card)||m.state.resolving.includes(u.card));
 cold(m);return {m,event,operation,operationOwned,operationTransfers,moved};
}
for(let seed=0;seed<80&&types.some(n=>counts[n]<2);seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);
  if(i>=0)owner=g.prompt.actor;
  m=submit(m,i>=0?choose(m,i):chooseBotAction(v));
 }
 for(let n=0;n<450&&!m.state.result;n++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),step=q.kind==="pick"?q.options[0]?.steps[0]:undefined;
  if(step?.kind==="wangRedirect"){
   const u=step.use,original=u.target,name=u.as??g.scenario.cards[u.card].name;
   if(!types.includes(name)||counts[name]>=2){m=submit(m,choose(m,1));continue;}
   assert.deepEqual(u.wangTargets,[original]);assert.equal(q.actor,owner);
   assert.ok(u.actor!==owner&&original!==owner&&g.resolving.includes(u.card));
   const play=g.events.filter(e=>e.type==="play"&&e.actor===u.actor&&e.card===u.card).at(-1);
   assert.ok(play&&play.target===original);
   if(name==="顺手牵羊")assert.ok(distance(g,u.actor,owner)<=1);
   assert.ok(g.players[owner].hand.length||g.players[owner].delays.length||Object.keys(g.players[owner].equipment).length);
   for(let i=0;i<5;i++)if(i!==owner)assert.deepEqual(perspective(g,i).prompt.options,[]);
   cold(m);
   const accept=choose(m,0),decline=choose(m,1);
   for(const bad of [{...accept,actor:(owner+1)%5},{...accept,at:accept.at-1},{...accept,index:2}]){
    const before=encode(m);assert.equal(trySubmit(m,bad).accepted,false);assert.equal(encode(m),before);rejected++;
   }
   const yes=submit(m,accept),no=submit(m,decline);
   assert.equal(cues(g,yes.state).length,1);assert.equal(cues(g,no.state).length,0);
   assert.ok(yes.state.events.some(x=>x.seq>g.sequence&&x.type==="draw"&&x.actor===owner&&x.amount===1&&x.seq<cues(g,yes.state)[0].seq));
   const empty=structuredClone(g);empty.players[owner].hand=[];empty.players[owner].equipment={};empty.players[owner].delays=[];
   assert.equal(wangRedirectOffer(empty,u),false);controlled++;
   assert.equal(wangRedirectOffer(structuredClone(g),{...u,wangTargets:[original,owner]}),false);controlled++;
   const originData=paidOrigin(m,u,play),branches=[[true,yes,accept,owner],[false,no,decline,original]];
   for(const [accepted,branch,choice,target]of branches){
    const result=settle(branch,u,target,name,g.sequence,g);const q=result.event;
    const row={seed,offerRev:g.revision,owner,ownerKey:g.players[owner].general.versionKey,source:u.actor,original,name,card:u.card,...originData,marked:g.wangGift.marks.map(x=>x.target),chosen:u.wangTargets,resolving:g.resolving,normalDistance:distance(g,u.actor,owner),ownerHasArea:zones(g,owner).some(z=>z.zone!==stored(owner)),choiceActor:choice.actor,choiceStamp:choice.at,choiceIndex:choice.index,accepted,cue:cues(g,branch.state).length,drawCount:branch.state.events.filter(e=>e.seq>g.sequence&&e.type==="draw"&&e.actor===owner&&(accepted?e.seq<cues(g,branch.state)[0].seq:true)).reduce((n,e)=>n+e.amount,0),operationActor:q.actor,operationTarget:q.target,operationObtain:q.obtain,operation:result.operation,operationOwned:result.operationOwned,operationTransfers:result.operationTransfers,continuation:result.moved,prefixSha:hash(encode(m)),resultSha:hash(encode(result.m))};
    positive.push(row);
    const paid=structuredClone(row);paid.originPaid[0].src=hand(owner);negative.push(paid);
    const destination=structuredClone(row);destination.operationTarget=target===owner?original:owner;negative.push(destination);
    const badZone=structuredClone(row);badZone.operation.src=hand(u.actor);negative.push(badZone);
    const wrongChoice=structuredClone(row);wrongChoice.choiceIndex=accepted?1:0;negative.push(wrongChoice);
    const absent=structuredClone(row);delete absent.originPaid;missing.push(absent);
    const absentMove=structuredClone(row);delete absentMove.operation;missing.push(absentMove);
    console.log(JSON.stringify({trickWitness:seed,step:g.revision,name,accepted,originRev:row.originRev,originActor:row.originActor,cost:row.originPaid[0],target:row.operationTarget,actualMove:row.operation,prefixSha:row.prefixSha,resultSha:row.resultSha}));
   }
   counts[name]++;console.log(JSON.stringify({seed,step:g.revision,name,owner,original,source:u.actor,acceptedActualOperation:owner,declinedActualOperation:original,physicalCostAlreadyResolving:true,acceptedDraw:1}));
   break;
  }
  let a;
  if(step?.kind==="wangGift"){
   if(step.stage==="target"){const opts=q.options.filter(o=>o.target!==undefined),w=opts.find(o=>o.target===(owner+4)%5)??opts.at(-1);a=choose(m,q.options.indexOf(w));}
   else{const i=q.options.findIndex(o=>o.label==="确认交给");a=choose(m,i>=0?i:0);}
  }else if(q.kind==="play"&&q.actor!==owner){
   const choices=legalActions(g).filter(x=>x.type==="play"&&x.target!==null&&!x.extra?.length&&g.wangGift?.marks.some(z=>z.target===x.target)&&
    types.includes(x.as??g.scenario.cards[x.card].name)&&counts[x.as??g.scenario.cards[x.card].name]<2);
   a=choices.find(x=>(x.as??g.scenario.cards[x.card].name)==="顺手牵羊"&&distance(g,q.actor,owner)<=1)??choices.find(x=>(x.as??g.scenario.cards[x.card].name)==="过河拆桥");
  }
  m=submit(m,a??chooseBotAction(v));
 }
}
console.log(JSON.stringify({counts,rejected,restores,controlled}));
assert.ok(types.every(n=>counts[n]>=2));
assert.equal(positive.length,8);if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({positive,negative,missing}));
console.log(JSON.stringify({typedPositive:positive.length,typedNegative:negative.length,typedMissing:missing.length}));
