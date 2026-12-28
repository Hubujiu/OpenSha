// SPDX-License-Identifier: GPL-3.0-only
import type { Game } from "../model.ts";
import type { ActivationStage,Key,Signal,Operation } from "./language.ts";
import { sameKey } from "./core.ts";
import { emit } from "../zones.ts";
export type ActivationOp=Extract<Operation,{activationStage:unknown}>["activationStage"];
export type ActivationStep={readonly stage:ActivationStage;readonly key:Readonly<Key>;readonly skill:string;readonly target:number;
  readonly turn:number;readonly source:Readonly<Signal>;readonly used:boolean};
export type ActivationRecord=Omit<ActivationStep,"used">;
function sameSource(a:Signal,b:Signal){return a.point===b.point&&a.actor===b.actor&&a.target===b.target&&a.name===b.name&&a.family===b.family&&a.amount===b.amount&&a.card===b.card;}
export function activationStage(g:Game,e:Signal,k:Key,o:ActivationOp):Signal|null {
  const target=o.who==="owner"?k.owner:e.actor;
  if(!g.players[target]||!g.players[k.owner])throw Error("Invalid activation owner or target");
  const used=g.ruleMarks.some(x=>sameKey(x,k));
  const history=g.activationHistory??[],index=history.findIndex(x=>sameKey(x.key,k));
  const old=history[index];
  if(o.stage==="log"){
    if(used||index!==-1)throw Error("Duplicate activation log");
  }else if(!used||!old||old.stage!==(o.stage==="enter"?"log":"enter")||old.skill!==o.skill||old.target!==target||
    old.turn!==g.turn.number||!sameSource(old.source,e))throw Error("Invalid activation continuation");
  const key=Object.freeze({...k}),source=Object.freeze({...e});
  const record:ActivationRecord=Object.freeze({stage:o.stage,key,source,skill:o.skill,target,turn:g.turn.number});
  const step:ActivationStep=Object.freeze({...record,used});
  g.activationHistory=Object.freeze(index<0?[...history,record]:history.map((x,i)=>i===index?record:x));
  g.activationSteps=Object.freeze([...(g.activationSteps??[]),step]);
  if(o.stage==="log"){
    emit(g,{type:"skill",actor:k.owner,name:g.rules.labels.find(l=>l.id===k.id)?.title??o.skill,target,sourceSkill:o.skill,rule:k.id});
    return null;
  }
  return {point:o.stage==="enter"?"activationBegin":"activationEnd",actor:k.owner,target,name:o.skill,family:"",amount:k.id,card:null};
}
export function checkActivationState(g:Game){
  const history=g.activationHistory??[],steps=g.activationSteps??[];
  if(new Set(history.map(x=>x.key.owner+":"+x.key.id)).size!==history.length)throw Error("Duplicate activation state");
  for(const r of history){
    const rule=g.rules.rules.find(x=>x.id===r.key.id);
    const body=rule?.body;
    const log=body&&typeof body==="object"&&"ask" in body&&typeof body.ask.yes==="object"&&"seq" in body.ask.yes&&typeof body.ask.yes.seq.first==="object"&&"act" in body.ask.yes.seq.first?body.ask.yes.seq.first.act.effect:null;
    const who=log&&typeof log==="object"&&"activationStage" in log?log.activationStage.who:null;
    if(!g.players[r.key.owner]||!g.players[r.target]||!rule||typeof rule.bindTo!=="object"||!("skill" in rule.bindTo)||
      rule.bindTo.skill.name!==r.skill||r.turn!==g.turn.number||r.source.point!==rule.point||!who||
      r.target!==(who==="actor"?r.source.actor:r.key.owner)||!g.players[r.source.actor]||
      !["log","enter","finish"].includes(r.stage)||
      !g.ruleMarks.some(k=>sameKey(k,r.key))&&r.stage!=="log")throw Error("Invalid activation state");
  }
  const issued=g.journal.flatMap(x=>typeof x==="object"&&"step" in x&&"automatic" in x.step.label&&"execute" in x.step.label.automatic.note&&
    typeof x.step.label.automatic.note.execute.effect==="object"&&"activationStage" in x.step.label.automatic.note.execute.effect?
    [x.step.label.automatic.note.execute]:[]);
  if(issued.length!==steps.length)throw Error("Activation step count mismatch");
  for(let i=0;i<steps.length;i++){
    const s=steps[i],expected=issued[i];
    if(!sameKey(s.key,expected.key)||typeof expected.effect!=="object"||!("activationStage" in expected.effect)||
      expected.effect.activationStage.skill!==s.skill||expected.effect.activationStage.stage!==s.stage||
      s.target!==(expected.effect.activationStage.who==="actor"?s.source.actor:s.key.owner)||
      s.used!==(s.stage!=="log"))throw Error("Activation step mismatch");
  }
}
