import assert from "node:assert/strict";
import {recorder} from "./record.mjs";
import {loadObservedHost} from "./observe.mjs";
import {shapeReader} from "./coverage.mjs";

export async function captureGames(verifyGame){
  const host=await loadObservedHost();
  const {newMatch,submit,encode,restore}=host.matches;
  const {effectContract}=await import("../../engine/atomic/effect-contracts.ts");
  const {poolKeys}=await import("../../content/installed-pool.ts");
  const {installedIdentity,heroScenarioById}=await import("../../standard/unified-identity.ts");
  const {otherFixtures}=await import("./fixtures.mjs");
  const {chooseBotAction}=await import("../../engine/bot.ts");
  const {perspective}=await import("../../engine/view.ts");
  const {command,project}=await import("../../engine/kernel.ts");
  const {contestFrame}=await import("../../engine/contest/check.ts");
  const {trialFrame}=await import("../../engine/abilities/certify.ts");
  const {checkState}=await import("../../engine/invariants.ts");
  const proof=verifyGame?await import("../hero-execution/index.mjs"):undefined;
  const execution=proof?.executionCoverage();
  const map=verifyGame?await (await import("../capability-map/build.mjs")).buildMap():undefined;
  const identify=map&&shapeReader(map.effects);
  const seen=new Set(),capture=recorder(host,effectContract,identify),games=[];
  function play({scenario,seed,keys,choose=chooseBotAction},supplement){
    const domain=keys?"identity":scenario.training?"laboratory":"contest";
    const game=supplement??games.length;
    const session=supplement===undefined?capture.session():undefined;
    const run=session?.run??(fn=>fn());
    if(keys)execution?.start({scenario,seed,keys});
    const formation=scenario.training&&{captain:scenario.training.captain,seats:scenario.seats.map(s=>s.general.name)};
    const first=capture.report().paths.length;
    let match=run(()=>newMatch(scenario,seed));
    const start=match.state;
    checkState(start);
    // Same wire records as verify-pool, verify-trials and verify-contests.
    const history=!verifyGame?null:keys?{initial:project(start),moves:[]}:
      scenario.training?{initial:trialFrame(start),steps:[],initialOrder:start.initialOrder,
        initialMoves:start.transfers,initialCaps:scenario.seats.map(p=>p.maxHp)}:
        {mode:scenario.contest,initial:contestFrame(start),steps:[]};
    let cold;
    while(match.state.prompt){
      const g=match.state;
      assert(g.revision<3000,"Unterminated game "+game+" seed "+seed);
      const view=perspective(g,g.prompt.actor),action=choose(view);
      assert(view.actions.includes(action),"Decision outside the live menu in game "+game+" at "+g.revision);
      try{match=run(()=>submit(match,action))}
      catch(error){throw Error(JSON.stringify({game,seed,scenario:scenario.id,formation,revision:g.revision,action,tag:g.prompt.kind}),{cause:error})}
      const next=match.state;
      checkState(next);
      if(history){
        if(keys){
          const row={action:command(action),next:project(next)};
          execution.step({before:g,after:next,view,action,prior:history.moves.at(-1)?.next??history.initial,
            next:row.next,cmd:row.action});
          history.moves.push(row);
        }
        else history.steps.push({actor:action.actor,stamp:action.at,moves:next.transfers,
          next:scenario.training?trialFrame(next):contestFrame(next)});
      }
      if(cold===undefined&&next.prompt&&next.revision>=12&&next.stack.length>0){
        // An unobserved replay cannot count twice towards coverage.
        const text=encode(match),copy=restore(keys?heroScenarioById(scenario.id):scenario,text);
        assert.deepEqual(copy.state,next);
        assert.equal(encode(copy),text);
        session?.restore(copy);
        cold=next.revision;
        match=copy;
      }
    }
    assert(match.state.result!==null&&cold!==undefined,"Missing terminal state or restore "+seed);
    const versions=keys&&match.state.players.map(p=>p.general.versionKey);
    if(keys){
      assert.deepEqual(new Set(versions),new Set(keys),"The chosen versions changed");
      for(const k of versions)seen.add(k);
    }
    if(session){
      const continuity=session.finish();
      assert.equal(continuity.commands,match.state.revision);
      assert(continuity.restores===1&&continuity.restoredJobs>0);
      games.push({game,domain,scenario:scenario.id,formation,seed,versions,first,
        paths:capture.report().paths.length-first,moves:match.state.revision,cold,continuity});
    }
    if(verifyGame)verifyGame(seed,history,domain,game);
    if(keys)execution?.finish(match.state,cold);
  }
  for(let i=0;i<poolKeys.length;i+=5){
    const keys=Array.from({length:5},(_,slot)=>poolKeys[(i+slot)%poolKeys.length]);
    play({scenario:installedIdentity(keys),seed:41000+i,keys});
  }
  assert.deepEqual(seen,new Set(poolKeys));
  for(const fixture of otherFixtures())play(fixture);
  const distinct=new Set(games.map(g=>JSON.stringify([g.domain,g.scenario,g.seed,g.formation])));
  assert.equal(distinct.size,games.length,"Duplicate Effect fixture");
  // Extra holder witnesses do not change the shared Effect/TLC sample.
  let extra=games.length;
  if(proof)for(const fixture of proof.supplements())play(fixture,extra++);
  return {...capture.report(),games,versions:seen.size,host,contractFor:effectContract,map,identify,
    execution:execution?.report()};
}
