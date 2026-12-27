import type {Game} from "../model.ts";
import {seatOrder} from "../rules.ts";
import {muted} from "./loadout.ts";
import {loadTrial,recordSkill,saveTrial,trialStamp,type TrialBinding} from "./h1-06.ts";

export const liang={
  versionKey:"msgs-16311-classic",skillIds:["sk-16297","sk-16313","sk-16314"],
  mode:"驱鬼逐邪",stage:1,hp:5,maxHp:5,revision:36390,
} as const;

// Private host state. A silent decline consumes the phase without an event.
type TrialGame=Game & {h1LiangEnd?:number;h1LiangDeath?:number};
function ready(g:Game,b:TrialBinding,name:string){
  const stamp=trialStamp(g,b);
  if(!stamp || b.versionKey!==liang.versionKey || g.prompt || g.result)return;
  const p=g.players[b.owner];
  if(!p.concealed && !muted(p) && p.withheld!==name)return stamp;
}
function fire(g:Game,source:number,target:number){
  g.stack.push({kind:"damage",source,target,damage:1,nature:"fire",spread:true});
}

export function spiritWindow(g:TrialGame,b:TrialBinding){
  const stamp=ready(g,b,"鬼火"),e=g.events[g.events.length-1];
  if(!stamp || g.players[b.owner].life!=="alive" || g.turn.seat!==b.owner ||
    g.turn.phase!=="end" || g.turn.skipped.includes("end") || g.h1LiangEnd===g.turn.number ||
    e?.type!=="phase" || e.actor!==b.owner || e.phase!=="end" ||
    e.turn!==g.turn.number || e.seq!==g.sequence)return;
  const targets=seatOrder(g,b.owner).filter(i=>i!==b.owner && g.players[i].life==="alive");
  if(targets.length)return {stamp,depth:g.stack.length,skillId:"sk-16313" as const,targets,closed:false};
}
type Window=NonNullable<ReturnType<typeof spiritWindow>>;
function validate(g:Game,b:TrialBinding,state:unknown){
  const w=spiritWindow(g,b);
  if(w && JSON.stringify(state)===JSON.stringify(w))return w;
}
export function saveSpirit(g:Game,b:TrialBinding,w:Window){
  return saveTrial(g,b,validate(g,b,w));
}
export function restoreSpirit(g:Game,b:TrialBinding,raw:string){
  return loadTrial(g,b,raw,state=>validate(g,b,state));
}

// The glossary combines a locked tag with explicit optional wording.
export function answerSpirit(g:TrialGame,b:TrialBinding,w:Window,actor:number,target:number|null){
  const current=validate(g,b,w);
  if(!current || actor!==b.owner || (target!==null && !current.targets.includes(target)))return false;
  if(target!==null && !recordSkill(g,b,"sk-16313","base"))return false;
  w.closed=true;
  g.h1LiangEnd=g.turn.number;
  if(target===null)return "declined";
  fire(g,b.owner,target);
  return "resolved";
}

// Training fall() records a vitals transition and schedule tick. The identity
// reward ledger is not populated here. Hook before result cleanup or new events.
export function detonate(g:TrialGame,b:TrialBinding,seq:number){
  if(!ready(g,b,"冥爆") || seq!==g.sequence)return false;
  const p=g.players[b.owner],e=g.events[g.events.length-1],t=g.ticks[g.ticks.length-1];
  const changes=g.changes[b.owner],last=changes[changes.length-1];
  if(p.life!=="dead" || p.hp>0 || last?.kind!==4 || last.amount!==0 ||
    t?.kind!==4 || t.value!==b.owner || g.h1LiangDeath===g.ticks.length ||
    e?.type!=="death" || e.actor!==b.owner || e.seq!==seq || e.turn!==g.turn.number ||
    !g.trace.some(x=>x.actor===b.owner && x.point==="死亡"))return false;
  if(!recordSkill(g,b,"sk-16314","base"))return false;
  g.h1LiangDeath=g.ticks.length;
  for(const target of seatOrder(g,g.turn.seat).reverse())fire(g,b.owner,target);
  return true;
}
