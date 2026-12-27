// Private test adapters for H1 batch 04. No registration or default mode.
import type {Game} from "../model.ts";
import {emit} from "../zones.ts";

export const h1Trials=[
  {versionKey:"msgs-16746-classic",revision:37711,mode:"preview",stage:0,skills:[
    ["sk-16747","灭害",["use","heal","draw"]]
  ]},
  {versionKey:"msgs-16342-classic",revision:41596,mode:"驱鬼逐邪",stage:3,skills:[
    ["sk-16344","魔道",["base"]],["sk-16349","魔箭",["base"]],["sk-16350","丹术",["judge","red","black"]]
  ]},
  {versionKey:"msgs-16315-classic",revision:36386,mode:"驱鬼逐邪",stage:2,skills:[
    ["sk-16318","暴敛",["base"]],["sk-16320","蛮甲",["immune","fire"]],["sk-16321","枭首",["base"]]
  ]}
] as const;

// Only a committed branch in the trusted handler can emit. The shape matches
// #24 publicVoiceEvents. No display-name to skill inference or private payload.
export function recordSkill(g:Game,actor:number,versionKey:string,skillId:string,branchId:string){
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
export function trialStamp(g:Game,b:TrialBinding){
  const row=h1Trials.find(x=>x.versionKey===b.versionKey);
  if(!row || b.revision!==row.revision || b.mode!==row.mode || b.stage!==row.stage ||
    !b.matchId.trim() || !b.scenarioRevision.trim() || !Number.isSafeInteger(b.cursor) || b.cursor<0 ||
    !Number.isSafeInteger(b.owner) || g.players[b.owner]?.seat!==b.owner)return;
  return ["H1-04/1",b.matchId,b.scenarioRevision,b.owner,b.versionKey,b.mode,b.stage,b.revision,b.cursor,
    g.revision,g.sequence,g.turn.number,g.turn.seat,g.turn.phase] as const;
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
