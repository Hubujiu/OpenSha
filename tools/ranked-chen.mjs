import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,chooseBotAction,encode,restore,trySubmit,checkState,legalActions} from "../engine/index.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {contestFrame} from "../engine/contest/check.ts";
import {dingCards,dingTargets} from "../engine/abilities/msgs-3338.ts";
import {isBlack} from "../engine/cards.ts";
export const chenKey="msgs-3338-classic",chenSeeds=[17,22,82];
const tags=["chenPay","chenTarget","chenRetrial","chenFaen"];
export function decideChen(g){
 const q=g.prompt,v=perspective(g,q.actor),i=v.candidates.findIndex(h=>h.versionKey===chenKey);
 if(g.draft&&i>=0)return v.actions[i];
 if(q.kind==="pick"&&/^(定品|法恩)/.test(q.title))return v.actions[0];
 if(q.kind==="pick"&&g.chenDing&&q.options[0]?.steps[0]?.kind==="swapJudge")return v.actions[0];
 const link=v.actions.find(a=>a.type==="play"&&(a.as??g.scenario.cards[a.card].name)==="铁索连环"&&a.target!==null&&!g.players[a.target].linked);
 if(link&&g.players.some(p=>p.general?.versionKey===chenKey&&p.life==="alive"))return link;
 return v.actions.find(a=>a.type==="activate"&&a.name===chenKey+"/sk-3339")??chooseBotAction(v);
}
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
export function checkChen(g,t,a){
 if(g.draft)return [];
 const s=rankedFrame(g).pilot,f=rankedFrame(t).pilot,x=s.chenAudit,y=f.chenAudit,
   owner=g.players.findIndex(p=>p.general?.versionKey===chenKey),p=g.players[owner],seen=[];
 assert.ok(x&&y&&owner>=0);
 if(s.tag==="chenPay")assert.deepEqual(x.cards,dingCards(g,p));
 if(s.tag==="chenTarget")assert.deepEqual(x.targets,dingTargets(g).map(t=>t.seat));
 const cues=t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===chenKey);
 for(const j of y.journal){
   const slice=t.transfers.slice(j.start,j.end);
   if(j.kind===0){
     assert.deepEqual(slice,[{id:j.card-1,src:0,dst:2,bottom:false}]);seen.push("judge");
   }else if(j.kind===1){
     assert.equal(g.players[j.actor].general.name,"司马懿");assert.equal(g.prompt.actor,j.actor);
     assert.deepEqual(slice,[{id:j.old-1,src:2,dst:1,bottom:false},{id:j.card-1,src:3+4*j.actor,dst:2,bottom:false}]);
     seen.push("retrial");if(isBlack(g.scenario.cards[j.old-1])!==isBlack(g.scenario.cards[j.card-1]))seen.push("changed-color");
   }else if(j.kind===2){
     const black=isBlack(g.scenario.cards[j.card-1]);assert.deepEqual(slice,[]);
     assert.ok(cues.some(e=>e.origin.branchId===(black?"black":"red")));
     if(black){assert.equal(j.draw,g.players[j.target].maxHp-g.players[j.target].hp);seen.push("black");}
     else{assert.ok(t.edits[owner].some(e=>e.kind===8&&e.value===j.card-1));seen.push("red");}
   }else{
     assert.equal(slice.filter(m=>m.src===0&&m.dst===3+4*j.target).length,j.draw);seen.push("reward");
   }
 }
 if(s.tag==="chenFaen"){
   const ticket=x.faOffers.find(e=>e.seq===x.faMenu);assert.ok(ticket&&x.faEvents.some(e=>JSON.stringify(e)===JSON.stringify(ticket)));
   assert.equal(a.actor,owner);
   if(a.index===0){assert.ok(cues.some(e=>e.origin.branchId===ticket.kind));seen.push(ticket.kind);}
   else {assert.ok(!cues.some(e=>e.origin.branchId===ticket.kind));seen.push("faen-decline");}
 }
 if(s.tag==="chenRetrial"&&a.index===g.prompt.options.length-1){assert.ok(!y.journal.some(j=>j.kind===1));seen.push("retrial-decline");}
 if(s.tag==="chenPay"&&a.index===g.prompt.options.length-1){assert.deepEqual(t.transfers,[]);seen.push("pay-decline");}
 if(s.tag==="chenTarget"&&a.index===g.prompt.options.length-1){assert.deepEqual(t.transfers,[]);seen.push("target-decline");}
 return seen;
}
export function chenPrefixes(s){
 const out=[];
 for(const [tag,cov] of [["chenPay","pay-decline"],["chenTarget","target-decline"],["chenRetrial","retrial-decline"],["chenFaen","faen-decline"]]){
  let m=newMatch(s,17),seen=false;
  while(m.state.prompt){
   const g=m.state,hit=seen&&rankedFrame(g).pilot.tag===tag,a=hit?legalActions(g).at(-1):decideChen(g);
   m=submit(m,a);const c=checkChen(g,m.state,a);
   if(m.state.events.some(e=>e.seq>g.sequence&&e.origin?.versionKey===chenKey))seen=true;
   if(hit){assert.ok(c.includes(cov));out.push({seed:17,inputs:m.moves});break;}
  }
 }
 assert.equal(out.length,4);return out;
}
export function verifyChenHost(s=rankedPairs(chenKey)){
 const receipts=[],coverage=new Set();
 for(const seed of chenSeeds){
  let m=newMatch(s,seed),seen=new Set(),frames=[],resumes=0;
  while(m.state.prompt&&m.state.revision<1000){
   const g=m.state,a=decideChen(g),saved=encode(m),tag=rankedFrame(g).pilot.tag;
   if(tags.includes(tag)){
    const other=perspective(g,(a.actor+1)%4);assert.deepEqual(other.actions,[]);assert.deepEqual(other.prompt.options,[]);
    m=restore(s,saved);assert.deepEqual(m.state,g);resumes++;
    for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:9999}]){
     assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
    }
   }
   m=submit(m,a);checkState(m.state);for(const c of checkChen(g,m.state,a))seen.add(c);
   frames.push({action:command(a),next:rankedFrame(m.state)});
  }
  const t=m.state,seat=t.players.findIndex(p=>p.general?.versionKey===chenKey),result=t.winners.includes(seat)?"win":"loss";
  assert.ok(seat>=0&&t.result!==null&&resumes>0);
  for(const x of ["judge","red","black","reward","flip","link"])assert.ok(seen.has(x),x);
  assert.deepEqual(restore(s,encode(m)).state,t);
  coverage.add(result);for(const x of seen)coverage.add(x);
  receipts.push({seed,seat,result,winner:t.result,moves:t.revision,resumes,coverage:[...seen],hostSha256:hash(frames)});
 }
 for(const x of ["win","loss","retrial","changed-color"])assert.ok(coverage.has(x),x);
 return {receipts,prefixes:chenPrefixes(s).map(r=>({seed:r.seed,moves:r.inputs.length}))};
}
export function chenTrace(s,seed,inputs){
 let m=newMatch(s,seed);
 const game={mode:"pairs",ranked:{seed,versionKey:chenKey,scenario:s.id,pool:m.state.draft.pool.map(row=>row.map(h=>h.versionKey??h.name))},initial:contestFrame(m.state),steps:[]};
 const r={game,initial:rankedFrame(m.state),moves:[]};
 while(inputs?m.state.revision<inputs.length:m.state.prompt&&m.state.revision<1000){
  const g=m.state,a=inputs?inputs[g.revision]:decideChen(g);m=submit(m,a);
  const t=m.state;r.moves.push({action:command(a),next:rankedFrame(t)});
  game.steps.push({actor:a.actor,stamp:a.at,...g.draft?{pick:a.index}:{},moves:t.transfers,next:contestFrame(t)});
 }
 return r;
}
if(process.argv[1]?.endsWith("ranked-chen.mjs"))console.log(JSON.stringify(verifyChenHost(),null,2));
