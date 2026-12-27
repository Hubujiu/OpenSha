// Private test adapters for H1 batch 06. No registration or default mode.
import {legalActions,sameAction} from "../rules.ts";
import type {Action} from "../model.ts";
import {muted} from "./loadout.ts";
import type {Game,Use} from "../model.ts";
import {emit} from "../zones.ts";

export const h1Trials=[
  {versionKey:"msgs-16303-classic",revision:36387,mode:"驱鬼逐邪",stage:1,skills:[
    ["sk-16295","鬼魅",["base"]],["sk-16304","恩怨",["heal","give","lose"]],["sk-16306","悲鸣",["base"]]
  ]},
  {versionKey:"msgs-16311-classic",revision:36390,mode:"驱鬼逐邪",stage:1,skills:[
    ["sk-16297","鬼魅",["base"]],["sk-16313","鬼火",["base"]],["sk-16314","冥爆",["base"]]
  ]},
  {versionKey:"msgs-16307-classic",revision:36389,mode:"驱鬼逐邪",stage:1,skills:[
    ["sk-16296","鬼魅",["base"]],["sk-16308","落雷",["base"]],["sk-16310","挥泪",["base"]]
  ]}
] as const;

// Only a committed branch in the trusted handler can emit. The shape matches
// #24 publicVoiceEvents. No display-name to skill inference or private payload.
export function recordSkill(g:Game,b:TrialBinding,skillId:string,branchId:string){
  if(!trialStamp(g,b))return false;
  const {owner:actor,versionKey}=b;
  const row=h1Trials.find(x=>x.versionKey===versionKey);
  const skill=row?.skills.find(x=>x[0]===skillId);
  const p=g.players[actor];
  if(!p || p.seat!==actor || p.concealed || !skill || !skill[2].some(b=>b===branchId))return false;
  const origin={versionKey,skillId,sourceId:"printed" as const,branchId};
  const event={type:"skill" as const,actor,name:skill[1],origin};
  emit(g,event);
  return true;
}

// Sidecar for an authoritative host checkpoint. No legacy or identity fallback.
// Bind to the host's own scenario revision, match, owner and action cursor.
// The cursor must advance even on cancellation without a public event.
export type TrialBinding=Readonly<{
  matchId:string;scenarioRevision:string;owner:number;versionKey:string;
  mode:string;stage:number;revision:number;cursor:number;
}>;
// Private extension only on isolated training fixtures. Never expose in Perspective.
// The host owns the selection. A caller cannot rebind another stage or boss.
type TrialGame=Game & {h1Stage06?:string};
function context(g:Game,b:TrialBinding){
  if(!g.scenario.training || g.scenario.identity || g.scenario.contest || typeof b?.matchId!=="string" || typeof b.scenarioRevision!=="string")return;
  const row=h1Trials.find(x=>x.versionKey===b.versionKey);
  if(!row || b.revision!==row.revision || b.mode!==row.mode || b.stage!==row.stage ||
    !b.matchId.trim() || !b.scenarioRevision.trim() || !Number.isSafeInteger(b.cursor) || b.cursor<0 ||
    !Number.isSafeInteger(b.owner) || g.players[b.owner]?.seat!==b.owner)return;
  return JSON.stringify([b.matchId,b.scenarioRevision,b.owner,b.versionKey,b.mode,b.stage,b.revision]);
}
export function bindStage(g:TrialGame,b:TrialBinding){
  const tag=context(g,b);
  if(!tag || g.h1Stage06!==undefined || g.draft || g.result)return false;
  g.h1Stage06=tag;
  return true;
}
export function trialStamp(g:TrialGame,b:TrialBinding){
  if(!g.h1Stage06 || g.h1Stage06!==context(g,b))return;
  return ["H1-06/1",b.matchId,b.scenarioRevision,b.owner,b.versionKey,b.mode,b.stage,b.revision,b.cursor,
    g.scenario.id,g.seed,g.revision,g.sequence,g.turn.number,g.turn.seat,g.turn.phase] as const;
}

export function saveTrial(g:Game,b:TrialBinding,state:unknown){
  const stamp=trialStamp(g,b);
  if(stamp && state!==undefined)return JSON.stringify({stamp,state});
}

// Caller supplies trusted context and the version-specific state validator.
// The envelope rejects stale checkpoints, it does not authenticate files.
export function loadTrial<T>(g:Game,b:TrialBinding,raw:string,decode:(state:unknown)=>T|undefined){
  const stamp=trialStamp(g,b);
  if(!stamp)return;
  try{
    const x=JSON.parse(raw);
    if(x && Object.keys(x).length===2 && Object.hasOwn(x,"state") &&
      JSON.stringify(x.stamp)===JSON.stringify(stamp))return decode(x.state);
  }catch{return}
}

// Target-formation guard only, including a declared conversion. Not a rule
// against moving a card or judging an existing attachment. Pure legal queries
// never announce an illegal target or expose the would-be material.
export function ghostTarget(g:Game,b:TrialBinding,u:Use,target:number){
  if(!trialStamp(g,b) || g.result || !Number.isSafeInteger(target) ||
    g.players[target]?.life!=="alive" || g.players[u.actor]?.life!=="alive" ||
    !g.scenario.cards[u.card])return;
  const face=u.as===undefined?g.scenario.cards[u.card]:g.scenario.cards.find(c=>c.name===u.as);
  if(!face)return;
  const p=g.players[b.owner];
  if(target!==b.owner || face.effect.kind!=="delay" || muted(p) || p.concealed ||
     p.withheld==="鬼魅")return {allowed:true} as const;
  const row=h1Trials.find(t=>t.versionKey===b.versionKey)!;
  return {allowed:false,versionKey:b.versionKey,skillId:row.skills[0][0]} as const;
}

// The dispatcher uses the same check for menu and command. It must still
// run ghostTarget on any later redirect before accepting the new target.
export function stagePlays(g:Game,b:TrialBinding,actor:number){
  if(!trialStamp(g,b) || g.prompt?.kind!=="play" || actor!==g.prompt.actor)return [];
  return legalActions(g).filter((a):a is Extract<Action,{type:"play"}>=>{
    if(a.type!=="play" || a.actor!==actor)return false;
    const seats=a.target===null?[]:[a.target];
    return [...seats,...a.extra??[]].every(t=>ghostTarget(g,b,a,t)?.allowed);
  });
}
export function verifiedPlay(g:Game,b:TrialBinding,actor:number,input:Action){
  return stagePlays(g,b,actor).find(a=>sameAction(a,input));
}
