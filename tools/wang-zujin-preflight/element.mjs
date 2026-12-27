import assert from "node:assert/strict";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangElementHostId} from "../../engine/abilities/wangjing-binding.ts";
import {newMatch,submit,restore,encode,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState,distance,attackRange} from "../../engine/index.ts";
import {hand,gear,stored,table} from "../../engine/movement.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangElementHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
const wanted=["火杀/plain","火杀/linked","雷杀/plain","雷杀/linked"],seen=new Set();
let tested=0,missed=0,negative=0,restores=0;
const choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
const cold=m=>{assert.deepEqual(restore(scenario,encode(m)).state,m.state);restores++;};
function paid(m,u,play){
 const actual=restore(scenario,encode(m));let x=newMatch(scenario,actual.state.seed),payment;
 for(const a of actual.moves){const b=x.state;x=submit(x,a);
  if(b.sequence<play.seq&&x.state.events.some(e=>e.type==="play"&&e.seq===play.seq&&e.actor===u.actor&&e.card===u.card)){
   assert.equal(a.type,"play");assert.equal(a.actor,u.actor);assert.equal(a.card,u.card);assert.equal(a.target,u.target);
   const p=b.players[u.actor],owned=[...p.hand,...Object.values(p.equipment),...p.storage];assert.ok(owned.includes(u.card));
   const moves=x.state.transfers.filter(e=>e.id===u.card&&[hand(u.actor),gear(u.actor),stored(u.actor)].includes(e.src)&&e.dst===table);
   assert.equal(moves.length,1);payment=moves[0];
  }
 }
 assert.ok(payment);assert.deepEqual(x.state,m.state);return payment;
}
function settle(m,g,u,target,nature){
 const all=[],moves=[];let last=g.sequence;
 function observe(s){all.push(...s.events.filter(e=>e.seq>last));last=s.sequence;moves.push(...s.transfers);}
 observe(m.state);
 for(let n=0;n<50&&!m.state.result;n++){
   const q=m.state.prompt;if(q.kind==="play"||q.kind==="discard"||q.kind==="draft")break;
   let a;
   if(["evade","rescue","counter","duel","borrow","assist"].includes(q.kind))a=legalActions(m.state).find(x=>x.type==="pass");
   else if(q.kind==="pick")a=choose(m,q.options.findIndex(o=>o.label==="放弃"))??choose(m,0);
   if(!a)break;
   m=submit(m,a);checkState(m.state);observe(m.state);
 }
 const hits=all.filter(e=>e.type==="damage"&&e.source===u.actor&&e.nature===nature);
 if(!hits.length||hits[0].actor!==target)return {ok:false};
 assert.ok(!moves.some(x=>x.id===u.card&&x.src>=3),"no duplicate payment");
 const linked=g.players[target].linked,others=g.players.filter(p=>p.seat!==target&&p.life==="alive"&&p.linked).map(p=>p.seat);
 const propagated=hits.slice(1).filter(e=>others.includes(e.actor)).map(e=>e.actor);
 if(linked&&others.length&&!propagated.length)return {ok:false};
 cold(m);return {ok:true,primary:hits[0].actor,nature,linked,propagated,events:all.filter(e=>e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.branchId==="redirect").length};
}
for(let seed=0;seed<120&&wanted.some(n=>!seen.has(n));seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);
  if(i>=0)owner=g.prompt.actor;
  m=submit(m,i>=0?choose(m,i):chooseBotAction(v));
 }
 const wantLinked=seed%2===1;
 for(let n=0;n<450&&!m.state.result;n++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),step=q.kind==="pick"?q.options[0]?.steps[0]:undefined,marks=g.wangGift?.marks??[];
  if(step?.kind==="wangRedirect"){
   const u=step.use,name=u.as??g.scenario.cards[u.card].name,linked=g.players[owner].linked;
   const kind=name+"/"+(linked?"linked":"plain");
   if(!wanted.includes(kind)||seen.has(kind)||linked&&!g.players.some(p=>p.seat!==owner&&p.life==="alive"&&p.linked)){m=submit(m,choose(m,1));continue;}
   const nature=name==="火杀"?"fire":"thunder",source=g.players[u.actor];
   assert.deepEqual(u.wangTargets,[u.target]);assert.ok(u.actor!==owner&&u.target!==owner&&g.resolving.includes(u.card));
   assert.ok(distance(g,u.actor,owner)<=attackRange(g,source));
   const play=g.events.filter(e=>e.type==="play"&&e.actor===u.actor&&e.card===u.card).at(-1);
   assert.ok(play&&play.target===u.target);const cost=paid(m,u,play);
   cold(m);const a=choose(m,0),d=choose(m,1);
   for(const x of [{...a,actor:(owner+1)%5},{...a,at:a.at-1},{...a,index:2}]){assert.equal(trySubmit(m,x).accepted,false);negative++;}
   const yes=submit(m,a),no=submit(m,d),r1=settle(yes,g,u,owner,nature),r2=settle(no,g,u,u.target,nature);
   if(!r1.ok||!r2.ok){missed++;m=submit(m,d);continue;}
   assert.equal(r1.events,1);assert.equal(r2.events,0);
   assert.ok(yes.state.events.some(e=>e.seq>g.sequence&&e.type==="draw"&&e.actor===owner&&e.amount===1));
   assert.ok(!no.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.branchId==="redirect"&&e.origin.versionKey===wangHero.versionKey));
   seen.add(kind);tested++;
   console.log(JSON.stringify({seed,step:g.revision,name,kind,original:u.target,owner,source:u.actor,cost,accepted:r1,declined:r2,scope:"local real elemental path"}));
   break;
  }
  let a;
  if(step?.kind==="wangGift"){
   if(step.stage==="target"){const opts=q.options.filter(o=>o.target!==undefined),w=opts.find(o=>o.target===(owner+4)%5)??opts.at(-1);a=choose(m,q.options.indexOf(w));}
   else{const i=q.options.findIndex(o=>o.label==="确认交给");a=choose(m,i>=0?i:0);}
  }else if(q.kind==="play"){
   const options=legalActions(g),cardName=x=>x.as??g.scenario.cards[x.card]?.name;
   if(wantLinked){
    const count=g.players.filter(x=>x.life==="alive"&&x.linked).length;
    if(!g.players[owner].linked||count<2)a=options.find(x=>x.type==="play"&&cardName(x)==="铁索连环"&&x.target!==null&&
      (g.players[owner].linked? [x.target,...x.extra??[]].some(i=>i!==owner&&!g.players[i].linked):[x.target,...x.extra??[]].includes(owner)&&
      [x.target,...x.extra??[]].every(i=>!g.players[i].linked)));
   }
   if(!a&&q.actor!==owner)a=options.find(x=>x.type==="play"&&x.target!==null&&!x.extra?.length&&marks.some(z=>z.target===x.target)&&
     ["火杀","雷杀"].includes(cardName(x))&&distance(g,q.actor,owner)<=attackRange(g,g.players[q.actor]));
  }
  m=submit(m,a??chooseBotAction(v));
 }
}
console.log(JSON.stringify({seen:[...seen],tested,missed,negative,restores,missing:wanted.filter(x=>!seen.has(x))}));
assert.ok(wanted.every(x=>seen.has(x)),"unverified elemental nature/chain combination remains held");
