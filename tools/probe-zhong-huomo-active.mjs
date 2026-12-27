// Isolated real active virtual-slash Game trial. Other Huomo basic names and response uses absent.
import assert from "node:assert/strict";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {huomoSkill,zuodingSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),counts={games:0,steps:0,used:0,closed:0,hit:0,evaded:0,topDraw:0,restores:0,negative:0,normal:0,fire:0,thunder:0,gear:0,hand:0,priorOrdinaryBasic:0},samples={},rows=[];
for(let seed=1;seed<=24;seed++){
 let m=newMatch(mode,seed),selected=false,steps=0,used=0,hit=0;
 if(!m.state.draft?.pool.flat().some(h=>h.versionKey===ver)){console.log("HUOMO_DRAFT_UNAVAILABLE "+seed);continue;}
 const receipts=new Map(),paidTop=new Map(),closed=new Set();
 while(m.state.prompt&&steps<5000){
   const g=m.state,q=g.prompt,v=perspective(g,q.actor),before=project(g);
   let a;
   const i=v.candidates.findIndex(h=>h.versionKey===ver);
   if(g.draft&&i>=0){a=v.actions[i];assert.deepEqual(v.candidates[i].skills,[huomoSkill.key,zuodingSkill.key]);selected=true;}
   else if(q.kind==="evade"&&q.attack.virtual){
     const vref=q.attack.virtual;
     assert.equal(vref.suit,null);assert.equal(vref.rank,null);assert.deepEqual(q.attack.materials,[]);
     assert.ok(receipts.has(q.attack.huomoToken));
     const pass=v.actions.find(x=>x.type==="pass");
     a=seed%3!==0&&pass?pass:chooseBotAction(v);
     if(a.type==="respond")counts.evaded++;
   }else{
     const choices=v.actions.filter(x=>x.type==="play"&&x.via===huomoSkill.key);
     if(choices.length){
       const face=["杀","火杀","雷杀"][seed%3],desired=choices.find(x=>x.as===face);
       const preferGear=choices.find(x=>x.as===face&&Object.values(g.players[q.actor].equipment).includes(x.card));
       a=preferGear??desired??choices[0];
     }else a=chooseBotAction(v);
   }
   const huomo=a.type==="play"&&a.via===huomoSkill.key;
   if(huomo){
     const p=g.players[a.actor],cost=g.scenario.cards[a.card];
     assert.ok(cost.family!=="基本"&&(cost.suit==="♠"||cost.suit==="♣"));assert.notEqual(a.target,a.actor);assert.equal(a.extra,undefined);
     assert.ok(!g.turn.flags.includes("huomo/"+a.actor+"/杀"));assert.ok(g.prompt.kind==="play"&&g.turn.seat===a.actor);
     for(const bad of [{...a,at:g.revision+1},{...a,target:a.actor},{...a,as:"无中生有"},{...a,materials:[a.card]}]){
       const q=trySubmit(m,bad);assert.equal(q.accepted,false);assert.equal(encode(q.match),encode(m));counts.negative++;
     }
     if(g.turn.flags.includes("usedAttack"))counts.priorOrdinaryBasic++;
     assert.deepEqual(restore(mode,encode(m)).state,g);counts.restores++;
   }
   try{m=submit(m,a);checkState(m.state);}catch(e){console.error("HUOMO_ACTIVE_ERROR "+JSON.stringify({seed,revision:g.revision,action:command(a),prompt:q.kind,error:String(e)}));throw e;}
   steps++;
   const next=project(m.state),cmd=command(a);
   if(huomo){
     const issued=next.pilot.huomoIssued;assert.equal(issued.length,1);const r=issued[0];
     assert.equal(r.token,a.at);assert.equal(r.actor,a.actor);assert.equal(r.target,a.target);assert.equal(r.cost,a.card);assert.equal(r.name,a.as);
     assert.ok(!receipts.has(r.token));receipts.set(r.token,r);paidTop.set(r.cost,r.token);
     const moves=next.transfers.filter(x=>x.id===r.cost);assert.equal(moves[0].dst,0);assert.equal(moves[0].src,r.src);assert.equal(moves[0].bottom,false);assert.ok(!moves.some((x,n)=>n===0&&x.dst===2));
     const events=m.state.events.filter(e=>e.seq>g.sequence);
     const printed=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===ver&&e.origin.skillId===huomoSkill.id);
     const virtual=events.filter(e=>e.type==="virtualPlay"&&e.sourceId===huomoSkill.key);
     assert.equal(printed.length,1);assert.equal(virtual.length,1);assert.equal(virtual[0].name,r.name);assert.equal(virtual[0].actor,r.actor);assert.equal(virtual[0].target,r.target);assert.equal("card" in virtual[0],false);
     assert.equal(next.receipts.some(x=>x.id===r.cost),false);
     for(const mutate of [b=>b.pilot.huomoIssued[0].cost=(r.cost+1)%162,b=>b.pilot.huomoIssued[0].target=r.actor,b=>{b.transfers.find(x=>x.id===r.cost&&x.dst===0).dst=2;} ]){
       const bad=structuredClone(next);mutate(bad);assert.throws(()=>certify(before,bad,cmd));counts.negative++;
     }
     counts.used++;used++;counts[r.name==="杀"?"normal":r.name==="火杀"?"fire":"thunder"]++;
     counts[r.src===3+4*r.actor?"hand":"gear"]++;
     if(m.state.turn.number===g.turn.number)assert.ok(m.state.turn.flags.includes("huomo/"+r.actor+"/杀"));
     samples[r.name]??={seed,receipt:r,payment:moves[0],virtual:virtual[0]};
   }
   for(const h of next.pilot.huomoHits){
     assert.ok(receipts.has(h.token));
     const r=receipts.get(h.token);assert.equal(h.source,r.actor);assert.equal(next.people[h.target].changes[h.index].kind,0);assert.equal(next.people[h.target].changes[h.index].amount,h.amount);
     const bad=structuredClone(next);bad.pilot.huomoHits.find(x=>x.token===h.token&&x.index===h.index&&x.target===h.target).amount++;
     assert.throws(()=>certify(before,bad,cmd));counts.negative++;counts.hit++;hit++;
     samples.hit??={seed,receipt:r,damage:h};
   }
   for(const token of next.pilot.huomoClosed){assert.ok(receipts.has(token));assert.ok(!closed.has(token));closed.add(token);counts.closed++;}
   for(const x of next.transfers)if(x.src===0&&paidTop.has(x.id)){
     const token=paidTop.get(x.id);paidTop.delete(x.id);counts.topDraw++;samples.topDraw??={seed,token,move:x};
   }
   if(m.state.huomoActive&&m.state.prompt){
     assert.deepEqual(restore(mode,encode(m)).state,m.state);counts.restores++;
     const actionWithVia=JSON.parse(encode(m)).moves.find(r=>r[2]===10);assert.ok(actionWithVia);
   }
 }
 assert.ok(m.state.result!==null&&selected);assert.deepEqual(restore(mode,encode(m)).state,m.state);assert.equal(receipts.size,closed.size);
 counts.games++;counts.steps+=steps;rows.push({seed,steps,used,hit});
 if(counts.used&&counts.hit&&counts.topDraw&&counts.normal&&counts.fire&&counts.thunder&&counts.hand&&counts.gear)break;
}
console.log("HUOMO_ACTIVE_REAL "+JSON.stringify({counts,rows,samples,missing:["used","hit","topDraw","normal","fire","thunder","hand","gear"].filter(k=>!counts[k]),scope:"actual isolated identity trial active virtual slash only; no response, peach/wine, formal wire or full hero acceptance",lean:"not-run"}));
