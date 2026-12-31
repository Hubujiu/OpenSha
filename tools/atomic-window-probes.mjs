// Independent host observations for formal/OpenSha/AtomicWindows.lean.
// Each row originates at a real function boundary. The checkpoint, ordered
// queue and next response count come from the pre-state or a named fixture.
import assert from "node:assert/strict";
import {act,createGame} from "../engine/game.ts";
import {newMatch,submit} from "../engine/match.ts";
import {perspective} from "../engine/view.ts";
import {canOpenDuel} from "../engine/atomic/apply.ts";
import {runClaim} from "../engine/atomic/claims.ts";
import {atom} from "../engine/atomic/commands.ts";
import {suspend,damageWindow,nextRescuer} from "../engine/atomic/continuations.ts";
import {helped,resolveReply} from "../engine/responses.ts";
import {laboratory} from "../standard/lab.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {mouCao} from "../tests/h4b-mou-cao-data.ts";
import {mouCaoDecision} from "../tests/h4b-mou-cao-policy.ts";

export function windowCases(board,save){
  const stats={damageWindows:0,rescueWindows:0,duelWindows:0,liveRedirects:0,liveDuels:0,liveRescues:0};
  function observeHit(g,stage,label,e){
    const checkpoint=stage==="open"?"start":stage;
    const before=JSON.stringify(g),{host,...allowed}=damageWindow(g,e);
    const gates=Object.keys(allowed).filter(key=>allowed[key]);
    assert.equal(JSON.stringify(g),before,label);
    save({label,input:{domain:"checkpoint",checkpoint},observed:{host,gates}});
    stats.damageWindows++;
  }
  function observeRescue(g,rescue,label){
    const before=JSON.stringify(g),input={domain:"rescue",board:board(g),rescue};
    let next;
    try{next=nextRescuer(g,{kind:"rescue",...rescue});}
    catch(error){
      assert.match(error.message,/Invalid (atomic authority|continuation)/);
      next={action:"invalid"};
    }
    const {action,actor=null,rest=[]}=next;
    if(action==="offer"){
      const {target,source}=rescue;
      const frame=suspend.rescue(source,target,rest,actor);
      assert.deepEqual(frame,{kind:"rescue",...rescue});
      const fork=structuredClone(g),n=fork.stack.length;
      resolveReply(fork,{kind:"rescue",actor,target,source,rest},null);
      assert.deepEqual(fork.stack.slice(n),[{kind:"rescue",target,source,seats:rest}]);
    }
    assert.equal(JSON.stringify(g),before,label);
    save({label,input,observed:{action,actor,rest}});
    stats.rescueWindows++;
  }
  function observeDuel(g,duel,count,label){
    const before=JSON.stringify(g),input={domain:"duel",board:board(g),duel,count};
    const {source,target,needed,card,invasion}=duel;
    const e={kind:"duel",source,target,needed,...card===null?{}:{card},...card===null&&!invasion?{}:{invasion}};
    let verdict;
    try{verdict=canOpenDuel(g,e)?"active":"closed";}
    catch(error){
      assert.match(error.message,/Invalid (atomic authority|duel window)/);
      verdict="invalid";
    }
    let next=null;
    if(verdict==="active"){
      const n=g.stack.length;
      helped(g,{kind:"duel",source,actor:target,needed,card:card??undefined,invasion});
      if(g.stack.length>n){
        const r=g.stack.pop();
        assert.equal(r.kind,"duel");
        next={source:r.source,target:r.target,needed:r.needed,card:r.card??null,invasion:!!r.invasion};
      }
    }
    assert.equal(JSON.stringify(g),before,label);
    save({label,input,observed:{verdict,next}});
    stats.duelWindows++;
    return next;
  }
  const lab=laboratory(["张飞","关羽","吕布","马超"]),g=createGame(lab,324);
  for(const role of [null,0,2])for(const phase of ["open","redirect","enhance","paid","prevent","accepted","replace"]){
    const hit=atom.damage(role,1,2,"fire",true,["card",7]);
    observeHit(g,phase,"checkpoint/"+role+"/"+phase,suspend.applyDamage(hit,phase));
  }
  for(const life of ["alive","dying","dead"]){
    const state=structuredClone(g);
    state.players[1].life=life;
    for(const [i,seats] of [[],[1],[1,2],[3,0,1,2],[1,1],[1,8]].entries())
      for(const source of [null,0,4])
        observeRescue(state,{target:1,source,seats},"rescue/"+life+"/"+i+"/"+source);
    for(const n of [0,1,2,3,4,5])for(const target of [1,2])for(const mode of ["plain","card","invasion"]){
      observeDuel(state,{source:0,target,needed:n,card:mode==="plain"?null:34,invasion:mode==="invasion"},
        target===2?2:1,"duel/"+life+"/"+n+"/"+target+"/"+mode);
    }
  }
  for(const [name,patch] of Object.entries({self:{target:0},foreign:{source:5},unseated:{target:4},
    missing:{card:lab.cards.length},noCause:{invasion:true}}))
    observeDuel(g,{source:0,target:1,needed:1,card:null,invasion:false,...patch},1,"duel/"+name);
  const lost=structuredClone(g);
  lost.players[0].life="dead";
  observeDuel(lost,{source:0,target:1,needed:2,card:7,invasion:false},1,"duel/sourceDeath");

  // Ordinary doubled duel. Exercise both legal physical responses against
  // the same attacker and check the live prompt after the first payment.
  let trial=createGame(laboratory(["吕布","张飞","关羽","马超"]),7);
  const play=perspective(trial,0).actions.find(a=>a.type==="play"&&a.target===1&&
    trial.scenario.cards[a.card].effect.kind==="challenge");
  assert.ok(play);
  trial=act(trial,play);
  for(const needed of [2,1]){
    const q=trial.prompt;
    assert.equal(q.kind,"duel");
    assert.equal(q.needed,needed);
    const next=observeDuel(trial,{source:q.source,target:q.actor,needed,card:q.card,invasion:false},1,"duel/lab/"+needed);
    const action=perspective(trial,q.actor).actions.find(a=>a.type==="respond");
    assert.ok(action);
    trial=act(trial,action);
    if(needed===2){
      const prompt=trial.prompt;
      assert.deepEqual(next,{source:prompt.source,target:prompt.actor,needed:prompt.needed,card:prompt.card,invasion:false});
    }
    stats.liveDuels++;
  }

  // Capture both accepted redirection and pass at one legally reached
  // intervention. The independent oracle is given the answered stage.
  let match=newMatch(pilotIdentity(5,mouCao.versionKey),1);
  while(match.state.prompt&&match.state.revision<500){
    const {state}=match,p=state.prompt;
    const offers=p.kind==="pick"?p.options.map(o=>o.steps[0]).filter(e=>e?.kind==="claim"&&e.stage==="redirect"):[];
    if(offers.length){
      assert.ok(offers.some(e=>e.target!==null)&&offers.some(e=>e.target===null));
      for(const [i,offer] of offers.entries()){
        const copy=structuredClone(state);
        runClaim(copy,offer);
        const frame=copy.stack.at(-1);
        assert.equal(frame.kind,"applyDamage");
        assert.equal(frame.hit.target,offer.target??offer.actor);
        observeHit(copy,"redirect","checkpoint/redirect/"+i,frame);
        stats.liveRedirects++;
      }
      break;
    }
    match=submit(match,mouCaoDecision(state,2,true,true));
  }
  assert.ok(stats.liveRedirects>=2);
  function live(g,seed){
    const p=g.prompt,at=seed+"/"+g.revision;
    if(p.kind==="rescue"){
      observeRescue(g,{target:p.target,source:p.source,seats:[p.actor,...p.rest]},"rescue/match/"+at);
      stats.liveRescues++;
    }
    if(p.kind==="duel"){
      const count=g.players[p.actor].general?.versionKey==="msgs-2078-classic"?2:1;
      observeDuel(g,{source:p.source,target:p.actor,needed:p.needed??1,card:p.card??null,invasion:!!p.invasion},
        count,"duel/match/"+at);
      stats.liveDuels++;
    }
  }
  return {stats,live};
}
