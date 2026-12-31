import {expect,test} from "nsh/test";
import {newMatch,submit,chooseBotAction,perspective,encode,restoreAsync} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {judgmentMatches} from "../engine/atomic/judgment-check.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

test("[sk-3339] Chen ordinary AI game preserves the unused family after recasting",async()=>{
  const version="msgs-3338-classic",mark=version+"/sk-3339/锦囊",mode=pilotIdentity(5,version);
  let match=newMatch(mode,1),freshRecasts=0;
  while(match.state.prompt&&match.moves.length<4000){
    const view=perspective(match.state,match.state.prompt.actor);
    let action=chooseBotAction(view);
    if(match.state.draft&&view.viewer===0){
      const index=view.candidates.findIndex(h=>h.versionKey===version);
      expect(index>=0).toBe(true);action=view.actions[index];
    }
    const before=project(match.state);
    match=submit(match,action);
    if(match.moves.length%32===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
    if(action.type!=="recast"||action.actor!==0||before.flags.includes(mark))continue;
    const next=project(match.state),cmd=command(action);
    expect(next.flags.includes(mark)).toBe(false);
    const wrong:typeof next=JSON.parse(JSON.stringify(next));
    wrong.flags.push(mark);
    expect(judgmentMatches(before,wrong,cmd)).toBe(false);
    expect(()=>certify(before,wrong,cmd)).toThrow();
    const other=before.people[0].hand.find(id=>id!==action.card)!;
    expect(other===undefined).toBe(false);
    const discarded:typeof next=JSON.parse(JSON.stringify(next));
    discarded.transfers.push({id:other,src:3,dst:1,bottom:false});
    expect(judgmentMatches(before,discarded,cmd)).toBe(false);
    freshRecasts++;
  }
  expect(freshRecasts>0).toBe(true);
  expect(match.state.result===null).toBe(false);
  expect((await restoreAsync(mode,encode(match))).state).toEqual(match.state);
});
