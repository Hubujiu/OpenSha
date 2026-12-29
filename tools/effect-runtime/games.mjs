import assert from "node:assert/strict";
import {recorder} from "./record.mjs";
import {loadObservedHost} from "./observe.mjs";

export async function captureGames(verifyGame){
  const host=await loadObservedHost();
  const {newMatch,submit,encode,restore}=host.matches;
  const {effectContract}=await import("../../engine/atomic/effect-contracts.ts");
  const {poolKeys}=await import("../../content/identity-pool.ts");
  const {unifiedIdentity,heroScenarioById}=await import("../../standard/unified-identity.ts");
  const {chooseBotAction}=await import("../../engine/bot.ts");
  const {perspective}=await import("../../engine/view.ts");
  const {command,project}=await import("../../engine/kernel.ts");
  const {checkState}=await import("../../engine/invariants.ts");
  const seen=new Set(),capture=recorder(host,effectContract),games=[];
  const play=(keys,seed)=>{
    const scenario=unifiedIdentity(keys);
    let match=capture.play(()=>newMatch(scenario,seed));
    const first=capture.report().paths.length;
    const history=verifyGame?{initial:project(match.state),moves:[]}:null;
    let cold;
    while(match.state.prompt){
      const g=match.state;
      assert(g.revision<3000,"Unterminated game "+seed);
      const action=chooseBotAction(perspective(g,g.prompt.actor));
      try{match=capture.play(()=>submit(match,action))}
      catch(error){throw Error(JSON.stringify({seed,keys,revision:g.revision,action,tag:g.prompt.kind}),{cause:error})}
      if(history)history.moves.push({action:command(action),next:project(match.state)});
      if(cold===undefined&&match.state.prompt&&match.state.revision>=12&&match.state.stack.length>0){
        // Re-execute the command stream without capture. A recovered
        // definition and the next submitted command must work unmodified.
        const text=encode(match),copy=restore(heroScenarioById(scenario.id),text);
        assert.deepEqual(copy.state,match.state);
        assert.equal(encode(copy),text);
        cold=match.state.revision;
        match=copy;
      }
    }
    assert(match.state.result&&cold!==undefined,"Missing terminal state or restore "+seed);
    checkState(match.state);
    const versions=match.state.players.map(p=>p.general.versionKey);
    assert.deepEqual(new Set(versions),new Set(keys),"The chosen versions changed");
    for(const k of versions)seen.add(k);
    games.push({seed,versions,first,paths:capture.report().paths.length-first,moves:match.state.revision,cold});
    if(verifyGame)verifyGame(seed,history);
  };
  // Five available profiles force complete coverage via the usual draft.
  // Swapping two equal payloads still changes the observed occurrence IDs.
  for(let i=0;i<poolKeys.length;i+=5)
    play(Array.from({length:5},(_,slot)=>poolKeys[(i+slot)%poolKeys.length]),41000+i);
  assert.deepEqual(seen,new Set(poolKeys));
  return {...capture.report(),games,versions:seen.size,host,contractFor:effectContract};
}
