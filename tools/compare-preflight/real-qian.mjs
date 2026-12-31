import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,trySubmit,restore,encode,perspective,chooseBotAction,checkState} from "../../engine/index.ts";
import {project,command,certify} from "../../engine/kernel.ts";
import {recordMatches} from "../../engine/atomic/record-check.ts";
import {comparisonMatches} from "../../engine/atomic/comparison-check.ts";
import {printed} from "../../engine/abilities/filters.ts";
const version="msgs-12848-classic",key=version+"/sk-12853",zhenfu=version+"/sk-12854",mode=pilotIdentity(5,version),dir=".nsh/verify/qian-shixia";
mkdirSync(dir,{recursive:true});const hostOnly=process.argv.includes("--host-only"),runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");const sha=x=>createHash("sha256").update(x).digest("hex");
function lean(name,trace,rejectAt=null){
 const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(trace)+"\n");if(hostOnly)return;
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});if(r.error)throw r.error;
 if(rejectAt===null)assert.equal(r.status,0,r.stderr);else {assert.equal(r.status,1,r.stdout);assert.ok(r.stderr.includes("rejected after revision "+rejectAt+","),r.stderr);}
 console.log((r.stdout+r.stderr).trim());
}
function reject(m,a){const r=trySubmit(m,a);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));}
function pair(g,desired,foreignProbe=false,takeProbe=false){
 const p=g.players[g.turn.seat];if(p.general?.versionKey!==version)return null;
 const others=foreignProbe?[...g.players].sort((a,b)=>(b.seat+g.players.length-p.seat)%g.players.length-(a.seat+g.players.length-p.seat)%g.players.length):g.players;
 for(const t of others)if(t!==p&&t.life==="alive"&&t.hand.length)
  for(const a of p.hand)for(const b of t.hand){
   const ar=printed(g,p,a).rank,br=printed(g,t,b).rank;
   if((!takeProbe||g.scenario.cards[a].name!=="借刀杀人")&&(ar===br?"tie":ar>br?"win":"lose")===desired&&(desired==="win"||p.hand.length+Object.values(p.equipment).length>1))return {owner:p.seat,target:t.seat,a,b};
  }
 return null;
}
function run(seed,desired,foreignProbe=false,shieldPolicy="decline",takeProbe=false){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},planned=null,cancelled=false,done=false,privateSteps=0,restores=0,outcome=null,discard=null,compareAt=-1,prevented=[],expired=[],foreignDamage=[],postExpiryDamage=[],cues=0,neg=[],shields=[],shieldRestores=0,absorbs=[],noLossTurn=false,compareTurn=0;
 for(let i=0;i<1800&&m.state.prompt;i++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),before=project(g);
  assert.ok(!v.actions.some(a=>a.type==="activate"&&a.name===zhenfu),"reactive shield must never be manually offered");
  let a;const draft=v.candidates.findIndex(h=>h.versionKey===version);
  const tag=q.title==="势吓 · 选择拼点角色"?"target":q.title==="势吓 · 选择拼点手牌"?(g.comparison?.pending?.first===undefined?"owner":"peer"):"";
  const shieldMenu=q.title==="镇抚 · 选择获得护甲角色";let shieldTarget=null;
  if(g.draft&&draft>=0)a=v.actions[draft];
  else if(shieldMenu){
    assert.equal(g.turn.phase,"end");assert.equal(g.turn.seat,q.actor);
    assert.ok(g.recordJournal?.losses.some(x=>x.owner===q.actor&&x.turn===g.turn.number));
    const targets=g.players.filter(p=>p.life==="alive"&&p.seat!==q.actor).map(p=>p.seat);
    assert.deepEqual(q.options.slice(0,-1).map(o=>o.target),targets);
    for(const other of g.players.filter(p=>p.seat!==q.actor)){const view=perspective(g,other.seat);assert.equal(view.prompt.options.length,0);assert.equal(view.actions.length,0);}
    if(shieldPolicy==="grant"){const at=targets.findIndex(i=>g.players[i].hp>0);assert.ok(at>=0);shieldTarget=targets[at];a=v.actions[at];}
    else a=v.actions.at(-1);
    reject(m,{...a,actor:(q.actor+1)%g.players.length});reject(m,{...a,at:a.at-1});reject(m,{...a,index:9999});
    const restored=restore(mode,encode(m));assert.deepEqual(restored.state,g);assert.deepEqual(submit(restored,a).state,submit(m,a).state);shieldRestores++;
  }
  else if(tag==="target"){
   if(!cancelled){a=v.actions.at(-1);cancelled=true;}
   else{const at=v.prompt.options.findIndex(o=>o.target===planned?.target);assert.ok(at>=0);a=v.actions[at];}
  }else if(tag==="owner"||tag==="peer"){
   const card=tag==="owner"?planned.a:planned.b,at=v.prompt.options.findIndex(o=>o.card===card);assert.ok(at>=0);a=v.actions[at];
   for(const other of g.players.filter(p=>p.seat!==q.actor)){
     const view=perspective(g,other.seat);assert.equal(view.prompt.title,"选择中");assert.equal(view.prompt.options.length,0);assert.equal(view.actions.length,0);
   }
   reject(m,{...a,actor:(q.actor+1)%g.players.length});reject(m,{...a,at:a.at-1});reject(m,{...a,index:9999});
   const recovered=restore(mode,encode(m));assert.deepEqual(recovered.state,g);assert.deepEqual(submit(recovered,a).state,submit(m,a).state);restores++;privateSteps++;
  }else if(takeProbe&&q.kind==="play"&&g.players[q.actor].general?.versionKey===version&&v.actions.some(x=>x.type==="play"&&g.scenario.cards[x.card].name==="借刀杀人"&&x.target!==null&&x.extra?.[0]===q.actor&&g.scenario.cards[g.players[x.target].equipment.weapon]?.name==="寒冰剑")){
    a=v.actions.find(x=>x.type==="play"&&g.scenario.cards[x.card].name==="借刀杀人"&&x.target!==null&&x.extra?.[0]===q.actor&&g.scenario.cards[g.players[x.target].equipment.weapon]?.name==="寒冰剑");
  }else if(!done&&v.actions.some(a=>a.type==="activate"&&a.name===key)){
    planned=pair(g,desired,foreignProbe,takeProbe);if(planned)a=v.actions.find(a=>a.type==="activate"&&a.name===key);
  }
  if(!a&&takeProbe){
   const qian=g.players.find(p=>p.general?.versionKey===version),owner=qian?.seat;
   if(owner!==undefined&&g.turn.seat===owner){
    if(q.kind==="play"&&q.actor===owner)a=v.actions.find(x=>x.type==="play"&&g.scenario.cards[x.card].name==="借刀杀人"&&x.target!==null&&
      x.extra?.[0]===owner&&g.scenario.cards[g.players[x.target].equipment.weapon]?.name==="寒冰剑");
    if(!a&&q.kind==="borrow"&&q.target===owner&&g.scenario.cards[g.players[q.actor].equipment.weapon]?.name==="寒冰剑")
      a=v.actions.find(x=>x.type==="respond");
    if(!a&&q.kind==="evade"&&q.actor===owner&&g.scenario.cards[g.players[q.source].equipment.weapon]?.name==="寒冰剑")
      a=v.actions.find(x=>x.type==="pass");
    if(!a&&(q.title==="寒冰剑"||q.title==="寒冰剑 · 弃牌"))a=v.actions[0];
   }else if(owner!==undefined&&q.kind==="play"&&q.actor!==owner){
     a=v.actions.find(x=>x.type==="play"&&g.scenario.cards[x.card].name==="寒冰剑");
     if(!a&&g.scenario.cards[g.players[q.actor].equipment.weapon]?.name==="寒冰剑"&&
        qian.hand.some(id=>g.scenario.cards[id].name==="借刀杀人")&&g.players[q.actor].hand.some(id=>["杀","火杀","雷杀"].includes(g.scenario.cards[id].name)))
       a=v.actions.find(x=>x.type==="end");
   }
  }
  if(!a&&done&&desired==="win"){
   const owner=planned.owner,source=planned.target;
   if((q.actor===source||foreignProbe&&q.actor!==owner)&&g.comparison?.wards?.some(w=>w.owner===owner&&w.source===source)){
    a=v.actions.find(x=>x.type==="play"&&x.target===owner&&["杀","火杀","雷杀","决斗"].includes(x.as??g.scenario.cards[x.card].name));
   }
   if(!a&&q.actor===owner&&["evade","duel"].includes(q.kind)&&(q.source===source||foreignProbe)&&g.comparison?.wards?.some(w=>w.owner===owner&&w.source===source))
    a=v.actions.find(x=>x.type==="pass");
  }
  a??=chooseBotAction({...v,actions:v.actions.filter(x=>!(x.type==="activate"&&x.name===key)&&!(takeProbe&&g.players[q.actor].general?.versionKey===version&&x.type==="play"&&g.scenario.cards[x.card].name==="借刀杀人"))});
  try{m=submit(m,a);checkState(m.state);}catch(e){console.error("QIAN_ACTION "+JSON.stringify({seed,desired,i,actor:a.actor,kind:a.type,tag,error:String(e.message)}));throw e;}
  const next=project(m.state),events=m.state.events.filter(e=>e.seq>g.sequence);trace.moves.push({action:command(a),next});
  function witness(name,mutate,direct=true){
    if(neg.some(n=>n.name===name))return;
    const x=structuredClone(next);mutate(x);if(direct)assert.equal(comparisonMatches(before,x,command(a))&&recordMatches(before,x,command(a)),false,name);assert.throws(()=>certify(before,x,command(a)));neg.push({name,at:i,revision:before.revision,next:x});
  }
  if(next.pilot.tag==="recordLoss"){
    witness("suppressed-offer",x=>{x.pilot.silenced=[...(x.pilot.silenced??[]),x.actor];});
    witness("offer-without-loss",x=>{x.pilot.discardLosses=x.pilot.discardLosses.filter(l=>l.turn!==x.turn);});
  }
  if(shieldMenu){
   const receipt=m.state.recordJournal?.grant,grants=next.people.flatMap((p,i)=>p.edits.filter(x=>x.kind===10).map(x=>({seat:i,value:x.value})));
   const cue=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===version&&e.origin.skillId==="sk-12854"&&e.origin.branchId==="shield");
   assert.deepEqual(receipt,{owner:q.actor,turn:g.turn.number,target:(shieldTarget??-1)+1});
   assert.equal(m.state.recordJournal?.done,g.turn.number);
   if(shieldTarget===null){assert.deepEqual(grants,[]);assert.equal(cue.length,0);}
   else{
    assert.deepEqual(grants,[{seat:shieldTarget,value:1}]);assert.equal(cue.length,1);
    assert.ok(events.some(e=>e.type==="shield"&&e.actor===shieldTarget&&e.amount===1));
    for(const kind of [0,1,2,3,4,5,6,7,8,9])witness("forged-old-status-"+kind,x=>{x.people[shieldTarget].edits.find(e=>e.kind===10).kind=kind;},false);
    witness("wrong-shield-value",x=>{x.people[shieldTarget].edits.find(e=>e.kind===10).value=2;},false);
    witness("missing-shield-edit",x=>{x.people[shieldTarget].edits=x.people[shieldTarget].edits.filter(e=>e.kind!==10);},false);
    witness("wrong-shield-seat",x=>{x.people[shieldTarget].edits=x.people[shieldTarget].edits.filter(e=>e.kind!==10);x.people[q.actor].edits.push({kind:10,value:1});x.people[q.actor].status.shield++;},false);
   }
   witness("wrong-shield-receipt-target",x=>{x.pilot.shieldGrants[0].target=receipt.target===0?1:0;});
   witness("missing-shield-receipt",x=>{x.pilot.shieldGrants=[];});
   witness("shield-choice-not-closed",x=>{x.pilot.lossDoneTurn=0;});
   shields.push({at:i,turn:g.turn.number,owner:q.actor,target:shieldTarget,cues:cue.length,lossKinds:g.recordJournal?.losses.filter(x=>x.turn===g.turn.number&&x.owner===q.actor).map(x=>x.kind)});
  }
  for(const loss of (m.state.recordJournal?.losses??[]).slice(g.recordJournal?.losses?.length??0)){
   const actual=events.find(e=>e.seq===loss.seq);assert.ok(actual&&actual.type===loss.kind&&actual.actor===loss.actor&&actual.card===loss.card);
   if(loss.kind==="take"){assert.equal(actual.target,loss.owner);assert.equal(actual.obtain,false);
    if(loss.actor!==loss.owner){
     witness("take-fabricated-own-discard",x=>{x.pilot.discardLosses.find(r=>r.seq===loss.seq).kind="discard";});
     witness("take-wrong-discarder",x=>{x.pilot.discardLosses.find(r=>r.seq===loss.seq).actor=x.people.length;});
     witness("take-wrong-owner-turn",x=>{x.pilot.discardLosses.find(r=>r.seq===loss.seq).turn=x.turn+1;});
    }
   }else assert.equal(loss.actor,loss.owner);
  }
  if(i===0)witness("foreign-draft-ward",x=>x.pilot.sourceWards=[{owner:0,source:1,opened:0}]);
  if(tag==="target"&&a.index===q.options.length-1){
   assert.equal(m.state.comparison?.pending,undefined);assert.ok(!m.state.turn.flags.includes(key));assert.equal(next.transfers.length,0);
   assert.ok(!events.some(e=>e.origin?.versionKey===version&&e.origin?.branchId==="compare"));
   witness("cancel-fabricated-ward",x=>x.pilot.sourceWards.push({owner:q.actor,source:(q.actor+1)%g.players.length,opened:g.turn.number}));
  }
  if(tag==="owner"){
   assert.equal(m.state.comparison?.pending.first,planned.a);assert.equal(next.transfers.length,0);
   assert.ok(!events.some(e=>e.type==="reveal")," first choice must not reveal");
   witness("wrong-sealed-card",x=>x.pilot.comparison2Pending[0].first=planned.b+1);
  }
  if(tag==="peer"){
   assert.deepEqual(m.state.comparison?.outcome.cards,[planned.a,planned.b]);outcome=m.state.comparison?.outcome;
   const label=outcome.winner===null?"tie":outcome.winner===planned.owner?"win":"lose";assert.equal(label,desired);
   assert.deepEqual(events.filter(e=>e.type==="reveal").slice(0,2).map(e=>[e.actor,e.card]),[[planned.owner,planned.a],[planned.target,planned.b]]);
   assert.deepEqual(next.transfers.slice(0,4).map(x=>[x.id,x.src,x.dst]),[[planned.a,3+4*planned.owner,2],[planned.b,3+4*planned.target,2],[planned.a,2,1],[planned.b,2,1]]);
   if(desired==="win"){
    assert.ok(m.state.comparison?.wards.some(w=>w.owner===planned.owner&&w.source===planned.target&&w.opened===g.turn.number));
    assert.equal(m.state.comparison?.discard,undefined);
    assert.ok(!(m.state.recordJournal?.losses??[]).slice(g.recordJournal?.losses?.length??0).some(x=>x.card===planned.a||x.card===planned.b),"comparison is not discard");
   }else{
    const p=g.players[planned.owner],pool=[...p.hand.filter(x=>x!==planned.a),...Object.values(p.equipment)];
    discard=m.state.comparison?.discard;assert.ok(discard,"remaining legal card must be randomly discarded");
    assert.equal(discard.card,pool[Math.floor(discard.rngAfter/4294967296*pool.length)]);assert.equal(discard.rngAfter,(Math.imul(1664525,discard.rngBefore)+1013904223)>>>0);
    assert.ok(next.transfers.some(x=>x.id===discard.card&&(x.src===3+4*planned.owner||x.src===4+4*planned.owner)&&x.dst===1));
    assert.ok((m.state.recordJournal?.losses??[]).slice(g.recordJournal?.losses?.length??0).some(x=>x.owner===planned.owner&&x.card===discard.card&&x.kind==="discard"));
    assert.ok(!(m.state.recordJournal?.losses??[]).slice(g.recordJournal?.losses?.length??0).some(x=>x.card===planned.a||x.card===planned.b),"comparison cards are not discard");
   }
   assert.ok(!events.some(e=>e.type==="damage"&&e.actor===planned.target&&e.source===planned.owner),"Qian does not copy Yang winner damage");
   witness("wrong-result",x=>x.pilot.comparison2Results[0].winner=outcome.winner===null?1:0);
   witness("wrong-rank",x=>x.pilot.comparison2Results[0].ranks[0]++);
   witness("wrong-physical",x=>x.transfers[0].src=3+4*planned.target);
   if(desired==="win"){
    witness("wrong-ward-source",x=>x.pilot.sourceWards[0].source=(planned.target+1)%g.players.length);
    witness("omit-ward",x=>x.pilot.sourceWards=[]);
    witness("grant-on-compare",x=>{x.people[planned.target].edits.push({kind:10,value:1});x.people[planned.target].status.shield++;},false);
   }else{
    witness("wrong-random-card",x=>x.pilot.sampledDiscards[0].card=planned.a);
    witness("wrong-random-seed",x=>x.pilot.sampledDiscards[0].rngAfter=(x.pilot.sampledDiscards[0].rngAfter+1)>>>0);
    witness("comparison-fake-discard",x=>{const r=x.pilot.discardLosses.at(-1);r.card=planned.a;r.index=0;});
    witness("missing-real-discard",x=>x.pilot.discardLosses=x.pilot.discardLosses.slice(0,-1));
   }
   compareAt=i;compareTurn=g.turn.number;done=true;
  }
  for(const hit of m.state.comparison?.prevented??[]){
   assert.ok((g.comparison?.wards??[]).some(w=>w.owner===hit.owner&&w.source===hit.source)||(m.state.comparison?.wards??[]).some(w=>w.owner===hit.owner&&w.source===hit.source));
   assert.ok(events.some(e=>e.type==="skill"&&e.actor===hit.owner&&e.origin?.versionKey===version&&e.origin.branchId==="prevent"));
   assert.ok(!events.some(e=>e.type==="damage"&&e.actor===hit.owner&&e.source===hit.source),"protected source damage not committed");
   const recovered=restore(mode,encode(m));assert.deepEqual(recovered.state,m.state);
   witness("wrong-prevent-source",x=>x.pilot.prevented[0].source=(hit.source+1)%g.players.length);
   witness("late-prevention",x=>x.pilot.prevented[0].turn=next.turn+1);
   prevented.push({...hit,at:i});
  }
  for(const w of m.state.comparison?.expired??[]){
   assert.equal(w.owner,planned.owner);assert.equal(w.source,planned.target);assert.ok(w.closed>w.opened);
   assert.ok(!m.state.comparison?.wards.some(x=>x.owner===w.owner&&x.source===w.source));
   witness("omit-expiry",x=>x.pilot.expiredWards=[]);
   witness("extend-expired-ward",x=>x.pilot.sourceWards.push({owner:w.owner,source:w.source,opened:w.opened}));expired.push({...w,at:i});
  }
  if(done&&desired==="win")for(const e of events.filter(e=>e.type==="damage"&&e.actor===planned.owner)){
    if(e.source!==planned.target&&g.comparison?.wards?.some(w=>w.owner===planned.owner&&w.source===planned.target))foreignDamage.push({at:i,source:e.source,amount:e.amount});
    if(e.source===planned.target&&expired.length)postExpiryDamage.push({at:i,source:e.source,amount:e.amount});
  }
  if(done&&desired==="win"&&g.turn.number===compareTurn&&m.state.turn.number>compareTurn&&
      !(m.state.recordJournal?.losses??[]).some(x=>x.owner===planned.owner&&x.turn===compareTurn)){
    assert.notEqual(m.state.recordJournal?.asked,compareTurn,"pure comparison must not authorize shield");noLossTurn=true;
  }
  for(const grant of shields.filter(x=>x.target!==null&&x.at<i)){
   for(const e of next.people[grant.target].edits.filter(x=>x.kind===3)){
    if(!absorbs.some(a=>a.at===i&&a.target===grant.target))absorbs.push({at:i,target:grant.target,amount:e.value});
   }
  }
  cues+=events.filter(e=>e.origin?.versionKey===version&&e.origin.branchId==="compare").length;
 }
 if(!done||m.state.result===null)return null;
 assert.ok(cancelled&&privateSteps===2&&restores===2&&cues===1);
 assert.deepEqual(restore(mode,encode(m)).state,m.state);
 return {trace,neg,summary:{seed,desired,foreignProbe,shieldPolicy,takeProbe,takeLoss:(m.state.recordJournal?.losses??[]).filter(x=>x.kind==="take"),shields,shieldRestores,absorbs,noLossTurn,steps:trace.moves.length,compareAt,outcome,discard,prevented,expired,foreignDamage,postExpiryDamage,privateSteps,restores:restores+1,negative:neg.map(n=>n.name),save:sha(encode(m)),trace:sha(JSON.stringify(trace)+"\n"),result:m.state.result}};
}
function emitResult(name,r){
 lean(name,r.trace);
 for(const n of r.neg){const x=structuredClone(r.trace);x.moves[n.at].next=n.next;lean(name+"-"+n.name,x,n.revision);}
 console.log("QIAN_REAL "+JSON.stringify(r.summary));
}
if(process.argv.includes("--shield-fixed")){
 const grant=run(0,"lose",false,"grant"),noLoss=run(0,"win",false,"decline");
 assert.ok(grant&&grant.summary.shields.some(x=>x.target!==null)&&grant.summary.absorbs.length,"fixed actual shield grant and later absorption");
 assert.ok(noLoss&&noLoss.summary.noLossTurn,"fixed comparison-only turn cannot give shield");
 emitResult("shield-grant",grant);emitResult("shield-no-loss",noLoss);
 console.log("QIAN_SHIELD_FIXED "+JSON.stringify({grant:grant.summary,noLoss:noLoss.summary,lean:hostOnly?"not-run":"verified"}));process.exit(0);
}
if(process.argv.includes("--take-fixed")){
 const found=run(100,"lose",false,"grant",true);
 assert.ok(found,"fixed real other-actor discard game");
 const losses=found.summary.takeLoss.filter(x=>x.actor!==x.owner);
 assert.ok(losses.length>=2&&found.summary.shields.some(x=>x.target!==null&&x.lossKinds.length===2&&x.lossKinds.every(k=>k==="take")&&losses.some(l=>l.turn===x.turn)),"actual other-actor discard only, then real shield");
 assert.ok(found.summary.absorbs.length>0&&found.summary.negative.includes("take-fabricated-own-discard"));
 emitResult("shield-take-loss",found);console.log("QIAN_TAKE_FIXED "+JSON.stringify({...found.summary,lean:hostOnly?"not-run":"verified"}));process.exit(0);
}
if(process.argv.includes("--probe-take-loss")){
 let found=null,attempted=0,completed=0;
 for(let seed=0;seed<400&&!found;seed++){
  const r=run(seed,"lose",false,"grant",true);attempted++;if(!r)continue;completed++;
  if(r.summary.takeLoss.length&&r.summary.shields.some(x=>x.lossKinds.includes("take")))found=r;
 }
 if(found)emitResult("shield-take-loss",found);
 console.log("QIAN_TAKE_LOSS "+JSON.stringify({attempted,completed,found:found?.summary??null,lean:hostOnly?"not-run":"verified-found-only"}));process.exit(0);
}
if(process.argv.includes("--shield-probe")){
 let foundGrant=null,foundCancel=null,foundNoLoss=null,foundAbsorb=null,attempted=0,completed=0;
 for(let seed=0;seed<35&&(!foundGrant||!foundCancel||!foundNoLoss||!foundAbsorb);seed++){
  for(const [desired,policy] of [["lose","grant"],["tie","decline"],["win","decline"]]){
   const r=run(seed,desired,false,policy);attempted++;if(!r)continue;completed++;
   if(!foundGrant&&r.summary.shields.some(x=>x.target!==null)){foundGrant=r;emitResult("shield-grant",r);}
   if(!foundCancel&&r.summary.shields.some(x=>x.target===null)){foundCancel=r;emitResult("shield-cancel",r);}
   if(!foundNoLoss&&r.summary.noLossTurn){foundNoLoss=r;emitResult("shield-no-loss",r);}
   if(!foundAbsorb&&r.summary.absorbs.length){foundAbsorb=r;emitResult("shield-absorb",r);}
  }
 }
 console.log("QIAN_SHIELD_PROBE "+JSON.stringify({attempted,completed,grant:foundGrant?.summary??null,cancel:foundCancel?.summary??null,noLoss:foundNoLoss?.summary??null,absorb:foundAbsorb?.summary??null,lean:hostOnly?"not-run":"verified-found-only"}));process.exit(0);
}
if(process.argv.includes("--foreign-fixed")){
 const found=run(1,"win",true);assert.ok(found&&found.summary.prevented.length&&found.summary.foreignDamage.length&&found.summary.expired.length,"fixed other-source damage inside exact ward window");
 emitResult("foreign-source-window",found);console.log("QIAN_FOREIGN_FIXED "+JSON.stringify({...found.summary,lean:hostOnly?"not-run":"verified"}));process.exit(0);
}
if(process.argv.includes("--probe-foreign")){
 let found=null,attempted=0,completed=0;
 for(let seed=0;seed<60&&!found;seed++){
  const r=run(seed,"win",true);attempted++;if(!r)continue;completed++;
  if(r.summary.prevented.length&&r.summary.foreignDamage.length&&r.summary.expired.length)found=r;
 }
 if(found)emitResult("foreign-source-window",found);
 console.log("QIAN_FOREIGN "+JSON.stringify({attempted,completed,found:found?.summary??null,lean:hostOnly?"not-run":"verified-found-only"}));process.exit(0);
}
const summaries=[];
for(const desired of ["win","lose","tie"]){
 const found=run(desired==="win"?6:0,desired);
 assert.ok(found&&(desired!=="win"||found.summary.prevented.length>0&&found.summary.expired.length>0&&found.summary.postExpiryDamage.length>0)&&(desired!=="tie"||found.summary.shields.some(x=>x.target===null&&x.cues===0)),"no actual complete fixed case for "+desired);
 emitResult(desired,found);summaries.push(found.summary);
}
console.log("QIAN_PROOF "+JSON.stringify({games:summaries.length,steps:summaries.reduce((n,s)=>n+s.steps,0),negative:summaries.reduce((n,s)=>n+s.negative.length,0),lean:hostOnly?"not-run":"verified",scope:"Shixia exact private comparison, ward ledger, real discard and reactive Zhenfu; no shared registration"}));
