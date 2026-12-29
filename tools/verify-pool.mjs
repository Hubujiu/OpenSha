import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {poolKeys} from "../content/identity-pool.ts";
import {heroScenarioById,unifiedIdentity} from "../standard/unified-identity.ts";
import {newMatch,submit,restore,encode} from "../engine/match.ts";
import {command,project,authorize,certify} from "../engine/kernel.ts";
import {checkState} from "../engine/invariants.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {rulesView} from "../engine/intent.ts";
import {snapshot} from "../engine/ruleset/core.ts";
import {perspective} from "../engine/view.ts";

const root=fileURLToPath(new URL("../",import.meta.url));
const work=resolve(root,".nsh/verify/mixed");
const lean=resolve(root,"formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""));
const proof=process.argv.includes("--proof");
const matrixProof=process.argv.includes("--matrix-proof");
const regressions=process.argv.includes("--regressions");
const full=unifiedIdentity();
const stats={games:0,moves:0,coldRestores:0,heroPairs:0,legalCommands:0,leanGames:0,negativeChecks:0};
const pairs=new Set(),seen=new Set();
const rng=x=>(Math.imul(1664525,x)+1013904223)>>>0;

function eachPair(xs,accept){
  for(let i=0;i<xs.length;i++)for(let j=i+1;j<xs.length;j++)accept(xs[i],xs[j]);
}

// Rotating a block around the catalog covers every pair at each distance
// within the block. Choose blocks by uncovered distances, not hero identity.
// Every rotation also puts each version at the same frequency in the matrix.
function* coveringBlocks(n){
  const missing=new Set(Array.from({length:Math.floor(n/2)},(_,i)=>i+1));
  let r=307;
  while(missing.size){
    let best=[],covered=new Set();
    for(let trial=0;trial<12000 && covered.size<Math.min(10,missing.size);trial++){
      const x=new Set([0]);
      if(trial===0)x.add(missing.values().next().value);
      while(x.size<5)x.add((r=rng(r))%n);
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

function rejectPrefix(history,index,key,edit,leanFailure,localFailure){
  const moves=history.moves.slice(0,index+1);
  const row=moves[index]=structuredClone(moves[index]);
  edit(row);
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

function play(scenario,seed,varied=false,trace=false,cold=false){
  let match=newMatch(scenario,seed),r=seed+888;
  const history=trace?{initial:project(match.state),moves:[]}:null;
  try {
    while(match.state.prompt&&match.state.revision<3000){
      const g=match.state;
      checkState(g);
      const view=perspective(g,g.prompt.actor);
      const frame=project(g);
      assert.deepEqual(rulesView(frame),snapshot(g),"projected rule view at "+frame.revision);
      for(const a of view.actions){authorize(frame,command(a));stats.legalCommands++}
      let a=chooseBotAction(view);
      if(varied&&(r=rng(r))%5===0)a=view.actions[(r>>>8)%view.actions.length];
      // Seed 10114 has two already queued damage points under temporary
      // suppression. Both original choose commands stay replayable, and
      // accepting either ballot cannot draw or reserve a hand card.
      if(seed===10114&&(g.revision===143||g.revision===144)){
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
      match=submit(match,a);
      if(history)history.moves.push({action:command(a),next:project(match.state)});
      if(cold&&match.state.revision===12){
        const text=encode(match),copy=restore(heroScenarioById(scenario.id),text);
        assert.deepEqual(project(copy.state),project(match.state));
        assert.equal(encode(copy),text);
        match=copy;
        stats.coldRestores++;
      }
    }
    checkState(match.state);
    assert.deepEqual(rulesView(project(match.state)),snapshot(match.state));
    assert(match.state.result);
    const ids=match.state.players.map(p=>p.general.versionKey);
    assert.equal(new Set(ids).size,5);
    for(const key of ids)seen.add(key);
    eachPair(ids,(a,b)=>pairs.add([a,b].sort().join("/")));
    stats.games++;stats.moves+=match.state.revision;
    if(trace){
      mkdirSync(work,{recursive:true});
      const file=resolve(work,seed+".ndjson");
      writeFileSync(file,JSON.stringify(history)+"\n");
      const result=spawnSync(lean,["verify",file],{encoding:"utf8"});
      if(result.error)throw result.error;
      assert.equal(result.status,0,result.stderr+" "+result.stdout);
      assert.match(result.stdout,/Lean accepted 1 complete match/);
      stats.leanGames++;
      if(seed===324 && scenario===full)checkClosingRestriction(history);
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

if(matrixProof&&(proof||regressions))throw Error("Choose one replay suite");
if(proof||regressions){
  // Real regressions involving cross-turn transitions, nested offers, payment,
  // donation, face-down turns, damage redirection and card provenance.
  const ordinary=[14,124,218,269,324,371,402,441,475,518,555,640,720,808,817,834,957,1138,1151,1215,1269,2173,2266,2396,2934,3339];
  const varied=[4413,4546,5279,5470,6356];
  const seeds=process.argv.filter(n=>/^\d+$/.test(n)).map(Number);
  for(const seed of seeds.length?seeds:[...ordinary,...varied]){
    play(full,seed,varied.includes(seed),proof,true);
  }
  if(!seeds.length)for(const n of [5,10,15])play(unifiedIdentity(poolKeys.slice(0,n)),n+20000,false,proof,true);
}else{
  const failures=[];
  for(const [index,block] of [...coveringBlocks(poolKeys.length)].entries()){
    const scenario=unifiedIdentity(block.map(i=>poolKeys[i]));
    assert.deepEqual(heroScenarioById(scenario.id),scenario);
    try {
      play(scenario,index+10000,index%2===1,matrixProof,index%9===0);
    }catch(error){
      if(!matrixProof)throw error;
      console.error(error.message);
      failures.push(error);
    }
  }
  if(failures.length)throw new AggregateError(failures,failures.length+" mixed replay failures");
  if(matrixProof)assert.equal(stats.games,stats.leanGames);
  assert.equal(seen.size,poolKeys.length);
  assert.equal(pairs.size,poolKeys.length*(poolKeys.length-1)/2);
}
stats.heroPairs=pairs.size;
console.log("MIXED_IDENTITY "+JSON.stringify(stats));
