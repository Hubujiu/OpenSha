import {expect,test} from "nsh/test";
import {createGame} from "../engine/game.ts";
import {perspective} from "../engine/view.ts";
import {identity} from "../standard/identity.ts";
import {stageCase,replayStage} from "../standard/h1-05.ts";
import {bindStage,h1Trials,recordSkill,trialStamp} from "../engine/abilities/h1-05.ts";

test("H1 05 rejects identity, same-stage replacement, wrong stage, prior homonyms and hidden origins",()=>{
  const g=createGame(identity(),41);
  for(const r of h1Trials){
    const c={...r,matchId:"case",seed:41};
    expect(stageCase({...c,mode:"身份"})).toBe(undefined);
    expect(stageCase({...c,stage:r.stage===3?2:3})).toBe(undefined);
    expect(stageCase({...c,revision:0})).toBe(undefined);
    const {game,binding:b}=stageCase(c)!;
    expect(bindStage(g,b)).toBe(false);
    expect(bindStage(game,b)).toBe(false);
    const seq=game.sequence;
    for(const other of h1Trials){
      if(other!==r)expect(trialStamp(game,{...b,...other})).toBe(undefined);
    }
    for(const stale of ["sk-16318","sk-16344","sk-16350"]){
      expect(recordSkill(game,b,stale,"base")).toBe(false);
    }
    expect(trialStamp(game,{...b,owner:1})).toBe(undefined);
    game.players[0].concealed=true;
    expect(recordSkill(game,b,r.skills[0][0],"base")).toBe(false);
    expect(game.sequence).toBe(seq);
    expect("h1Stage05" in perspective(game,1)).toBe(false);
  }
});

test("H1 05 seeded windows preserve ownership, cancel once, reject stale and replay both outcomes",()=>{
  for(const [i,r] of h1Trials.entries())for(const seed of [0,41,4294967295])for(const accept of [false,true]){
    const c={...r,matchId:"case",seed};
    const {game,menu,submit}=stageCase(c)!;
    expect(game.players[0].maxHp).toBe([9,12,6][i]);
    expect(game.players[0].general?.gender).toBe(i===1?"女":"男");
    expect(game.players[0].general?.skills.length).toBe(0);
    const before=JSON.stringify(game),d={...menu,accept};
    expect(submit({...d,owner:2})).toBe(undefined);
    expect(submit({...d,cursor:1})).toBe(undefined);
    expect(submit({...d,skillId:"sk-16344"})).toBe(undefined);
    expect(JSON.stringify(game)).toBe(before);
    const result=submit(d)!;
    expect(result.outcome).toBe(accept?["taken","play","fire"][i]:"declined");
    expect(result.binding.cursor).toBe(1);
    expect(submit(d)).toBe(undefined);
    if(!accept)expect(JSON.stringify(game)).toBe(before);
    const raw=result.snapshot!;
    expect(JSON.stringify(replayStage(c,d,raw)?.game)).toBe(JSON.stringify(game));
    expect(replayStage({...c,seed:seed===0?1:0},d,raw)).toBe(undefined);
    expect(replayStage({...c,matchId:"other"},d,raw)).toBe(undefined);
    expect(replayStage(c,{...d,accept:!accept},raw)).toBe(undefined);
    const forged=JSON.parse(raw);
    forged.state.game.rng++;
    expect(replayStage(c,d,JSON.stringify(forged))).toBe(undefined);
  }
});
