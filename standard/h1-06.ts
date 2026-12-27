// First-gate regression host. A controlled phase / hit, one private choice,
// then a scripted lethal hit with the test policy to pass rescue. No lobby.
import type {General} from "../engine/cards.ts";
import type {Game} from "../engine/model.ts";
import {damage} from "../engine/damage.ts";
import {resolveEffect} from "../engine/effects.ts";
import {answer} from "../engine/responses.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {emit} from "../engine/zones.ts";
import {bindStage,loadTrial,saveTrial,trialStamp,type TrialBinding} from "../engine/abilities/h1-06.ts";
import {mei,meiWindow,answerMei,lament} from "../engine/abilities/msgs-16303.ts";
import * as fire from "../engine/abilities/msgs-16311.ts";
import * as thunder from "../engine/abilities/msgs-16307.ts";
import {laboratory} from "./lab.ts";

const choices=[
  {...mei,name:"魅",gender:"女",skillId:"sk-16304"},
  {...fire.liang,name:"魉",gender:"女",skillId:"sk-16313"},
  {...thunder.wang,name:"魍",gender:"男",skillId:"sk-16308"}
] as const;
export type GateCase=Pick<TrialBinding,"matchId"|"mode"|"stage"|"revision"|"versionKey"> & {seed:number};
export type GateCommand={actor:number;skillId:string;cursor:number;choice:number|"lose"|null};

// Never bypass the rescue pipeline or decide an unknown prompt. Only the
// isolated no-rescue fixture supplies these passes, not a production policy.
function drain(g:Game,b:TrialBinding){
  while(g.prompt || g.stack.length){
    const q=g.prompt;
    if(q){
      if(q.kind!=="rescue")return false;
      g.prompt=null;
      answer(g,q,null);
      continue;
    }
    const step=g.stack.pop()!;
    if(step.kind==="phase" || step.kind==="phaseBody" || step.kind==="skip" ||
       step.kind==="start" || step.kind==="resume" || step.kind==="next" || step.kind==="extraTurn")return false;
    const before=g.sequence;
    resolveEffect(g,step);
    const e=g.events.at(-1);
    if(e?.type!=="death" || e.seq<=before || e.actor!==b.owner)continue;
    if(b.versionKey===mei.versionKey)lament(g,b,e.seq);
    if(b.versionKey===fire.liang.versionKey)fire.detonate(g,b,e.seq);
    if(b.versionKey===thunder.wang.versionKey)thunder.weeping(g,b,e.seq);
  }
  return true;
}

export function openGate(c:GateCase){
  const boss=choices.find(x=>x.versionKey===c.versionKey && x.mode===c.mode &&
    x.stage===c.stage && x.revision===c.revision);
  if(!boss || !Number.isSafeInteger(c.seed) || c.seed<0 || c.seed>0xffffffff)return;
  const b:TrialBinding={matchId:c.matchId,stage:1,mode:boss.mode,revision:c.revision,
    versionKey:c.versionKey,owner:0,cursor:0,scenarioRevision:"h1-06-gate-v1"};
  const table=laboratory(["张飞","赵云","黄盖"],{teams:[0,1,1]});
  const general:General={name:boss.name,gender:boss.gender,hp:boss.hp,faction:"群",skills:[]};
  const seats=[{general,team:0,maxHp:boss.hp},...table.seats.slice(1)];
  const g=createGame(sealScenario({...table,id:b.scenarioRevision+"/"+c.versionKey,seats}),c.seed);
  if(g.prompt?.kind!=="play" || !bindStage(g,b))return;
  g.prompt=null;
  g.stack=[];
  // Seeded hands are intact. Set just the dispatcher boundary under test.
  if(c.versionKey===mei.versionKey){
    damage(g,{kind:"damage",source:1,target:0,damage:1,nature:"normal",spread:false});
  }else{
    g.turn.phase=c.versionKey===fire.liang.versionKey?"end":"prepare";
    emit(g,{type:"phase",actor:0,phase:g.turn.phase});
  }
  const debt=meiWindow(g,b),ember=fire.spiritWindow(g,b),bolt=thunder.spiritWindow(g,b);
  if(!debt && !ember && !bolt)return;
  const actor=debt?debt.source:b.owner;
  const stamp=JSON.stringify(trialStamp(g,b));
  let closed=false;
  function menuFor(seat:number){
    if(closed || seat!==actor)return;
    const options=debt?[...debt.hearts,"lose" as const]:[1,2,null];
    return {actor,skillId:boss!.skillId,cursor:0,options};
  }
  function submit(d:GateCommand){
    const menu=menuFor(d.actor);
    if(!menu || d.cursor!==0 || d.skillId!==menu.skillId ||
      !menu.options.some(x=>x===d.choice) || JSON.stringify(trialStamp(g,b))!==stamp)return;
    const result=debt && d.choice!==null?answerMei(g,b,debt,d.actor,d.choice)
      :ember && d.choice!=="lose"?fire.answerSpirit(g,b,ember,d.actor,d.choice)
      :bolt && d.choice!=="lose"?thunder.answerSpirit(g,b,bolt,d.actor,d.choice):undefined;
    if(!result)return;
    closed=true;
    if(!drain(g,b))throw Error("Unexpected nested choice in first-gate fixture");
    const next={...b,cursor:1};
    const checkpoint=saveTrial(g,next,{result,game:g})!;
    damage(g,{kind:"damage",source:1,target:0,damage:g.players[0].hp,nature:"normal",spread:false});
    if(!drain(g,next) || g.players[0].life!=="dead")throw Error("Incomplete first-gate death");
    return {result,checkpoint,snapshot:saveTrial(g,next,{result,game:g})!,binding:next};
  }
  return {game:g,binding:b,menuFor,submit};
}

// Replay from a trusted seed and separate command. Both private checkpoints
// must agree, including RNG, hidden transfers, effect order and provenance.
export function replayGate(c:GateCase,d:GateCommand,checkpoint:string,snapshot:string){
  const gate=openGate(c),r=gate?.submit(d);
  if(!gate || !r || r.checkpoint!==checkpoint)return;
  return loadTrial(gate.game,r.binding,snapshot,data=>
    JSON.stringify(data)===JSON.stringify({result:r.result,game:gate.game})?
      {game:gate.game,binding:r.binding,result:r.result}:undefined);
}
