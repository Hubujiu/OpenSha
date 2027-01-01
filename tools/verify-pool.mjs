import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync,unlinkSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {poolKeys} from "../content/installed-pool.ts";
import {heroScenarioById,installedIdentity} from "../standard/unified-identity.ts";
import {newMatch,submit,restore,encode} from "../engine/match.ts";
import {command,project,authorize,certify} from "../engine/kernel.ts";
import {checkState} from "../engine/invariants.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {rulesView} from "../engine/intent.ts";
import {snapshot} from "../engine/ruleset/core.ts";
import {perspective} from "../engine/view.ts";
import {interactionCases,matrixCases} from "./pool-interactions.mjs";
import {successorCases,checkSuccessor,siblingRow,checkSiblingStream} from "./pool-successors.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const work=resolve(root,".nsh/verify/mixed");
const lean=resolve(root,"formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""));
const proof=process.argv.includes("--proof");
const released=process.argv.includes("--released");
const controls=released&&proof?(await import("./roster/replay.mjs")).releaseControls:undefined;
const resume=released?(await import("../ui/session.ts")).load:undefined;
const matrixProof=process.argv.includes("--matrix-proof");
const regressions=process.argv.includes("--regressions");
const interactions=process.argv.includes("--interactions");
const successors=process.argv.includes("--successors"),sweep=process.argv.includes("--sweep");
const siblingsProof=process.argv.includes("--siblings");
if(siblingsProof&&(!proof||!(successors||sweep)))throw Error("--siblings needs --proof and a successor suite");
const full=installedIdentity();
const stats={games:0,moves:0,coldRestores:0,heroPairs:0,legalCommands:0,leanGames:0,negativeChecks:0};
const pairs=new Set(),seen=new Set();
if(successors||sweep)stats.submitted=0;
if(successors)stats.siblingPrefixes=0;
if(siblingsProof){stats.leanSiblings=0;stats.siblingRejections=0}
if(proof||matrixProof)stats.leanCommands=0;
const rng=x=>(Math.imul(1664525,x)+1013904223)>>>0;

function eachPair(xs,accept){
  for(let i=0;i<xs.length;i++)for(let j=i+1;j<xs.length;j++)accept(xs[i],xs[j]);
}

// Rotating a block around the catalog covers every pair at each distance
// within the block. Choose blocks by uncovered distances, not hero identity.
// Every rotation also puts each version at the same frequency in the matrix.
function* coveringBlocks(n,dice){
  const missing=new Set(Array.from({length:Math.floor(n/2)},(_,i)=>i+1));
  let r=307;
  while(missing.size){
    let best=[],covered=new Set();
    for(let trial=0;trial<12000 && covered.size<Math.min(10,missing.size);trial++){
      const x=new Set([0]);
      if(trial===0)x.add(missing.values().next().value);
      while(x.size<5)x.add(dice?dice(n):(r=rng(r))%n);
      const next=new Set();
      eachPair([...x],(a,b)=>{
        const d=Math.abs(a-b),k=Math.min(d,n-d);
        if(missing.has(k))next.add(k);
      });
      if(next.size>covered.size){best=[...x];covered=next}
    }
    assert(covered.size>0);
    for(const k of covered)missing.delete(k);
    for(let i=0;i<n;i++)yield best.map(x=>(x+i)%n);
  }
}

// Seed 324 lost a turn restriction too early in the Lean replay. Lock the
// first failing boundary and both its suspended and resumed continuations.
// A malformed wire or a different failure is not an acceptable rejection.
function checkClosingRestriction(history){
  const rows=history.moves.slice(78,83);
  assert.deepEqual(rows.map(({next:s})=>[s.revision,s.turn,s.pilot.tag,s.pilot.blocked]),[
    [79,9,"",true],[80,9,"restoreDiscard",true],[81,9,"followPhysical",true],[82,9,"show",true],[83,10,"",false],
  ]);
  for(const {action,next} of rows){
    const previous=history.moves[next.revision-2].next;
    const bad={...next,pilot:{...next.pilot,blocked:!next.pilot.blocked}};
    certify(previous,next,action);
    assert.throws(()=>certify(previous,bad,action),/restriction/);
    const file=resolve(work,"324-reject-"+next.revision+".ndjson");
    const moves=[...history.moves.slice(0,next.revision-1),{action,next:bad}];
    writeFileSync(file,JSON.stringify({initial:history.initial,moves})+"\n");
    const result=spawnSync(lean,["prefix",file],{encoding:"utf8"});
    if(result.error)throw result.error;
    assert.equal(result.status,1,result.stdout);
    assert.match(result.stderr,/invalid pilot continuation/);
    stats.negativeChecks++;
  }
}

function rejectPrefix(history,index,key,edit,leanFailure,localFailure,authorityFailure){
  const moves=history.moves.slice(0,index+1);
  const row=moves[index]=structuredClone(moves[index]);
  edit(row);
  if(authorityFailure){
    const previous=moves[index-1].next;
    authorize(previous,history.moves[index].action);
    assert.throws(()=>authorize(previous,row.action),authorityFailure);
  }
  if(localFailure){
    const previous=moves[index-1].next;
    certify(previous,history.moves[index].next,history.moves[index].action);
    assert.throws(()=>certify(previous,row.next,row.action),localFailure);
  }
  const file=resolve(work,key+"-reject.ndjson");
  writeFileSync(file,JSON.stringify({initial:history.initial,moves})+"\n");
  const result=spawnSync(lean,["prefix",file],{encoding:"utf8"});
  if(result.error)throw result.error;
  assert.equal(result.status,1,result.stdout);
  assert.match(result.stderr,leanFailure);
  stats.negativeChecks++;
}

// A play can be committed while the turn owner is still dying. The
// category is spent before healing and survives into the play phase.
function checkSelfRescue(history){
  const i=62,s=history.moves[i-1].next,{action,next:t}=history.moves[i];
  assert.deepEqual([s.demand,s.owner,s.patient,s.actor,s.people[s.actor].life],[4,2,2,2,1]);
  assert.deepEqual([action.kind,action.costs,t.people[s.actor].life],[6,[69],0]);
  const mark="msgs-3338-classic/sk-3339/基本";
  assert(!s.flags.includes(mark)&&t.flags.includes(mark));
  for(const [name,value] of [["missing",[]],["wrong",["msgs-3338-classic/sk-3339/装备"]]]){
    rejectPrefix(history,i,"475-rescue-"+name,({next})=>next.flags=next.flags.flatMap(x=>x===mark?value:[x]),
      /rejected after revision 62,/,/paid judgment/);
  }
}

function checkVirtualRescue(history){
  const i=33,s=history.moves[i-1].next,t=history.moves[i].next;
  const m=s.series.menu,r=t.series.notice;
  assert.deepEqual([s.owner,s.actor,m.stage,m.helper,m.selected],[2,2,"pay",2,[112,131,99]]);
  assert.deepEqual([r.id,r.helper,r.patient,r.cards,r.face,r.branch],[m.id,2,1,[112,131,99,95],"桃","peach"]);
  const mark="msgs-3338-classic/sk-3339/基本";
  assert(!s.flags.includes(mark)&&t.flags.includes(mark));
  for(const [name,edit] of [
    ["mark",({next})=>next.flags=next.flags.filter(x=>x!==mark)],
    ["face",({next})=>next.series.notice.face=""],
    ["branch",({next})=>next.series.notice.branch="discard"],
  ])rejectPrefix(history,i,"1339-"+name,edit,/rejected after revision 33,/,
    name==="mark"?/paid judgment/:/sequence history/);
}

function checkSuppressedRescue(history,declined){
  const i=declined?18:19,s=history.moves[i-1].next,{action,next:t}=history.moves[i];
  assert.deepEqual([s.demand,s.owner,s.actor,s.patient,action.costs],[4,1,1,1,[72]]);
  assert.deepEqual(s.pilot.silenced??[],declined?[]:[1]);
  const prefix="msgs-3338-classic/sk-3339/",mark=prefix+"基本";
  assert.deepEqual(s.flags,[prefix+"锦囊"]);
  assert.deepEqual(t.flags,declined?[...s.flags,mark]:s.flags);
  rejectPrefix(history,i,"1513-"+i,({next})=>next.flags=declined?s.flags:[...s.flags,mark],
    new RegExp("rejected after revision "+i+","),/paid judgment/);
}

// Recover immediately before the decisive reply and verify the same
// category mark and prompt after replaying it from the recovered state.
function checkColdRescue(history,scenario,seed,declined){
  const end=seed===1339?33:declined?18:19;
  const table=heroScenarioById(scenario.id);
  let match=newMatch(table,seed);
  const trace={initial:project(match.state),moves:[]};
  assert.deepEqual(trace.initial,history.initial);
  for(const {action} of history.moves.slice(0,end+1)){
    if(match.state.revision===end){
      match=restore(heroScenarioById,encode(match));
      assert.deepEqual(project(match.state),history.moves[end-1].next);
    }
    const g=match.state,view=perspective(g,g.prompt.actor);
    const choice=view.actions.find(a=>JSON.stringify(command(a))===JSON.stringify(action));
    assert(choice,"Missing rescue command at "+g.revision);
    match=submit(match,choice);
    trace.moves.push({action,next:project(match.state)});
  }
  assert.deepEqual(restore(table,encode(match)).state,match.state);
  const mark="msgs-3338-classic/sk-3339/基本",next=trace.moves[end].next;
  assert.deepEqual(next,history.moves[end].next);
  assert.equal(next.flags.includes(mark),seed===1339||declined);
  const name="cold-rescue-"+seed+"-"+end;
  const file=resolve(work,name+".ndjson");
  writeFileSync(file,JSON.stringify(trace)+"\n");
  const result=spawnSync(lean,["prefix",file],{encoding:"utf8"});
  if(result.error)throw result.error;
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout.trim(),"Lean accepted 1 game prefix, "+(end+1)+" submitted moves.");
  rejectPrefix(trace,end,name,({next})=>next.flags=next.flags.includes(mark)?next.flags.filter(x=>x!==mark):[...next.flags,mark],
    new RegExp("rejected after revision "+end+","),/paid judgment/);
  stats.coldRescues=(stats.coldRescues??0)+1;
}

// A fatal colour price can end the turn even when the payer only healed
// another seat. Keep the vitals consistent when forging the missing heal.
function checkLethalPrice(history){
  const index=213,s=history.moves[index-1].next,t=history.moves[index].next;
  const {owner,cards,targets}=s.pilot.group;
  assert.deepEqual([owner,cards,targets],[0,[154,135],[4]]);
  assert.equal(t.turn,s.turn+1);
  assert.deepEqual(t.people[owner].changes,[{kind:1,amount:1},{kind:4,amount:0}]);
  assert.deepEqual(t.people[targets[0]].changes,[{kind:2,amount:1}]);
  const reject=(name,edit)=>rejectPrefix(history,index,"4413-"+name,edit,
    /invalid ordered selection/,/Ordered selection/);
  reject("wrong-loss",({next})=>next.people[owner].changes[0].kind=0);
  reject("missing-heal",({next})=>{
    const target=next.people[targets[0]];
    target.changes.pop();
    target.hp--;
  });
}

// Counter and rescue uses can introduce a new suit while another use
// awaits settlement. In both cases the inner effect must resolve first.
function checkNestedSuits(history,seed){
  const counter=seed===10025,index=counter?71:58,old=counter?2:1;
  const {moves}=history,before=moves[index-1].next,after=moves[index].next;
  assert.equal(before.demand,counter?3:4);
  assert.equal(moves[index].action.kind,6);
  assert.deepEqual(before.pilot.suitTrack.pending,[old]);
  assert.deepEqual(after.pilot.suitTrack.pending,[old,old+1]);
  assert.deepEqual(after.pilot.suitTrack.suits,counter?[3,0,1,2]:[2,1,3]);
  assert.equal(after.pilot.reaction.ref,old+1);
  assert.deepEqual(moves[index+1].next.pilot.suitTrack.pending,[old]);
  if(!counter){
    assert.equal(moves[index+1].next.pilot.reaction.ref,old);
    assert.deepEqual(moves[index+2].next.pilot.suitTrack.pending,[]);
  }
  function reject(name,edit,at=index){
    rejectPrefix(history,at,"nested-"+seed+"-"+name,edit,/invalid reaction choice or history/,/Reaction choice or history/);
  }
  reject("suit",row=>row.next.pilot.suitTrack.suits.pop());
  reject("early",row=>{
    row.next.pilot.suitTrack.pending.pop();
    row.next.pilot.reaction.ref=old;
  });
  reject("replay",row=>row.next.pilot.suitTrack.pending.push(old+1),index+1);
  reject("branch",row=>delete row.next.pilot.reactionCue,index+1);
}

// A tagged basic cannot bypass suppression in a dying window. The only
// physical card is an ordinary Slash. This used to produce an illegal
// tenth payment, followed by a rescue.
function checkTerminalAttack(history){
  assert.equal(history.moves.length,167);
  const s=history.moves[165].next,t=history.moves[166].next;
  const p=s.pilot.delayWindow.pending,q=t.pilot.delayWindow;
  assert.equal(s.people[0].general,"msgs-2731-classic");
  assert.deepEqual([s.depth,s.turn,p.program,p.owner,p.target,p.card,p.hits],[11,27,2400002,0,1,130,1]);
  assert.deepEqual([t.result,t.depth,t.prompt,q.pending,q.result.expired,q.result.draw],[2,0,0,null,true,0]);
  assert.deepEqual(q.result.attack,p);
  assert.equal(q.result.start,q.result.stop);
  assert.equal(q.result.stop,t.transfers.length);
  for(const [name,edit] of [
    ["orphan",w=>{w.pending=p;w.result=null;}],["ghost-reward",w=>{w.result.draw=1;}],
    ["removed-hit",w=>{w.result.attack.hits=0;}],["no-expiry",w=>{w.result.expired=false;}],
  ])rejectPrefix(history,166,"terminal-"+name,row=>edit(row.next.pilot.delayWindow),
    /rejected after revision 166/,/delayed payment, target or virtual attack ledger/);
}

function checkSuppression(history){
  assert.equal(history.moves.length,254);
  const s=history.moves[252].next,t=history.moves[253].next;
  assert.equal(s.people[1].general,"msgs-2468-classic");
  const tracks=[{owner:1,program:1400003,uses:9,discount:1400004}];
  assert.deepEqual([s.people[1].hand,s.pilot.silenced,s.pilot.paymentTracks],[[19],[1],tracks]);
  assert.deepEqual([t.prompt,t.people[1].life,t.people[1].hp,t.pilot.paymentTracks],[0,2,0,tracks]);
  for(const field of ["uses","discount"]){
    rejectPrefix(history,253,"silence-"+field,row=>row.next.pilot.paymentTracks[0][field]=field==="uses"?10:0,
      /invalid pilot continuation/,/Tagged payment progression/);
  }
}

// These event snapshots straddle an ordinary use or a turn boundary.
// Suppressing a non-locked skill must preserve printed compulsory skills.
function checkRetained(history,seed){
  const checks=new Map([
    [10125,[142,4,"msgs-3345-classic/sk-3346"]],
    [10130,[48,1,"msgs-2200-classic/sk-2201"]],
    [10197,[188,2,"msgs-3170-classic/sk-3173"]],
    [10206,[18,4,"msgs-1541-classic/sk-1539"]],
    [10258,[108,3,"msgs-13237-classic/sk-13241"]],
    [10283,[96,3,"msgs-3004-classic/sk-3642"]],
    [10328,[226,1,"msgs-2468-classic/sk-2470"]],
  ]);
  if(checks.has(seed)){
    const [revision,seat,key]=checks.get(seed),i=revision-1;
    const skill=row=>row.next.journal[0].begin.initial.people[seat].skills;
    assert(history.moves.slice(i-1,i+1).some(r=>r.next.pilot.silenced?.includes(seat)));
    assert.deepEqual(skill(history.moves[i]),[key]);
    rejectPrefix(history,i,"retained-"+seed,row=>skill(row).pop(),/extension journal does not match/,/public skill journal loadout/);
  }
  if(seed===10394){
    const i=13,p=history.moves[i].next.pilot;
    assert(p.silenced.includes(0));
    assert.equal(p.tag,"recordDamage");
    assert.deepEqual(p.pendingDamage,[32]);
    rejectPrefix(history,i,"mandatory-wound",row=>row.next.pilot.pendingDamage=[],
      /rejected after revision 13/,/recorded choices, physical receipts and scheduled orders/);
  }
}

function checkProgression(history){
  const index=history.moves.findIndex(({next})=>next.revision===83);
  const event=({next})=>next.journal.find(r=>r.begin?.event.point==="draw").begin;
  const keys=event(history.moves[index]).initial.people[4].skills;
  assert.deepEqual(keys,["msgs-263-classic/sk-264","msgs-263-classic/sk-265","msgs-263-classic/sk-273"]);
  for(const op of ["omit","duplicate","reorder"]){
    rejectPrefix(history,index,"grant-"+op,row=>{
      const names=event(row).initial.people[4].skills;
      if(op==="omit")names.pop();
      else if(op==="duplicate")names.push(names.at(-1));
      else names.reverse();
    },/extension journal does not match/,/public skill journal loadout/);
  }
}

function checkSelfGift(history){
  const prompt=history.moves[14].next,ticket=prompt.pilot.transfer;
  assert.equal(ticket.stage,"offer");
  assert.equal(ticket.owner,ticket.target);
  const t=history.moves[15];
  assert.equal(t.action.choice,0);
  // The immediate draw and the next normal draw phase share a command
  // but are separated by settlement of the original attack.
  assert.deepEqual(t.next.transfers.slice(0,4).map(m=>[m.id,m.src,m.dst]),
    [[32,0,3],[4,2,1],[16,0,3],[44,0,3]]);
  assert.equal(t.next.turn,prompt.turn+1);
  rejectPrefix(history,15,"transfer-self-pass",r=>r.action.choice=1,
    /invalid pilot continuation/,/Physical response allocation/);
  for(const [field,value] of [["source",ticket.target],["id",0],["owner",ticket.owner+1],
      ["materials",[4,4]],["claim","闪"],["card",44]]){
    rejectPrefix(history,14,"transfer-"+field,r=>r.next.pilot.transfer[field]=value,
      /invalid pilot continuation/,/Physical response allocation/);
  }
}

function checkEquipment(history){
  const rows=history.moves.slice(12,16);
  assert.deepEqual(rows.map(({next:s})=>[s.actor,s.prompt,s.people[0].equipment,s.resolving]),[
    [0,2,[147],[152]],[3,5,[147],[152]],[0,2,[147,152],[158]],[3,3,[147,152,158,155,161],[]],
  ]);
  for(const [j] of rows.entries()){
    rejectPrefix(history,12+j,"install-"+j,row=>row.next.pilot.spent=false,
      /invalid pilot continuation/,/equipment grant lifetime/);
  }
  // Each alternative is an in-range seat. Only the original recipient's
  // equipment ledger and order justify these payments and continuations.
  for(const choice of [1,2,3,4]){
    rejectPrefix(history,12,"recipient-"+choice,row=>row.action.choice=choice,/invalid pilot continuation/);
  }
}

// Keep every projected frame and every physical transfer untouched. Each
// replacement is an in-range option, so the kernel alone cannot detect it.
function checkActionSelection(history,seed){
  const reject=(index,name,changes)=>{
    const moves=history.moves.slice();
    for(const [i,choice] of changes){
      const row=moves[i],prompt=moves[i-1].next;
      assert.equal(prompt.prompt,2);
      assert(choice>=0 && choice<prompt.count && choice!==row.action.choice);
      moves[i]={...row,action:{...row.action,choice}};
    }
    rejectPrefix({...history,moves},index,"action-"+name,()=>{},/invalid pilot continuation/);
  };
  if(seed===10007){
    assert.equal(history.moves[109].action.name,"仁德");
    assert.deepEqual(history.moves[113].next.transfers.map(m=>[m.id,m.dst]),[[125,7],[69,7]]);
    reject(113,"material",[[110,2]]);
    reject(113,"destination",[[112,5]]);
    reject(113,"cancel",[[113,1]]);
    reject(110,"early-cancel",[[110,6]]);
  }
  if(seed===10018){
    assert.equal(history.moves[10].action.name,"反间");
    reject(12,"answer-owner",[[11,1]]);
    reject(12,"answer-cancel",[[12,1]]);
  }
  if(seed===10221){
    assert.equal(history.moves[75].action.name,"制衡");
    assert.deepEqual(history.moves[78].next.transfers.slice(0,2).map(m=>[m.id,m.src]),[[65,7],[158,8]]);
    reject(78,"cost-order",[[76,3],[77,0]]);
    reject(78,"extra-material",[[78,0]]);
  }
}

// Taking equipment can open a two-card return while its old holder has
// a draw credit. Preserve the partially paid choice and issue the credit
// only after both cards land. Every boundary also survives a cold restore.
function checkNestedPayment(history){
  const [taken,first,paid,drawn]=history.moves.slice(132,136).map(r=>r.next);
  assert.equal(taken.pilot.giftChoice.stage,"exact");
  assert.deepEqual(taken.pilot.reward.exits,[0]);
  assert.deepEqual(taken.transfers.map(m=>[m.id,m.src,m.dst]),[[144,4,15]]);
  assert.deepEqual(first.pilot.giftChoice.paid,[61]);
  assert.deepEqual(first.transfers,[]);
  assert.equal(paid.pilot.giftChoice,undefined);
  assert.deepEqual(paid.transfers.map(m=>[m.id,m.src,m.dst]),[[61,15,3],[145,15,3]]);
  assert.deepEqual([taken,first,paid,drawn].map(s=>[s.actor,s.pilot.reward.stage,s.pilot.reward.pending]),
    [[3,"",1],[3,"",1],[0,"loss",1],[3,"",0]]);
  assert.deepEqual(drawn.transfers.map(m=>[m.src,m.dst]),[[0,3],[0,3]]);
  for(const [i,label,edit,reason] of [
    [132,"missing-exit",p=>p.reward.exits.pop(),/Recovery and equipment rewards/],
    [133,"lost-credit",p=>p.reward.pending=0,/Recovery and equipment rewards/],
    [133,"interrupted",p=>delete p.giftChoice,/Gift request or exact payment/],
    [133,"different-card",p=>p.giftChoice.paid[0]=145,/Gift request or exact payment/],
    [134,"double-credit",p=>p.reward.pending=2,/Recovery and equipment rewards/],
    [135,"reused-credit",p=>p.reward.pending=1,/Recovery and equipment rewards/],
  ])rejectPrefix(history,i,"payment-"+label,row=>edit(row.next.pilot),
    label==="interrupted"||label==="different-card"?/invalid gift history or reward/:/invalid recovery or equipment reward/,reason);
}

function checkDepartures(history,seed,index,id,kept,result){
  const before=history.moves[index-1].next.pilot.gifts,after=history.moves[index].next;
  assert.deepEqual(before.map(mark=>mark.id),[id,...kept]);
  assert.equal(after.result,result);
  assert.deepEqual(after.pilot.gifts??[],before.slice(1));
  assert.equal(after.pilot.giftRewards,undefined);
  assert(after.transfers.some(m=>m.id===id&&m.src===3+4*before[0].target));
  const reject=(label,edit)=>rejectPrefix(history,index,"departure-"+seed+"-"+label,row=>edit(row.next.pilot),
    /invalid gift history or reward/,/Gift history or draw recipient/);
  reject("stale",p=>p.gifts=before);
  reject("bonus",p=>p.giftRewards=[{id,owner:before[0].owner,start:0,stop:1}]);
  if(kept.length)reject("removed",p=>delete p.gifts);
}

function checkTurnBoundary(history){
  const old=history.moves[238].next,after=history.moves[239].next;
  assert.deepEqual(old.pilot.delayWindow.waiting.map(d=>d.seq),[527,528]);
  assert.deepEqual([old.turn,old.pilot.tag,after.turn,after.pilot.tag],[35,"delayReuse",36,"delayClear"]);
  assert.deepEqual(after.pilot.delayWindow.expired,[]);
  assert.deepEqual(after.transfers.map(m=>[m.id,m.src,m.dst]),[[2,1,15],[2,15,2],[2,2,13]]);
  rejectPrefix(history,239,"expired-after-turn",row=>row.next.pilot.delayWindow.expired=[528],
    /rejected after revision 239,/,/delayed payment, target or virtual attack ledger/);
}

function checkPreparation(history){
  const views=t=>t.journal.flatMap(o=>o.begin?[o.begin.initial]:o.query?[o.query.view]:[]);
  const row=history.moves[75].next,[start,skipped,prepare,draw]=views(row);
  assert.deepEqual(views(row).map(v=>[v.turn,v.anchor,v.people[1].cap]),
    [[10,3,3],[11,0,3],[12,1,4],[12,1,4]]);
  assert.deepEqual(skipped.people[1].skills,start.people[1].skills);
  assert.deepEqual(prepare.people[1].skills,draw.people[1].skills);
  assert.notDeepEqual(start.people[1].skills,draw.people[1].skills);
  for(const [i,source] of [[1,prepare],[2,skipped]]){
    rejectPrefix(history,75,"growth-turn-"+i,entry=>{
      const p=views(entry.next)[i].people[1];
      p.skills=source.people[1].skills;
      p.cap=source.people[1].cap;
    },/extension journal does not match/,/public skill journal loadout/);
  }
}

function checkLoadedTreasure(history){
  const before=history.moves[153].next,after=history.moves[154].next;
  assert.equal(before.pilot.strike.menu.stage,"planObtain");
  assert.deepEqual(before.people[4].storage,[2]);
  assert.deepEqual(after.transfers.map(m=>[m.id,m.src,m.dst]),[[2,22,1],[161,20,7],[32,2,1]]);
  // Both movements are paid and the same cards would reach the same
  // zones. Detaching the treasure first still violates the physical route.
  rejectPrefix(history,154,"loaded-treasure-order",row=>{
    const moves=row.next.transfers;
    [moves[0],moves[1]]=[moves[1],moves[0]];
  },/invalid pilot continuation/,/targeted strike receipt/);
}

function lossAfterPayment(index,card,due,draw,derived=false){
  return (history,declined)=>{
    const old=history.moves[index-1].next,ask=history.moves[index].next,reply=history.moves[index+1];
    const {actor,owner}=old,next=reply.next;
    assert.equal(old.pilot.tag,"discardPayment");
    assert.equal(ask.transfers.length,1);
    assert.deepEqual([ask.transfers[0].id,ask.transfers[0].dst],[card,3+4*owner]);
    const receipt=derived?ask.pilot.reward:ask.ruleAnswer;
    assert.deepEqual([ask.prompt,ask.owner,ask.actor,ask.count,receipt.owner],[2,owner,actor,2,actor]);
    if(derived){
      assert.equal(ask.ruleAnswer,undefined);
      assert.deepEqual([receipt.pending,receipt.exits,receipt.stage],[1,[0],"loss"]);
    }
    assert.equal(reply.action.choice,Number(declined));
    assert.equal(next.transfers.filter(m=>m.src===0&&m.dst===3+4*actor).length,declined?0:draw);
    if(due){
      assert.deepEqual([next.turn,next.phase,next.actor,next.prompt,next.count],[old.turn,4,owner,4,due]);
      assert.deepEqual(next.people[owner].hand,[...old.people[owner].hand,card]);
      rejectPrefix(history,index+1,"loss-debt-"+index+"-"+reply.action.choice,row=>row.next.count++,
        new RegExp("rejected after revision "+(index+1)+","),/phase gift and compulsory discard/);
    }else assert(next.turn>old.turn);
    if(!declined){
      rejectPrefix(history,index,"loss-cursor-"+index,row=>{
        if(derived)row.next.pilot.reward.exits=[];
        else delete row.next.ruleAnswer;
      },
        new RegExp("rejected after revision "+index+","),/rule answer|phase gift and compulsory discard/);
      rejectPrefix(history,index,"loss-owner-"+index,row=>row.next.actor=owner,
        new RegExp("rejected after revision "+index+","),/rule answer|phase gift and compulsory discard/);
    }
  };
}

// Reproducible five-seat schedules from the interaction suite. A pick
// only indexes the live legal actions at this revision. All unlisted
// commands use the ordinary bot. No state or rule overrides are used.
const transfers=[2762,3986,17464,2797,141];
const ending=[561,1602,2797,3004,1536];
const borrowed=[0,0,0,0,0,5,4,0,1,4,4,1,1,2,1,0];
const focused=new Map([
  [1339,{pool:[1536,3338,3807,351,2078],cold:[29,30,31,32,33,34],check:checkVirtualRescue,
    choices:[0,0,0,0,0,2,0,5,0,7,0,10,0,12,...Array(13).fill(0),23,1,0,7,4,0,2]}],
  [1513,{pool:[3521,351,3338,1016,2078],cold:[16,17,18,19,20],check:checkSuppressedRescue,
    choices:[...borrowed,0,0,0,0],alternate:[...borrowed,1,1,0]}],
  [8347,{pool:[2153,3101,3004,2797,2468],cold:[133,134,135,136],check:checkNestedPayment}],
  [9171,{pool:transfers,cold:[109,110],check:h=>checkDepartures(h,9171,109,7,[],0)}],
  [9191,{pool:transfers,cold:[29,30],check:h=>checkDepartures(h,9191,29,24,[34],0)}],
  [9308,{pool:transfers,cold:[77,78],check:h=>checkDepartures(h,9308,77,24,[],2),
    choices:{5:3,6:2,7:5,8:4,11:0,19:1,26:3,35:15,44:1,45:2,48:2,49:2,60:3,67:2}}],
  [9431,{pool:[13676,2731,1602,3776,3439],cold:[239,240],check:checkTurnBoundary,
    choices:{5:1,10:2,39:1,42:2,43:1,51:4,53:0,55:3,61:7,70:0,73:0,78:1,97:1,115:3,118:1,
      125:3,127:3,128:1,131:0,135:2,137:0,143:2,144:1,147:3,155:2,158:1,159:2,163:5,164:2,
      171:0,173:0,177:1,179:5,182:10,186:2,191:0,192:0,194:9,195:2,196:0,198:2,201:1,
      215:1,225:2,233:1}}],
  [10156,{pool:[3807,1536,3956,1541,3521],cold:[154,155],check:checkLoadedTreasure,
    choices:{9:1,12:2,39:0,44:0,46:3,52:6,62:1,96:3,132:3,147:0,153:1}}],
  [9596,{pool:[1602,3004,2797,3776,3101],cold:[66,67,68],reply:67,check:lossAfterPayment(66,160,0,2),
    choices:{7:1,9:3,13:1,14:14,19:4,21:5,25:4,27:1,30:3,32:2,33:2,35:3,38:0,44:1,48:1,51:1,53:1,57:5,58:1}}],
  [16502,{pool:ending,cold:[21,22,23],reply:22,check:lossAfterPayment(21,157,3,2),
    choices:{5:8,9:6,18:6,19:7,20:3,21:1}}],
  [16509,{pool:ending,cold:[101,102,103],reply:102,check:lossAfterPayment(101,160,4,2,true),
    choices:{18:6,19:8,20:4,43:5,44:6,45:3,59:6,60:7,61:3,85:6,86:5,87:3,98:6,99:5,101:1}}],
  [16511,{pool:ending,cold:[84,85,86],reply:85,check:lossAfterPayment(84,48,3,1),
    choices:{5:0,16:6,17:8,18:4,45:8,46:4,47:3,48:1,52:2,81:6,82:8,83:2}}],
  [16535,{pool:ending,cold:[75,76],check:checkPreparation,
    choices:{8:4,9:6,10:4,20:4,21:5,23:10,44:6,46:3}}],
]);

// A visible action must both authorize and execute. All siblings start
// from the same match. Only the selected child continues the game.
function explore(match,frame,view,selected,prefix,menus){
  const old=encode(match);
  const siblings=[];
  let chosen;
  for(const [i,action] of view.actions.entries()){
    try{
      const child=submit(match,action);
      assert.equal(child.state.revision,frame.revision+1);
      checkState(child.state);
      if(action===selected)chosen=child;
      else if(prefix||menus)siblings.push({action:command(action),next:project(child.state)});
      stats.submitted++;
    }catch(error){
      throw new Error("Action "+i+" "+JSON.stringify(action)+" failed",{cause:error});
    }
  }
  assert.equal(encode(match),old);
  assert.deepEqual(project(match.state),frame);
  assert(chosen,"Policy chose an unlisted command");
  if(menus)menus.push(siblingRow(frame.revision,view.actions.map(command),view.actions.indexOf(selected),siblings));
  if(prefix&&siblings.length){
    const file=resolve(work,"branches-"+prefix.seed+"-"+frame.revision+".ndjson");
    mkdirSync(work,{recursive:true});
    // Bound the amount of duplicated history per process. A single
    // late menu may have dozens of independent siblings. Every sibling
    // still carries its own complete prefix, starting from the draft.
    const width=Math.max(1,Math.floor(1200/(prefix.moves.length+1)));
    for(let i=0;i<siblings.length;i+=width){
      const group=siblings.slice(i,i+width);
      writeFileSync(file,group.map(row=>JSON.stringify({
        initial:prefix.initial,moves:[...prefix.moves,row],
      })).join("\n")+"\n");
      const r=spawnSync(lean,["prefix",file],{encoding:"utf8",timeout:90_000});
      if(r.error)throw r.error;
      assert.equal(r.status,0,r.stderr+" "+r.stdout);
      assert(r.stdout.includes("Lean accepted "+group.length+" game prefix"),r.stdout);
      stats.siblingPrefixes+=group.length;
    }
    unlinkSync(file);
  }
  return chosen;
}

function play(scenario,seed,varied=false,trace=false,cold=false,schedule){
  let match=newMatch(scenario,seed),r=seed+888;
  const history=trace?{initial:project(match.state),moves:[]}:null;
  const menus=siblingsProof?[]:undefined,prior=stats.legalCommands;
  // The sibling stream already contains the ordered actions. Plain
  // replays carry just the menu, without duplicating alternate frames.
  if(history&&!menus)history.menus=[];
  try {
    while(match.state.prompt&&match.state.revision<3000){
      const g=match.state;
      checkState(g);
      const view=perspective(g,g.prompt.actor);
      const frame=project(g);
      assert.deepEqual(rulesView(frame),snapshot(g),"projected rule view at "+frame.revision);
      const commands=view.actions.map(command);
      for(const input of commands){authorize(frame,input);stats.legalCommands++}
      history?.menus?.push(commands);
      let a=chooseBotAction(view);
      if(schedule?.draft&&g.draft)a=schedule.draft[g.revision];
      if(schedule?.select)a=schedule.select(view,a);
      if(varied&&(r=rng(r))%5===0)a=view.actions[(r>>>8)%view.actions.length];
      const choice=schedule?.choices?.[g.revision];
      if(choice!==undefined){
        a=view.actions[choice];
        assert(a,"Missing legal action "+choice+" at "+g.revision);
      }
      // Seed 10114 has two already queued damage points under temporary
      // suppression. Both original choose commands stay replayable, and
      // accepting either ballot cannot draw or reserve a hand card.
      if(!schedule&&seed===10114&&(g.revision===143||g.revision===144)){
        assert.equal(frame.pilot.field.stage,"accept");
        assert.equal(frame.actor,1);assert.deepEqual(frame.pilot.silenced,[1]);
        assert.deepEqual(frame.people[1].hand,[104,62,121,55]);
        assert.deepEqual(frame.people[1].fields,[91,108]);
        assert.equal(a.index,0);assert.equal(view.actions.length,2);
        const declined=submit(match,view.actions[1]);
        const yes=submit(match,a);
        assert.deepEqual(project(yes.state),project(declined.state));
        assert.deepEqual(yes.state.players[1].hand,frame.people[1].hand);
        assert.deepEqual(yes.state.players[1].fields,frame.people[1].fields);
        assert.equal(yes.state.pendingField,undefined);
        assert.deepEqual(restore(scenario,encode(yes)).state,yes.state);
      }
      const prefix=successors&&history&&schedule.prefixes.includes(frame.revision)?{...history,seed}:undefined;
      match=schedule?.successors?explore(match,frame,view,a,prefix,menus):submit(match,a);
      if(schedule?.checkTiming && g.revision===schedule.coldAt){
        schedule.checkTiming(g,a,match.state);
        stats.timingChecks++;
      }
      if(history)history.moves.push({action:command(a),next:project(match.state)});
      if(cold&&(!schedule?.successors&&match.state.revision===(schedule?.coldAt??12)||schedule?.cold?.includes(match.state.revision))){
        const text=encode(match),copy=resume?resume(text):restore(heroScenarioById(scenario.id),text);
        assert.deepEqual(project(copy.state),project(match.state));
        if(schedule?.successors)assert.deepEqual(copy.state,match.state);
        assert.equal(encode(copy),text);
        match=copy;
        stats.coldRestores++;
      }
    }
    checkState(match.state);
    assert.deepEqual(rulesView(project(match.state)),snapshot(match.state));
    assert(match.state.result);
    if(resume){
      const text=encode(match),copy=resume(text);
      assert.equal(encode(copy),text);
      assert.deepEqual(copy.state,match.state);
      stats.coldRestores++;
    }
    const ids=match.state.players.map(p=>p.general.versionKey);
    assert.equal(new Set(ids).size,5);
    if(schedule?.successors){
      assert.deepEqual(ids.slice().sort(),schedule.pool.slice().sort());
      if(schedule.last)assert(match.state.revision>=schedule.last);
    }
    for(const key of ids)seen.add(key);
    eachPair(ids,(a,b)=>pairs.add([a,b].sort().join("/")));
    stats.games++;stats.moves+=match.state.revision;
    if(trace){
      mkdirSync(work,{recursive:true});
      const file=resolve(work,(sweep?"sweep-"+process.pid+"-"+schedule.id:schedule?.successors?"successor-"+schedule.id:
        schedule?.select?"interaction-"+schedule.id:seed+(schedule?.declined?"-decline":""))+".ndjson");
      writeFileSync(file,JSON.stringify(history)+"\n");
      const branches=file+".menus";
      if(menus){
        assert.equal(menus.length,history.moves.length);
        writeFileSync(branches,menus.join("\n")+"\n");
      }
      const result=spawnSync(lean,menus?["siblings",file,branches]:["menus",file],{encoding:"utf8"});
      if(result.error)throw result.error;
      assert.equal(result.status,0,result.stderr+" "+result.stdout);
      assert.match(result.stdout,/Lean accepted 1 complete match/);
      const count=stats.legalCommands-prior;
      if(menus){
        const n=count-history.moves.length;
        assert.equal(result.stdout.trim(),"Lean accepted 1 complete match, "+history.moves.length+" submitted moves and "+n+" siblings.");
        stats.leanSiblings+=n;
        if(successors)checkSiblingStream(schedule.id,menus,(rows,reason)=>{
          writeFileSync(branches,rows.join("\n")+"\n");
          const bad=spawnSync(lean,["siblings",file,branches],{encoding:"utf8"});
          if(bad.error)throw bad.error;
          assert.equal(bad.status,1,bad.stdout);
          assert.equal(bad.stderr.trim(),"OpenSha: "+reason);
          stats.siblingRejections++;
        });
        unlinkSync(branches);
      }else{
        assert.equal(result.stdout.trim().split(/\r?\n/).at(-1),"Lean matched "+count+" legal commands.");
      }
      stats.leanCommands+=count;
      stats.leanGames++;
      if(controls&&stats.leanGames===1)controls(history,rejectPrefix);
      if(released)schedule?.controls?.(history,rejectPrefix);
      if(sweep)unlinkSync(file);
      if(successors)checkSuccessor(schedule.id,history,rejectPrefix,authorize,certify);
      schedule?.check?.(history,!!schedule.declined);
      if(schedule?.check===checkVirtualRescue||schedule?.check===checkSuppressedRescue)
        checkColdRescue(history,scenario,seed,!!schedule.declined);
      if(seed===324 && scenario===full)checkClosingRestriction(history);
      if(seed===475 && scenario===full)checkSelfRescue(history);
      if(seed===4413 && scenario===full)checkLethalPrice(history);
      if(matrixProof)checkActionSelection(history,seed);
      if(matrixProof)checkRetained(history,seed);
      if(matrixProof && (seed===10025 || seed===10183))checkNestedSuits(history,seed);
      if(matrixProof && seed===10026)checkProgression(history);
      if(matrixProof && seed===10141)checkSelfGift(history);
      if(matrixProof && seed===10251)checkEquipment(history);
      if(matrixProof && seed===10283)checkTerminalAttack(history);
      if(matrixProof && seed===10328)checkSuppression(history);
    }
  }catch(e){
    const g=match.state;
    throw new Error(JSON.stringify({seed,varied,revision:g.revision,versions:scenario===full?"all":scenario.identity.generals.map(h=>h.versionKey),
      heroes:g.players.map(p=>p.general?.name),prompt:g.prompt?.kind,title:g.prompt?.title})+" "+e.message,{cause:e});
  }
}

if([matrixProof,regressions,interactions,successors,sweep,released].filter(Boolean).length>1||matrixProof&&proof)
  throw Error("Choose one replay suite");
if(released){
  const {releaseGames,timingGames}=await import("./roster/games.mjs");
  const {poolKeys:keys}=await import("../content/identity-pool.ts");
  for(const {scenario,seed,draft} of releaseGames())play(scenario,seed,false,proof,true,{draft});
  assert.deepEqual(seen,new Set(keys));
  assert.equal(pairs.size,keys.length*(keys.length-1)/2);
  assert(stats.games>=keys.length*4);
  const timing=[...timingGames()];
  stats.timingChecks=0;
  for(const schedule of timing)play(schedule.scenario,schedule.seed,false,proof,true,schedule);
  assert.equal(stats.timingChecks,timing.length);
  assert.equal(stats.coldRestores,stats.games*2);
  stats.versions=keys.length;
  stats.seats=5*keys.length;
  stats.roles=4*keys.length;
}else if(successors||sweep){
  const rows=successorCases(poolKeys,coveringBlocks,sweep);
  const ids=process.argv.slice(2).filter(x=>!["--sweep","--successors","--proof","--siblings"].includes(x)).map(x=>{
    assert(/^(0|[1-9]\d*)$/.test(x)&&rows.some(row=>row.id===Number(x)),"Unknown successor "+x);
    return Number(x);
  });
  assert.equal(ids.length,new Set(ids).size,"Duplicate successor");
  const errors=[];
  const epochs=new Map();
  for(const row of rows){
    if(ids.length&&!ids.includes(row.id))continue;
    try{
      const before={...stats};
      play(installedIdentity(row.pool),row.seed,false,proof,true,row);
      if(sweep&&!ids.length){
        const total=epochs.get(row.epoch)??{games:0,moves:0,coldRestores:0,legalCommands:0,submitted:0,leanGames:0};
        if(siblingsProof)total.leanSiblings??=0;
        if(proof)total.leanCommands??=0;
        for(const name of Object.keys(total))total[name]+=stats[name]-before[name];
        epochs.set(row.epoch,total);
      }
    }catch(error){
      console.error("Successor "+row.id,error);
      errors.push(error);
    }
    if(sweep&&stats.games%50===0)console.log("Successors through "+row.id,JSON.stringify(stats));
  }
  if(errors.length)throw new AggregateError(errors,errors.length+" successor failures");
  assert.equal(stats.games,ids.length||rows.length);
  assert.equal(stats.legalCommands,stats.submitted);
  if(siblingsProof)assert.equal(stats.moves+stats.leanSiblings,stats.submitted);
  if(proof)assert.equal(stats.leanGames,stats.games);
  if(sweep&&!ids.length){
    assert.equal(seen.size,poolKeys.length);
    assert.equal(pairs.size,poolKeys.length*(poolKeys.length-1)/2);
    assert.equal(epochs.size,4);
    for(const [epoch,total] of epochs){
      assert.equal(total.games,rows.filter(r=>r.epoch===epoch).length);
      assert.equal(total.legalCommands,total.submitted);
      if(proof)assert.equal(total.leanCommands,total.submitted);
      if(siblingsProof)assert.equal(total.moves+total.leanSiblings,total.submitted);
      if(proof)assert.equal(total.leanGames,total.games);
      console.log("SWEEP_EPOCH "+JSON.stringify({epoch,...total}));
    }
  }
}else if(interactions){
  const all=interactionCases(poolKeys);
  const ids=process.argv.slice(2).filter(v=>!["--interactions","--proof"].includes(v)).map(v=>{
    assert(/^(0|[1-9]\d*)$/.test(v)&&all[Number(v)],"Unknown interaction "+v);
    return Number(v);
  });
  assert.equal(ids.length,new Set(ids).size,"Duplicate interaction");
  const rows=ids.length?ids.map(i=>all[i]):all;
  for(const sample of rows){
    try{
      play(installedIdentity(sample.pool),sample.seed,false,proof,true,sample);
    }catch(error){
      throw new Error("Interaction "+sample.id+" failed",{cause:error});
    }
  }
  assert.equal(stats.games,rows.length);
  if(proof)assert.equal(stats.leanGames,stats.games);
  if(!ids.length){
    assert.equal(seen.size,79);
    assert.equal(pairs.size,1933);
  }
}else if(proof||regressions){
  // Real regressions involving cross-turn transitions, nested offers, payment,
  // donation, face-down turns, damage redirection and card provenance.
  const ordinary=[14,124,218,269,324,371,402,441,475,518,555,640,720,808,817,834,957,1138,1151,1215,1269,2173,2266,2396,2934,3339];
  const varied=[4413,4546,5279,5470,6356];
  const seeds=process.argv.filter(n=>/^\d+$/.test(n)).map(Number);
  for(const seed of seeds.length?seeds:[...ordinary,...varied,...focused.keys()]){
    const schedule=focused.get(seed);
    const table=schedule?installedIdentity(schedule.pool.map(id=>"msgs-"+id+"-classic")):full;
    play(table,seed,varied.includes(seed),proof,true,schedule);
    if(schedule?.alternate)play(table,seed,false,proof,true,
      {...schedule,declined:true,choices:schedule.alternate});
    if(schedule?.reply)play(table,seed,false,proof,true,
      {...schedule,declined:true,choices:{...schedule.choices,[schedule.reply]:1}});
  }
  if(!seeds.length)for(const n of [5,10,15])play(installedIdentity(poolKeys.slice(0,n)),n+20000,false,proof,true);
}else{
  const failures=[];
  const seeds=matrixProof?process.argv.slice(2).filter(x=>x!=="--matrix-proof"):[];
  const rows=matrixCases(coveringBlocks(poolKeys.length),seeds);
  for(const {block,seed,varied,cold} of rows){
    const scenario=installedIdentity(block.map(i=>poolKeys[i]));
    assert.deepEqual(heroScenarioById(scenario.id),scenario);
    try {
      play(scenario,seed,varied,matrixProof,cold);
    }catch(error){
      if(!matrixProof)throw error;
      console.error(error.message);
      failures.push(error);
    }
  }
  if(failures.length)throw new AggregateError(failures,failures.length+" mixed replay failures");
  if(matrixProof)assert.equal(stats.games,stats.leanGames);
  assert.equal(stats.games,rows.length);
  if(seeds.length)stats.matrixSeeds=rows.map(r=>r.seed);
  else{
    assert.equal(seen.size,poolKeys.length);
    assert.equal(pairs.size,poolKeys.length*(poolKeys.length-1)/2);
  }
}
stats.heroPairs=pairs.size;
if(proof||matrixProof)assert.equal(stats.leanCommands,stats.legalCommands);
console.log("MIXED_IDENTITY "+JSON.stringify(stats));
