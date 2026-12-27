// Explicitly imported headless fixture. One decision boundary after a seeded
// deal, never a lobby entry, campaign, network prompt or legacy save reader.
import type {General} from "../engine/cards.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {emit} from "../engine/zones.ts";
import {bindStage,saveTrial,loadTrial,type TrialBinding} from "../engine/abilities/h1-05.ts";
import {baiWuChang,baiLevy,offerRequisition,answerRequisition} from "../engine/abilities/msgs-16328.ts";
import {luoSha,commandBeasts} from "../engine/abilities/msgs-16351.ts";
import {maMian,maWindow,answerMa} from "../engine/abilities/msgs-16322.ts";
import {laboratory} from "./lab.ts";

const choices=[
  {...baiWuChang,name:"白无常",gender:"男",skillId:"sk-16329"},
  {...luoSha,name:"罗刹",gender:"女",skillId:"sk-16353"},
  {...maMian,name:"马面",gender:"男",skillId:"sk-16327"}
] as const;

export type StageCase=Pick<TrialBinding,"matchId"|"mode"|"stage"|"revision"|"versionKey"> & {seed:number};
type Decision={owner:number;skillId:string;cursor:number;accept:boolean};

export function stageCase(c:StageCase){
  const boss=choices.find(x=>x.versionKey===c.versionKey && x.mode===c.mode &&
    x.stage===c.stage && x.revision===c.revision);
  if(!boss || !Number.isSafeInteger(c.seed) || c.seed<0 || c.seed>0xffffffff)return;
  const scenarioRevision="h1-05-window-v1";
  const b:TrialBinding={matchId:c.matchId,stage:c.stage,mode:c.mode,revision:c.revision,
    versionKey:c.versionKey,owner:0,cursor:0,scenarioRevision};
  const table=laboratory(["张飞","赵云","黄盖"],{teams:[0,1,1]});
  // No native skills on this actor. Especially do not activate 司马懿's 反馈.
  const general:General={name:boss.name,gender:boss.gender,hp:boss.hp,faction:"群",skills:[]};
  const seats=[{general,team:0,maxHp:boss.hp},...table.seats.slice(1)];
  const g=createGame(sealScenario({...table,id:scenarioRevision+"/"+c.versionKey,seats}),c.seed);
  if(g.prompt?.kind!=="play" || g.turn.seat!==0 || !bindStage(g,b))return;
  // This test controls only the timing window. Keep the shuffled hands and deck.
  g.prompt=null;
  g.stack=[];
  g.turn.phase=boss.versionKey===luoSha.versionKey?"play":"end";
  emit(g,{type:"phase",actor:0,phase:g.turn.phase});
  const levy=boss.versionKey===baiWuChang.versionKey?baiLevy(g,b,g.sequence):undefined;
  const offer=levy?offerRequisition(g,b,levy):undefined;
  const fire=boss.versionKey===maMian.versionKey?maWindow(g,b):undefined;
  if(!offer && !fire && boss.versionKey!==luoSha.versionKey)return;
  const menu={owner:0,skillId:boss.skillId,cursor:0};
  const seq=g.sequence;
  let closed=false;
  function submit(d:Decision){
    if(closed || d.owner!==0 || d.skillId!==menu.skillId || d.cursor!==0 ||
       typeof d.accept!=="boolean" || g.sequence!==seq)return;
    const outcome=offer?answerRequisition(g,b,offer,0,seq,d.accept)
      :fire?answerMa(g,b,fire,0,d.accept?"all":"decline")
      :commandBeasts(g,b,seq,d.accept);
    if(!outcome)return;
    closed=true;
    const next={...b,cursor:1};
    return {outcome,binding:next,snapshot:saveTrial(g,next,{outcome,game:g})};
  }
  return {game:g,binding:b,menu:{...menu},submit};
}

// Do not deserialize a saved game as authority. Replay the trusted command,
// including declines, and compare with the private checkpoint before resuming.
export function replayStage(c:StageCase,d:Decision,raw:string){
  const trial=stageCase(c),result=trial?.submit(d);
  if(!trial || !result)return;
  return loadTrial(trial.game,result.binding,raw,x=>
    JSON.stringify(x)===JSON.stringify({outcome:result.outcome,game:trial.game})?
      {game:trial.game,binding:result.binding,outcome:result.outcome}:undefined);
}
