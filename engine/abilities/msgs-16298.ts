import type {Game} from "../model.ts";
import {seatOrder} from "../rules.ts";
import {muted} from "./loadout.ts";
import {job} from "./jobs.ts";
import {reaction} from "./reactions.ts";
import {cost,payment} from "./payment.ts";
import {trialStamp,recordSkill,saveTrial,loadTrial} from "./h1-07.ts";
import type {TrialBinding} from "./h1-07.ts";

export const chi={
  versionKey:"msgs-16298-classic",skillIds:["sk-16294","sk-16300","sk-16302"],
  mode:"驱鬼逐邪",stage:1,hp:5,maxHp:5,revision:36388,
} as const;
type TrialGame=Game & {h1ChiEnd?:number;h1ChiDeath?:number};

function ownerStamp(g:Game,b:TrialBinding){
  const stamp=trialStamp(g,b);
  if(!stamp || b.versionKey!==chi.versionKey || g.result || g.prompt)return;
  const p=g.players[b.owner];
  if(!p.concealed && !muted(p))return stamp;
}

// Issue once at the real end event, never on a skipped phase. The private
// stamp and unsubmitted selection must not be attached to the public Game view.
export function spiritWindow(g:TrialGame,b:TrialBinding){
  const stamp=ownerStamp(g,b);
  if(!stamp || g.turn.skipped.includes("end") || g.h1ChiEnd===g.turn.number || g.turn.seat!==b.owner || g.turn.phase!=="end")return;
  const p=g.players[b.owner],e=g.events[g.events.length-1];
  if(p.life!=="alive" || p.withheld==="地动" || e?.type!=="phase" || e.actor!==b.owner ||
    e.phase!=="end" || e.turn!==g.turn.number || e.seq!==g.sequence)return;
  const targets=seatOrder(g,b.owner+1).filter(i=>i!==b.owner && g.players[i].life==="alive");
  if(targets.length)return {stamp,depth:g.stack.length,skillId:"sk-16300" as const,targets,closed:false};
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

// A decline closes the window without announcing a skill. The host advances
// its private cursor after either accepted response.
export function answerSpirit(g:TrialGame,b:TrialBinding,w:Window,actor:number,target:number|null){
  const current=validate(g,b,w);
  if(!current || actor!==b.owner || (target!==null && !current.targets.includes(target)))return false;
  if(target!==null && !recordSkill(g,b,"sk-16300","base"))return false;
  w.closed=true;
  g.h1ChiEnd=g.turn.number;
  if(target===null)return "declined";
  reaction(g,job(target,"翻面"));
  return "resolved";
}

// After fall, regardless of who caused the death. A mere client death event
// or an uncompleted rescue window cannot supply the host death tick.
export function landslide(g:TrialGame,b:TrialBinding,seq:number){
  if(!ownerStamp(g,b) || g.h1ChiDeath===g.ticks.length || g.sequence!==seq)return;
  const p=g.players[b.owner],last=g.events.at(-1),tick=g.ticks.at(-1);
  const delta=g.changes[b.owner].at(-1);
  if(p.withheld==="山崩" || p.life!=="dead" || p.hp>0 ||
    last?.type!=="death" || last.actor!==b.owner || last.seq!==seq || last.turn!==g.turn.number ||
    tick?.kind!==4 || tick.value!==b.owner || delta?.kind!==4 || delta.amount!==0 ||
    g.trace.slice().reverse().find(e=>e.point==="死亡")?.actor!==b.owner)return;
  // Snapshot all equipment before applying loss triggers. Pending reactions
  // resolve on the regular stack after this batch of discards.
  const losses=seatOrder(g,g.turn.seat).filter(i=>i!==b.owner)
    .map(actor=>cost(actor,"山崩",Object.values(g.players[actor].equipment)))
    .filter(e=>e.count>0);
  if(!losses.length || !recordSkill(g,b,"sk-16302","base"))return;
  g.h1ChiDeath=g.ticks.length;
  for(const loss of losses)payment(g,loss);
  return {count:losses.reduce((n,e)=>n+e.count,0),targets:losses.map(e=>e.actor)};
}
