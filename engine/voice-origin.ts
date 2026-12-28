import type { Game, Player, Result } from "./model.ts";

// Presentation metadata only. Do not use it to change rules or infer private choices.
export type LifecycleVoiceOrigin = Readonly<{
  actor:number;versionKey:string;kind:"intro"|"death"|"win"|"loss"|"draw";
  sourceId:"hero";branchId:"base";
}>;
export function voiceMode(s:Game["scenario"]){
  return !!s.identity && s.id.startsWith("identity-pilot-") ||
    s.contest==="pairs" && s.id.startsWith("contest-pairs-pilot-") &&
    "ranked" in s && typeof s.ranked==="object" && s.ranked!==null;
}
function origin(p:Player,kind:LifecycleVoiceOrigin["kind"]):LifecycleVoiceOrigin|undefined{
  const versionKey=p.general?.versionKey;
  if(p.concealed || p.partner || !versionKey || !/^msgs-[1-9][0-9]*-[a-z0-9][a-z0-9-]*$/.test(versionKey))return;
  return {actor:p.seat,versionKey,kind,sourceId:"hero",branchId:"base"};
}
export function openingVoices(g:Game){
  // Only the final *committed* selection opens the table; no earlier draft identity leaves the engine.
  return voiceMode(g.scenario) && g.draft?.order.length===1 ?
    g.players.flatMap(p=>{const item=origin(p,"intro");return item?[item]:[]}) : [];
}
export function deathVoices(g:Game,p:Player){
  const item=voiceMode(g.scenario) && p.life==="dead" ? origin(p,"death") : undefined;
  return item?[item]:[];
}
export function resultVoices(g:Game,result:Result,winners:readonly number[]){
  if(g.scenario.ranked && result==="draw")return [];
  return voiceMode(g.scenario) && g.result===result ?
    g.players.flatMap(p=>{const item=origin(p,result==="draw"?"draw":winners.includes(p.seat)?"win":"loss");return item?[item]:[]}) : [];
}
