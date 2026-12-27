import type {DamageEffect,Game,Use} from "../model.ts";
import {resolveEffect} from "../effects.ts";
import {seatOrder} from "../rules.ts";
import {canTake} from "../ruleset/permissions.ts";
import {def,draw} from "../zones.ts";
import {muted} from "./loadout.ts";
import {loadTrial,recordSkill,saveTrial,trialStamp} from "./h1-05.ts";
import type {TrialBinding} from "./h1-05.ts";

export const baiWuChang={
  versionKey:"msgs-16328-classic",skillIds:["sk-16319","sk-16329","sk-16331"],
  mode:"驱鬼逐邪",stage:3,hp:9,maxHp:9,revision:36403,
} as const;

function ready(g:Game,b:TrialBinding){
  if(!trialStamp(g,b) || b.versionKey!==baiWuChang.versionKey || g.result!==null)return false;
  const p=g.players[b.owner];
  return p.life==="alive" && !p.concealed && !muted(p);
}
function ending(g:Game,b:TrialBinding){
  return ready(g,b) && !g.prompt && g.turn.seat===b.owner && g.turn.phase==="end";
}

type Levy={phaseSeq:number;turn:number;depth:number};
type Requisition={stamp:string;levy:Levy;closed:boolean};

// Compulsory, once on the committed phase event. The host drains draw
// reactions before offering the independent, optional second skill.
export function baiLevy(g:Game,b:TrialBinding,seq:number):Levy|undefined{
  const e=g.events[g.events.length-1];
  if(!ending(g,b) || seq!==g.sequence || e?.seq!==seq || e.type!=="phase" ||
     e.phase!=="end" || e.actor!==b.owner || e.turn!==g.turn.number)return;
  const levy={phaseSeq:seq,turn:g.turn.number,depth:g.stack.length};
  recordSkill(g,b,"sk-16319","base");
  draw(g,g.players[b.owner],2);
  return levy;
}

function victims(g:Game,owner:number){
  return seatOrder(g,owner+1).filter(i=>i!==owner && g.players[i].life==="alive" &&
    g.players[i].hand.length && canTake(g,owner,i,true,null));
}

// A matching skill title alone cannot identify this version's 暴敛.
function validLevy(g:Game,b:TrialBinding,phaseSeq:number){
  const at=g.events.findIndex(e=>e.seq===phaseSeq);
  if(at<0)return false;
  const phase=g.events[at],skill=g.events[at+1];
  if(phase.type!=="phase" || phase.actor!==b.owner || phase.phase!=="end" || phase.turn!==g.turn.number ||
    skill?.type!=="skill" || skill.seq!==phaseSeq+1 || skill.turn!==phase.turn ||
    skill.name!=="暴敛" || skill.actor!==b.owner || !("origin" in skill))return false;
  const o=skill.origin;
  if(!o || typeof o!=="object" || !("versionKey" in o) || o.versionKey!==b.versionKey ||
    !("skillId" in o) || o.skillId!=="sk-16319" || !("sourceId" in o) || o.sourceId!=="printed" ||
    !("branchId" in o) || o.branchId!=="base")return false;
  const tail=g.events.slice(at+2);
  return tail.some(e=>e.type==="draw" && e.actor===b.owner && e.amount<=2 && e.amount>=0) &&
    !tail.some(e=>e.type==="phase" || e.type==="turn" || e.type==="skip" ||
      (e.type==="skill" && e.actor===b.owner && e.name==="强征"));
}

// One private yes/no window. No target list, random selection or hand data is
// exposed. The host consumes the Levy continuation even if no window is offered.
export function offerRequisition(g:Game,b:TrialBinding,levy:Levy):Requisition|undefined{
  if(!ending(g,b) || g.players[b.owner].pressure || levy.turn!==g.turn.number ||
    levy.depth!==g.stack.length || !validLevy(g,b,levy.phaseSeq) || !victims(g,b.owner).length)return;
  return {stamp:JSON.stringify(trialStamp(g,b)),levy:{phaseSeq:levy.phaseSeq,turn:levy.turn,depth:levy.depth},closed:false};
}

function rebuild(g:Game,b:TrialBinding,state:unknown){
  if(!state || typeof state!=="object" || !("levy" in state) || !state.levy ||
    typeof state.levy!=="object" || !("phaseSeq" in state.levy) || typeof state.levy.phaseSeq!=="number")return;
  const expected=offerRequisition(g,b,{phaseSeq:state.levy.phaseSeq,turn:g.turn.number,depth:g.stack.length});
  if(expected && JSON.stringify(expected)===JSON.stringify(state))return expected;
}

export function saveRequisition(g:Game,b:TrialBinding,w:Requisition){
  if(!ready(g,b))return;
  return saveTrial(g,b,rebuild(g,b,w));
}
export function restoreRequisition(g:Game,b:TrialBinding,raw:string){
  if(!ready(g,b))return;
  return loadTrial(g,b,raw,state=>rebuild(g,b,state));
}

// Host advances the private action cursor on either answer. No voice or RNG
// consumption on decline. Native take uses seeded randomIndex and a blind log.
export function answerRequisition(g:Game,b:TrialBinding,w:Requisition,seat:number,seq:number,accept:boolean){
  if(!ready(g,b) || seat!==b.owner || seq!==g.sequence || typeof accept!=="boolean" || !rebuild(g,b,w))return;
  w.closed=true;
  if(!accept)return "declined";
  const seats=victims(g,b.owner);
  recordSkill(g,b,"sk-16329","base");
  for(const target of seats){
    resolveEffect(g,{kind:"take",actor:b.owner,target,card:null,obtain:true});
  }
  return "taken";
}

// The dispatcher supplies the actual resolved target Use and its direct hit
// (weapons.hit), never a guessed source based on the physical card's name.
// Converted/virtual and elemental Slashes qualify. Spread is not a new use.
export function drunkenSlash(g:Game,b:TrialBinding,seq:number,u:Use,d:DamageEffect){
  if(!ready(g,b) || g.sequence!==seq || u.actor!==b.owner || d.source!==b.owner ||
    u.target!==d.target || g.players[d.target]?.life!=="alive" || d.target===b.owner ||
    !d.slash || d.propagated || d.invasion || d.damage<=0 || !Number.isSafeInteger(d.damage) ||
    d.card!==u.card || !g.scenario.cards[u.card] ||
    JSON.stringify(d.materials??[d.card])!==JSON.stringify(u.materials??[u.card]))return false;
  if(u.as && !g.scenario.cards.some(c=>c.name===u.as))return false;
  const e=def(g,u).effect;
  if(e.kind!=="attack" || e.aim!=="other")return false;
  recordSkill(g,b,"sk-16331","base");
  d.damage++;
  return true;
}
