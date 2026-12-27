import type {Game} from "../model.ts";
import {seatOrder} from "../rules.ts";
import {muted} from "./loadout.ts";
import {owned} from "./jobs.ts";
import {cost,payment} from "./payment.ts";
import {trialStamp,recordSkill,saveTrial,loadTrial} from "./h1-06.ts";
import type {TrialBinding} from "./h1-06.ts";

export const wang={
  versionKey:"msgs-16307-classic",skillIds:["sk-16296","sk-16308","sk-16310"],
  mode:"驱鬼逐邪",stage:1,hp:5,maxHp:5,revision:36389,
} as const;
type TrialGame=Game & {h1WangPrepare?:number;h1WangDeath?:number};

function ownerStamp(g:Game,b:TrialBinding){
  const stamp=trialStamp(g,b);
  if(!stamp || b.versionKey!==wang.versionKey || g.result || g.prompt)return;
  const p=g.players[b.owner];
  if(!p.concealed && !muted(p))return stamp;
}

// Issue once at the real prepare event, never on a skipped phase. The private
// stamp and unsubmitted selection must not be attached to the public Game view.
export function spiritWindow(g:TrialGame,b:TrialBinding){
  const stamp=ownerStamp(g,b);
  if(!stamp || g.turn.skipped.includes("prepare") || g.h1WangPrepare===g.turn.number || g.turn.seat!==b.owner || g.turn.phase!=="prepare")return;
  const p=g.players[b.owner],e=g.events[g.events.length-1];
  if(p.life!=="alive" || p.withheld==="落雷" || e?.type!=="phase" || e.actor!==b.owner ||
    e.phase!=="prepare" || e.turn!==g.turn.number || e.seq!==g.sequence)return;
  const targets=seatOrder(g,b.owner+1).filter(i=>i!==b.owner && g.players[i].life==="alive");
  if(targets.length)return {stamp,depth:g.stack.length,skillId:"sk-16308" as const,targets,closed:false};
}

type Window=NonNullable<ReturnType<typeof spiritWindow>>;
function validate(g:Game,b:TrialBinding,data:unknown){
  const expected=spiritWindow(g,b);
  if(expected && JSON.stringify(expected)===JSON.stringify(data))return expected;
}
export function saveSpirit(g:Game,b:TrialBinding,w:Window){
  if(!ownerStamp(g,b))return;
  return saveTrial(g,b,validate(g,b,w));
}
export function restoreSpirit(g:Game,b:TrialBinding,raw:string){
  if(!ownerStamp(g,b))return;
  return loadTrial(g,b,raw,state=>validate(g,b,state));
}

// The source lists both 锁定技 and 可以. This trial permits declining.
// Consume the host cursor even on decline and never reissue that phase.
export function answerSpirit(g:TrialGame,b:TrialBinding,w:Window,actor:number,target:number|null){
  const current=validate(g,b,w);
  if(!current || actor!==b.owner || (target!==null && !current.targets.includes(target)))return false;
  if(target!==null && !recordSkill(g,b,"sk-16308","base"))return false;
  w.closed=true;
  g.h1WangPrepare=g.turn.number;
  if(target===null)return "declined";
  g.stack.push({kind:"damage",source:b.owner,target,damage:1,nature:"thunder",spread:true});
  return "resolved";
}

// Ordinary training deaths have no identity reward entry. Instead, cross-check
// fall's death tick, vitals delta, trace and events against the fatal damage.
// Source is derived from the engine, never supplied by the client.
function fatalSource(g:Game,owner:number){
  const p=g.players[owner],events=g.events;
  const death=events[events.length-1],tick=g.ticks[g.ticks.length-1];
  const changes=g.changes[owner],last=changes[changes.length-1];
  if(p.life!=="dead" || p.hp>0 || last?.kind!==4 || last.amount!==0 ||
    tick?.kind!==4 || tick.value!==owner || death?.type!=="death" ||
    death.actor!==owner || death.seq!==g.sequence || death.turn!==g.turn.number)return;
  const trace=g.trace.slice().reverse().find(e=>e.point==="死亡");
  if(trace?.actor!==owner || trace.target==null || trace.target===owner ||
    g.players[trace.target]?.life!=="alive")return;
  const source=trace.target;
  const record=g.deaths.find(d=>d.victim===owner);
  if(record && record.credit!==source)return;
  const recent=events.slice(0,-1).reverse().filter(e=>"actor" in e && e.actor===owner);
  const distress=recent.findIndex(e=>e.type==="dying");
  if(distress<0 || recent.slice(0,distress).some(e=>e.type==="heal" || e.type==="death"))return;
  const cause=recent.slice(distress+1).find(e=>e.type==="damage" || e.type==="loseHp" ||
    e.type==="loseMaxHp" || e.type==="heal" || e.type==="dying");
  if(cause?.type==="damage" && cause.source===source && cause.amount>0)return source;
}

// Dispatch immediately after fall, before outcome checks. Hand and equipped
// cards form the ordinary owned zone; payment handles individual loss triggers.
export function weeping(g:TrialGame,b:TrialBinding,seq:number){
  if(!ownerStamp(g,b) || g.h1WangDeath===g.ticks.length || g.sequence!==seq || g.players[b.owner].withheld==="挥泪")return;
  const source=fatalSource(g,b.owner);
  if(source===undefined)return;
  const cards=owned(g.players[source]);
  if(!cards.length || !recordSkill(g,b,"sk-16310","base"))return;
  g.h1WangDeath=g.ticks.length;
  payment(g,cost(source,"挥泪",cards));
  return {source,count:cards.length};
}
