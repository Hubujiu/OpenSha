// Deterministic isolated encounters for I and I2. Scripted phase boundaries
// and ordinary physical cards; never install these fixtures in the lobby.
import type {General} from "../engine/cards.ts";
import type {Game} from "../engine/model.ts";
import {createGame} from "../engine/game.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {damage} from "../engine/damage.ts";
import {resolveEffect} from "../engine/effects.ts";
import {answer} from "../engine/responses.ts";
import {commit} from "../engine/use.ts";
import {emit,equip} from "../engine/zones.ts";
import {deck,delay,move,processCard} from "../engine/movement.ts";
import {bindStage,stagePlays,saveTrial,type TrialBinding} from "../engine/abilities/h1-07.ts";
import {chi,spiritWindow,answerSpirit,landslide} from "../engine/abilities/msgs-16298.ts";
import {heiWuChang,heiWindow,answerHei,trickery} from "../engine/abilities/msgs-16332.ts";
import {jieYanYan,startYan,yanWindow,answerYan} from "../engine/abilities/msgs-16945.ts";
import {laboratory} from "./lab.ts";

export type Encounter=Pick<TrialBinding,"matchId"|"mode"|"stage"|"versionKey"|"revision"> &
  {seed:number;faction:"群"|"蜀"};
export type Decision={actor:number;cursor:number;skillId:string;choice:number|number[]|null};
const roster=[{...chi,name:"魑"},{...heiWuChang,name:"黑无常"},{...jieYanYan,name:"界严颜"}];

function step(g:Game,b:TrialBinding){
  const q=g.prompt;
  if(q){
    if(q.kind!=="rescue")return false;
    g.prompt=null;
    answer(g,q,null); // only the scripted landslide test declines rescue
    return true;
  }
  const e=g.stack.pop();
  if(!e || e.kind==="phase" || e.kind==="phaseBody" || e.kind==="skip" || e.kind==="start" ||
    e.kind==="resume" || e.kind==="next" || e.kind==="extraTurn")return false;
  const seq=g.sequence;
  resolveEffect(g,e);
  if(g.sequence!==seq && g.events.at(-1)?.type==="death" && b.versionKey===chi.versionKey)
    landslide(g,b,g.sequence);
  return true;
}
function drain(g:Game,b:TrialBinding){
  while(g.prompt || g.stack.length)if(!step(g,b))return false;
  return true;
}

export function table07(c:Encounter){
  const row=roster.find(x=>x.versionKey===c.versionKey && x.mode===c.mode &&
    x.stage===c.stage && x.revision===c.revision);
  if(!row || !(c.faction==="群" || (row.stage===0 && c.faction==="蜀")) ||
    !Number.isSafeInteger(c.seed) || c.seed<0 || c.seed>0xffffffff)return;
  const owner=row.stage===0 && c.faction==="群"?1:0;
  const b:TrialBinding={mode:row.mode,versionKey:row.versionKey,stage:row.stage,revision:row.revision,
    owner,matchId:c.matchId,cursor:0,scenarioRevision:"h1-07-v1"};
  const base=laboratory(["张飞","赵云","黄盖"],{teams:[0,1,1]});
  const general:General={name:row.name,faction:c.faction,gender:"男",skills:[],hp:row.hp};
  const seats=base.seats.map((s,i)=>i===owner?{...s,general,maxHp:row.hp}:s);
  const id=[b.scenarioRevision,b.stage,b.versionKey,b.revision,c.faction].join("/");
  const g=createGame(sealScenario({...base,seats,id}),c.seed);
  if(g.prompt?.kind!=="play" || !bindStage(g,b))return;
  return {g,b};
}

// Recreate from the host-controlled spec and choices. Any invalid command
// discards this local proposal without changing the saved history.
export function run07(c:Encounter,commands:readonly Decision[]){
  const table=table07(c);
  if(!table || !commands.length || commands.length>2)return;
  const {g,b}=table,first=commands[0];
  if(first.actor!==b.owner || first.cursor!==0)return;
  const checkpoints:string[]=[];
  function checkpoint(){
    const raw=saveTrial(g,{...b,cursor:checkpoints.length+1},g);
    if(!raw)throw Error("Lost trial binding");
    checkpoints.push(raw);
  }
  if(c.versionKey===jieYanYan.versionKey){
    if(commands.length!==1 || first.skillId!=="sk-16950" || !startYan(g,b))return;
    const slash=stagePlays(g,b,0).find(a=>a.target===1 && !a.as && g.scenario.cards[a.card].name==="杀");
    if(!slash)return; // never manufacture a card for a seed
    g.prompt=null;
    commit(g,slash);
    let w=yanWindow(g,b);
    while(!w && step(g,b))w=yanWindow(g,b);
    if(!w || w.momentumPending || Array.isArray(first.choice))return;
    const result=answerYan(g,b,w,b.owner,first.choice??"pass");
    if(!result || result==="momentum-pending")return;
    checkpoint(); // preserve the in-flight Slash for the ordinary dispatcher
  }else{
    g.prompt=null;
    g.stack=[];
    g.turn.phase="end";
    if(c.versionKey===chi.versionKey){
      if(commands.length!==1 || first.skillId!=="sk-16300" || Array.isArray(first.choice))return;
      for(const p of g.players.slice(1)){
        const i=g.drawPile.findIndex(id=>g.scenario.cards[id].effect.kind==="equipment");
        if(i<0)return;
        const [id]=g.drawPile.splice(i,1),e=g.scenario.cards[id].effect;
        if(e.kind!=="equipment")return;
        processCard(g,id,deck);
        equip(g,p,e.slot,id);
      }
      emit(g,{type:"phase",phase:"end",actor:0});
      const w=spiritWindow(g,b);
      if(!w || !answerSpirit(g,b,w,0,first.choice) || !drain(g,b))return;
      checkpoint();
      damage(g,{kind:"damage",source:1,target:0,damage:5,nature:"normal",spread:false});
      if(!drain(g,b) || g.players[0].life!=="dead")return;
      checkpoint();
    }else{
      if(first.skillId!=="sk-16336" || typeof first.choice==="number")return;
      g.players[0].hp=8;
      for(const name of ["乐不思蜀","兵粮寸断"]){
        const i=g.drawPile.findIndex(id=>g.scenario.cards[id].name===name);
        if(i<0)return;
        const [card]=g.drawPile.splice(i,1);
        move(g,card,deck,delay(0));
        g.players[0].delays.push({card,source:1});
      }
      emit(g,{type:"phase",phase:"end",actor:0});
      const w=heiWindow(g,b);
      if(!w || !answerHei(g,b,w,0,first.choice) || !drain(g,b))return;
      checkpoint();
      // Next preparation boundary, omitting intervening seats in this fixture.
      const next={...b,cursor:1};
      g.turn.number+=g.players.length;
      g.turn.round++;
      g.turn.phase="prepare";
      emit(g,{type:"phase",phase:"prepare",actor:0});
      if(!trickery(g,next,g.sequence))return;
      const pick=heiWindow(g,next),d=commands[1];
      if(pick){
        if(!d || d.actor!==0 || d.cursor!==1 || d.skillId!=="sk-16341" || typeof d.choice==="number" ||
          !answerHei(g,next,pick,0,d.choice) || !drain(g,next))return;
      }else if(d)return;
      checkpoint();
    }
  }
  return {game:g,checkpoints};
}

export function replay07(c:Encounter,commands:readonly Decision[],saved:readonly string[]){
  const result=run07(c,commands);
  if(result && JSON.stringify(result.checkpoints)===JSON.stringify(saved))return result.game;
}
