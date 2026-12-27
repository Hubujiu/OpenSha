import {test,expect} from "nsh/test";
import {bench} from "./lab.ts";
import {createGame} from "../engine/game.ts";
import {identity} from "../standard/identity.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {bindStage,ghostTarget,h1Trials,recordSkill,stagePlays,trialStamp,verifiedPlay} from "../engine/abilities/h1-07.ts";

test("H1 07 rejects identity, rebinding, old stage skills and same-title foreign origins",()=>{
  const regular=createGame(identity(),41);
  for(const row of h1Trials.slice(0,2)){
    const b={...row,owner:1,matchId:"trial",scenarioRevision:"s1",cursor:0};
    const g=bench(["张飞","赵云","黄盖"]);
    expect(bindStage(regular,b)).toBe(false);
    expect(bindStage(g,{...b,stage:2})).toBe(false);
    expect(bindStage(g,{...b,mode:"身份"})).toBe(false);
    expect(bindStage(g,b)).toBe(true);
    expect(bindStage(g,b)).toBe(false);
    const seq=g.sequence;
    for(const other of h1Trials)if(other!==row){
      expect(trialStamp(g,{...b,...other})).toBe(undefined);
      expect(recordSkill(g,b,other.skills[0][0],"base")).toBe(false);
    }
    expect(recordSkill(g,b,"sk-16324","base")).toBe(false);
    expect(g.sequence).toBe(seq);
    expect("h1Stage07" in perspective(g,2)).toBe(false);
  }
});

test("H1 07 鬼魅 blocks real delay targets and conversion at menu and commit, no private announcement",()=>{
  for(const row of h1Trials.slice(0,2)){
    const b={...row,owner:1,matchId:"trial",scenarioRevision:"s1",cursor:0};
    const g=bench(["张飞","赵云","黄盖"],[["乐不思蜀","杀"]]);
    if(row.stage!==1){
      expect(bindStage(g,b)).toBe(true);
      expect(stagePlays(g,b,0).some(a=>a.card===g.players[0].hand[0] && a.target===1)).toBe(true);
      continue;
    }
    const [delay,slash]=g.players[0].hand;
    const play=legalActions(g).find(a=>a.type==="play" && a.card===delay && a.target===1)!;
    expect(play.type).toBe("play");
    expect(bindStage(g,b)).toBe(true);
    const before=JSON.stringify(g);
    expect(verifiedPlay(g,b,0,play)).toBe(undefined);
    expect(stagePlays(g,b,2).length).toBe(0);
    const next=stagePlays(g,b,0).find(a=>a.card===delay && a.target===2)!;
    expect(verifiedPlay(g,b,0,next)?.target).toBe(2);
    expect(verifiedPlay(g,b,0,{...next,at:-1})).toBe(undefined);
    expect(stagePlays(g,b,0).some(a=>a.card===slash && a.target===1)).toBe(true);
    const u={actor:0,target:2,card:slash,as:"兵粮寸断"};
    expect(ghostTarget(g,b,u,1)?.skillId).toBe(row.skills[0][0]);
    expect(ghostTarget(g,b,{...u,card:delay,as:"杀"},1)?.allowed).toBe(true);
    expect(ghostTarget(g,b,{...u,as:"unknown"},1)).toBe(undefined);
    expect(JSON.stringify(g)).toBe(before);
    g.players[1].silenced=true;
    expect(verifiedPlay(g,b,0,play)?.target).toBe(1);
  }
});
