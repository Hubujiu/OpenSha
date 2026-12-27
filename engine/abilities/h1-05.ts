// Private test adapters for H1 batch 05. No registration or default mode.
import type {Game} from "../model.ts";
import {emit} from "../zones.ts";

export const h1Trials=[
  {versionKey:"msgs-16328-classic",revision:36403,mode:"驱鬼逐邪",stage:3,skills:[
    ["sk-16319","暴敛",["base"]],["sk-16329","强征",["base"]],["sk-16331","醉酒",["base"]]
  ]},
  {versionKey:"msgs-16351-classic",revision:36439,mode:"驱鬼逐邪",stage:3,skills:[
    ["sk-16346","魔道",["base"]],["sk-16353","驭兽",["base"]],["sk-16355","魔炎",["judge","red","black"]]
  ]},
  {versionKey:"msgs-16322-classic",revision:36394,mode:"驱鬼逐邪",stage:2,skills:[
    ["sk-16324","诡计",["base"]],["sk-16325","反馈",["base"]],["sk-16327","炼狱",["base"]]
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
type TrialGame=Game & {h1Stage05?:string};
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
  if(!tag || g.h1Stage05!==undefined || g.draft || g.result!==null)return false;
  g.h1Stage05=tag;
  return true;
}
export function trialStamp(g:TrialGame,b:TrialBinding){
  if(!g.h1Stage05 || g.h1Stage05!==context(g,b))return;
  return ["H1-05/1",b.matchId,b.scenarioRevision,b.owner,b.versionKey,b.mode,b.stage,b.revision,b.cursor,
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
