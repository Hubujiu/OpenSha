import type { Effect } from "../model.ts";
import type { Key, Operation, Signal, View } from "../ruleset/language.ts";
import { resolve } from "../ruleset/core.ts";
import { capabilityFor } from "./registry.ts";

export type AtomicPlan = {kind:"signal";event:Signal} | {kind:"mark";key:Key} |
  {kind:"effects";steps:Effect[]};

export function lowerOperation(view:View,event:Signal,key:Key,operation:Operation,title:string):AtomicPlan {
  capabilityFor(operation);
  if (operation==="announce") return {kind:"effects",steps:[{kind:"logSkill",actor:key.owner,name:title}]};
  if ("signal" in operation) return {kind:"signal",event:{...event,
    point:`signal/${operation.signal.name}`,actor:key.owner}};
  if ("mark" in operation) return {kind:"mark",key:{owner:key.owner,id:operation.mark.n}};
  const who=Object.values(operation)[0].who;
  const target=resolve(view,event,key,who);
  if (target===null || !view.people[target]?.alive) return {kind:"effects",steps:[]};
  let effect:Effect|undefined;
  if ("draw" in operation) effect={kind:"draw",actor:target,count:operation.draw.n};
  else if ("heal" in operation) effect={kind:"heal",actor:target,amount:operation.heal.n};
  else if ("damage" in operation) effect={kind:"damage",source:key.owner,target,
    damage:operation.damage.n,nature:operation.damage.element,spread:true};
  else if ("loseHp" in operation) effect={kind:"loseHp",target,amount:operation.loseHp.n};
  else if ("loseMaxHp" in operation) effect={kind:"loseMaxHp",target,amount:operation.loseMaxHp.n};
  else if ("extraTurn" in operation) {
    if (!view.extra) effect={kind:"extraTurn",target};
  } else if ("takeJudgement" in operation && event.point==="判定牌生效后" &&
      event.card!==null && view.processing.includes(event.card)) effect={kind:"gain",actor:target,card:event.card};
  return {kind:"effects",steps:effect?[effect]:[]};
}
