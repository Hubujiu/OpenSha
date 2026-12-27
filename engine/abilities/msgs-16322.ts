import type {Game} from "../model.ts";
import {resolveEffect} from "../effects.ts";
import {discard} from "../movement.ts";
import {seatOrder} from "../rules.ts";
import {canTake} from "../ruleset/permissions.ts";
import {detach,emit,randomIndex} from "../zones.ts";
import {loadTrial,recordSkill,saveTrial,trialStamp} from "./h1-05.ts";
import type {TrialBinding} from "./h1-05.ts";
import {muted} from "./loadout.ts";

export const maMian={
  versionKey:"msgs-16322-classic",skillIds:["sk-16324","sk-16325","sk-16327"],
  mode:"驱鬼逐邪",stage:2,hp:6,maxHp:6,revision:36394,
} as const;

function active(g:Game,b:TrialBinding){
  const p=g.players[b.owner];
  return b.versionKey===maMian.versionKey && !!trialStamp(g,b) && g.result===null && !g.prompt &&
    p?.life==="alive" && !p.concealed && !muted(p);
}
function phase(g:Game,b:TrialBinding,name:"prepare"|"end"){
  const e=g.events[g.events.length-1];
  return g.turn.phase===name && g.turn.seat===b.owner && !g.turn.skipped.includes(name) &&
    e?.type==="phase" && e.actor===b.owner && e.phase===name &&
    e.turn===g.turn.number && e.seq===g.sequence;
}

// At the actual preparation entry, before judgement. One seeded draw over
// physical cards in this judgement zone, including a delayed conversion.
export function trickery(g:Game,b:TrialBinding,seq:number){
  if(!active(g,b) || seq!==g.sequence || !phase(g,b,"prepare"))return false;
  const p=g.players[b.owner];
  if(!p.delays.length || p.withheld==="诡计")return false;
  const {card}=p.delays[randomIndex(g,p.delays.length)];
  recordSkill(g,b,"sk-16324","base");
  discard(g,card,detach(g,p,card,true,"discard"));
  emit(g,{type:"discard",actor:b.owner,card});
  return true;
}

type Window={
  stamp:NonNullable<ReturnType<typeof trialStamp>>;depth:number;closed:boolean;
} & (
  {skillId:"sk-16325";source:number;amount:number;hand:boolean;equipment:number[]} |
  {skillId:"sk-16327";targets:number[]}
);

// Trusted hook immediately before a base afterDamage step, or on end-phase
// entry. Never open a second menu from a native reaction with the same title.
export function maWindow(g:Game,b:TrialBinding):Window|undefined{
  const stamp=trialStamp(g,b);
  if(!stamp || !active(g,b) || g.players[b.owner].pressure)return;
  const depth=g.stack.length,top=g.stack[depth-1],owner=g.players[b.owner];
  if(top?.kind==="afterDamage"){
    if(top.reaction || top.actor!==b.owner || top.source===null || top.amount<=0 ||
      owner.withheld==="反馈")return;
    const t=g.players[top.source];
    if(!t || t.life==="dead")return;
    const hand=t!==owner && t.hand.length>0 && canTake(g,b.owner,t.seat,true,null);
    const equipment=Object.values(t.equipment).filter(id=>canTake(g,b.owner,t.seat,true,id));
    if(hand || equipment.length)return {stamp,depth,closed:false,skillId:"sk-16325",
      source:t.seat,amount:top.amount,hand,equipment};
    return;
  }
  if(!phase(g,b,"end") || owner.withheld==="炼狱")return;
  const targets=seatOrder(g,b.owner).filter(i=>i!==b.owner && g.players[i].life==="alive");
  if(targets.length)return {stamp,depth,closed:false,skillId:"sk-16327",targets};
}

function validate(g:Game,b:TrialBinding,data:unknown){
  const w=maWindow(g,b);
  return w && JSON.stringify(w)===JSON.stringify(data)?w:undefined;
}
export function saveMa(g:Game,b:TrialBinding,w:Window){
  return saveTrial(g,b,validate(g,b,w));
}
export function restoreMa(g:Game,b:TrialBinding,raw:string){
  return loadTrial(g,b,raw,data=>validate(g,b,data));
}

// Only the host may supply w. Consume it and advance the private action cursor
// even on decline. An integer selects a public equipment ID, never a hand ID.
export function answerMa(g:Game,b:TrialBinding,w:Window,actor:number,choice:"decline"|"all"|"hand"|number){
  if(actor!==b.owner || w.closed || !validate(g,b,w))return;
  if(w.skillId==="sk-16325"){
    if(choice!=="decline" && !(choice==="hand" && w.hand) &&
       !(typeof choice==="number" && w.equipment.includes(choice)))return;
    const top=g.stack[g.stack.length-1];
    if(top?.kind!=="afterDamage")return;
    w.closed=true;
    // Consume and dispatch exactly one original damage step, not one per point.
    g.stack.pop();
    resolveEffect(g,top);
    if(choice==="decline")return "declined";
    recordSkill(g,b,w.skillId,"base");
    resolveEffect(g,{kind:"take",actor,target:w.source,obtain:true,card:choice==="hand"?null:choice});
    return "obtained";
  }
  if(choice!=="decline" && choice!=="all")return;
  w.closed=true;
  if(choice==="decline")return "declined";
  recordSkill(g,b,w.skillId,"base");
  // Reverse for the LIFO scheduler. Allies are targets too. Do not coalesce
  // direct hits with elemental propagation or bypass the rescue windows.
  for(const target of w.targets.slice().reverse())
    g.stack.push({kind:"damage",source:actor,target,damage:1,nature:"fire",spread:true});
  return "fire";
}
