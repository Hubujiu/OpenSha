import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangChainHostId} from "../../engine/abilities/wangjing-binding.ts";
import {wangRedirectOffer} from "../../engine/abilities/wangjing-redirect.ts";
import {newMatch,submit,restore,encode,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
import {hand,table,trash} from "../../engine/movement.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangChainHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
const hash=s=>createHash("sha256").update(s).digest("hex"),choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
const chain="铁索连环",wanted=new Set([false,true]),seen=new Set();
let restores=0,rejected=0,multi=0,recast=0;
const positive=[],negative=[],missing=[],controls=[],controlNegative=[];
const cold=m=>{assert.deepEqual(restore(scenario,encode(m)).state,m.state);restores++;};
const redirect=(g)=>g.prompt?.kind==="pick"&&g.prompt.options[0]?.steps[0]?.kind==="wangRedirect";
const cues=(g,b)=>b.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.branchId==="redirect");
const name=(g,a)=>a.as??g.scenario.cards[a.card]?.name;
function origin(m,u,play){
 let r=newMatch(scenario,m.state.seed),found;
 for(const a of restore(scenario,encode(m)).moves){
  const before=r;r=submit(r,a);
  if(before.state.sequence<play.seq&&r.state.events.some(e=>e.type==="play"&&e.seq===play.seq&&e.actor===u.actor&&e.card===u.card&&e.target===u.target)){
   assert.equal(a.type,"play");assert.equal(a.actor,u.actor);assert.equal(a.card,u.card);assert.equal(a.target,u.target);assert.ok(!a.extra?.length&&!a.materials&&!a.as);
   assert.ok(before.state.players[u.actor].hand.includes(u.card));assert.ok(legalActions(before.state).some(x=>x.type==="play"&&x.actor===a.actor&&x.at===a.at&&x.card===a.card&&x.target===a.target&&!x.extra?.length&&!x.as&&!x.materials));
   const payment=r.state.transfers.filter(x=>x.id===u.card&&x.src===hand(u.actor)&&x.dst===table);
   assert.equal(payment.length,1);found={before,a,payment:payment[0],rev:r.state.revision};
  }
 }
 assert.ok(found);assert.deepEqual(r.state,m.state);return found;
}
function settle(m,g,u,target){
 let after=g.sequence;const events=[],moves=[];
 function observe(){events.push(...m.state.events.filter(e=>e.seq>after));after=m.state.sequence;moves.push(...m.state.transfers);}
 observe();
 for(let i=0;i<30&&!events.some(e=>e.type==="link")&&!m.state.result;i++){
  const q=m.state.prompt;if(q.kind!=="counter")break;
  const a=legalActions(m.state).find(x=>x.type==="pass");assert.ok(a);m=submit(m,a);checkState(m.state);observe();
 }
 const links=events.filter(e=>e.type==="link");assert.deepEqual(links.map(e=>[e.actor,e.active]),[[target,!g.players[target].linked]]);
 assert.deepEqual(m.state.players.map(p=>p.linked),g.players.map(p=>p.seat===target?!p.linked:p.linked));
 assert.equal(events.filter(e=>e.type==="damage").length,0);
 assert.ok(!moves.some(x=>x.id===u.card&&x.src>=3),"no second physical payment");
 assert.ok(m.state.discardPile.includes(u.card)||m.state.resolving.includes(u.card));cold(m);
 return {m,links,moves,damageCount:events.filter(e=>e.type==="damage").length,saveSha:hash(encode(m))};
}
for(let seed=0;seed<120&&seen.size<wanted.size;seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);if(i>=0)owner=g.prompt.actor;
  m=submit(m,i>=0?choose(m,i):chooseBotAction(v));
 }
 for(let n=0;n<500&&!m.state.result;n++){
  const g=m.state,q=g.prompt,step=q.kind==="pick"?q.options[0]?.steps[0]:undefined,v=perspective(g,q.actor),marks=g.wangGift?.marks??[];
  if(step?.kind==="wangRedirect"){
   const u=step.use,original=u.target,linked=g.players[owner].linked;
   if(name(g,u)!==chain||seen.has(linked)){m=submit(m,choose(m,1));continue;}
   assert.deepEqual(u.wangTargets,[original]);assert.ok(u.actor!==owner&&original!==owner&&g.resolving.includes(u.card));
   assert.equal(q.actor,owner);assert.ok(g.players[original].life==="alive"&&g.players[owner].life==="alive");
   assert.ok(marks.some(z=>z.target===original));
   for(let j=0;j<5;j++)if(j!==owner)assert.deepEqual(perspective(g,j).prompt.options,[]);
   const play=g.events.filter(e=>e.type==="play"&&e.actor===u.actor&&e.card===u.card).at(-1);assert.ok(play&&play.target===original);
   const o=origin(m,u,play);cold(m);
   const yes=choose(m,0),no=choose(m,1);
   for(const bad of [{...yes,actor:(owner+1)%5},{...yes,at:yes.at-1},{...yes,index:2}]){const b=encode(m);assert.equal(trySubmit(m,bad).accepted,false);assert.equal(encode(m),b);rejected++;}
   assert.equal(wangRedirectOffer(structuredClone(g),{...u,wangTargets:[original,owner]}),false);
   assert.equal(wangRedirectOffer(structuredClone(g),{...u,wangTargets:[]}),false);
   const accepted=submit(m,yes),declined=submit(m,no);assert.equal(cues(g,accepted.state).length,1);assert.equal(cues(g,declined.state).length,0);
   assert.ok(accepted.state.events.some(e=>e.seq>g.sequence&&e.type==="draw"&&e.actor===owner&&e.amount===1&&e.seq<cues(g,accepted.state)[0].seq));
   const y=settle(accepted,g,u,owner),d=settle(declined,g,u,original);
   for(const [isAccept,choice,branch,result,target] of [[true,yes,accepted,y,owner],[false,no,declined,d,original]]){
    const row={seed,offerRev:g.revision,owner,ownerKey:g.players[owner].general.versionKey,source:u.actor,original,card:u.card,name:chain,selected:u.wangTargets,marked:marks.map(z=>z.target),resolving:g.resolving,
      alive:g.players.filter(x=>x.life==="alive").map(x=>x.seat),originRev:o.rev,originStamp:o.a.at,originActor:o.a.actor,originTarget:o.a.target,originCard:o.a.card,
      originOwned:o.before.state.players[u.actor].hand,originPaid:[o.payment],
      choiceActor:choice.actor,choiceStamp:choice.at,choiceIndex:choice.index,accepted:isAccept,target,
      visibleOptions:g.players.map(p=>perspective(g,p.seat).prompt.options.length),
      linkedBefore:g.players.map(p=>p.linked),linkedAfter:result.m.state.players.map(p=>p.linked),
      links:result.links,damageCount:result.damageCount,continuation:result.moves,
      cues:cues(g,branch.state).length,drawCount:branch.state.events.filter(e=>e.seq>g.sequence&&e.type==="draw"&&e.actor===owner).reduce((n,e)=>n+e.amount,0),
      prefixSha:hash(encode(m)),resultSha:result.saveSha};
    positive.push(row);
    for(const mutate of [x=>x.originPaid[0].src=hand(owner),x=>x.selected.push(owner),x=>x.choiceActor=u.actor,x=>x.visibleOptions[u.actor]=1,x=>x.links[0].actor=target===owner?original:owner,x=>x.linkedAfter[target]=x.linkedBefore[target],x=>x.damageCount=1,x=>x.cues++,x=>x.continuation.push({...o.payment})]){
      const bad=structuredClone(row);mutate(bad);negative.push(bad);
    }
    for(const key of ["originPaid","linkedAfter","visibleOptions","damageCount"]){const x=structuredClone(row);delete x[key];missing.push(x);}
   }
   // A legal two-target declaration or recast from the exact same prior state
   // cannot request single-target redirection or produce Wang's redirect cue.
   const b=o.before.state,alternatives=legalActions(b);
   const two=alternatives.find(a=>a.type==="play"&&a.card===u.card&&a.target===original&&a.extra?.length===1);
   if(two){
    let x=submit(o.before,two);const links=[];const payment=x.state.transfers.filter(e=>e.id===u.card&&e.src===hand(u.actor)&&e.dst===table);assert.equal(payment.length,1);let seq=b.sequence;
    for(let k=0;k<30;k++){
     assert.ok(!redirect(x.state));assert.equal(cues(b,x.state).length,0);
     links.push(...x.state.events.filter(e=>e.seq>seq&&e.type==="link"));seq=x.state.sequence;
     if(links.length===2)break;
     if(x.state.prompt.kind!=="counter")break;
     x=submit(x,legalActions(x.state).find(a=>a.type==="pass"));
    }
    assert.deepEqual(links.map(e=>e.actor).sort(),[two.target,...two.extra].sort());cold(x);multi++;
    const row={seed,kind:"multi",source:u.actor,card:u.card,selection:[two.target,...two.extra],payment:payment[0],before:b.players.map(p=>p.linked),after:x.state.players.map(p=>p.linked),links,cues:cues(b,x.state).length,recastCount:0,drawCount:0};
    controls.push(row);const bad=structuredClone(row);bad.selection=[two.target];controlNegative.push(bad);
   }
   const rec=alternatives.find(a=>a.type==="recast"&&a.card===u.card);
   if(rec){const x=submit(o.before,rec);assert.ok(!redirect(x.state));assert.equal(cues(b,x.state).length,0);assert.ok(x.state.events.some(e=>e.seq>b.sequence&&e.type==="recast"&&e.card===u.card&&e.actor===u.actor));assert.ok(x.state.transfers.some(e=>e.id===u.card&&e.src===hand(u.actor)&&e.dst===trash));assert.ok(x.state.events.some(e=>e.seq>b.sequence&&e.type==="draw"&&e.actor===u.actor&&e.amount===1));cold(x);recast++;
    const row={seed,kind:"recast",source:u.actor,card:u.card,selection:[],payment:x.state.transfers.find(e=>e.id===u.card&&e.src===hand(u.actor)&&e.dst===trash),before:b.players.map(p=>p.linked),after:x.state.players.map(p=>p.linked),links:x.state.events.filter(e=>e.seq>b.sequence&&e.type==="link"),cues:cues(b,x.state).length,recastCount:x.state.events.filter(e=>e.seq>b.sequence&&e.type==="recast"&&e.actor===u.actor&&e.card===u.card).length,drawCount:x.state.events.filter(e=>e.seq>b.sequence&&e.type==="draw"&&e.actor===u.actor).reduce((n,e)=>n+e.amount,0)};
    controls.push(row);const bad=structuredClone(row);bad.cues=1;controlNegative.push(bad);
   }
   seen.add(linked);
   console.log(JSON.stringify({seed,step:g.revision,source:u.actor,original,owner,linkedBefore:g.players.map(p=>p.linked),card:u.card,cost:o.payment,originRev:o.rev,originalSelection:u.wangTargets,accepted:y.links,declined:d.links,prefixSha:hash(encode(m)),acceptedSha:y.saveSha,declinedSha:d.saveSha,twoTarget:!!two,recast:!!rec}));
   break;
  }
  let a;
  if(step?.kind==="wangGift"){
   if(step.stage==="target"){const opts=q.options.filter(o=>o.target!==undefined),w=opts.find(o=>o.target===(owner+4)%5)??opts.at(-1);a=choose(m,q.options.indexOf(w));}
   else{const i=q.options.findIndex(o=>o.label==="确认交给");a=choose(m,i>=0?i:0);}
  }else if(q.kind==="play"){
   const options=legalActions(g);
   if(!seen.has(true)&&seen.has(false)&&!g.players[owner].linked)a=options.find(x=>x.type==="play"&&x.target===owner&&!x.extra?.length&&name(g,x)===chain&&!x.as&&!x.materials);
   if(!a&&q.actor!==owner)a=options.find(x=>x.type==="play"&&x.target!==null&&!x.extra?.length&&name(g,x)===chain&&!x.as&&!x.materials&&marks.some(z=>z.target===x.target)&&!seen.has(g.players[owner].linked));
  }
  m=submit(m,a??chooseBotAction(v));checkState(m.state);
 }
}
console.log(JSON.stringify({scope:scenario.id,seen:[...seen],realPrefixes:seen.size,acceptedDeclined:seen.size*2,negative:rejected,multi,recast,restores}));
assert.equal(seen.size,wanted.size);assert.ok(multi>0&&recast>0);

assert.equal(positive.length,4);assert.equal(controls.length,4);if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({positive,negative,missing,controls,controlNegative}));
console.log(JSON.stringify({typedPositive:positive.length,typedNegative:negative.length,typedMissing:missing.length,typedControls:controls.length,typedInvalidControls:controlNegative.length}));
