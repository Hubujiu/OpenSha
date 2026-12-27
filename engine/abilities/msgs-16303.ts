import type {Game} from "../model.ts";
import {lose} from "../damage.ts";
import {resolveEffect} from "../effects.ts";
import {canGift} from "../ruleset/permissions.ts";
import {draw} from "../zones.ts";
import {printed} from "./filters.ts";
import {loadTrial,recordSkill,saveTrial,trialStamp} from "./h1-06.ts";
import type {TrialBinding} from "./h1-06.ts";
import {muted} from "./loadout.ts";
import {cost,payment} from "./payment.ts";

export const mei={
  versionKey:"msgs-16303-classic",skillIds:["sk-16295","sk-16304","sk-16306"],
  mode:"驱鬼逐邪",stage:1,hp:5,maxHp:5,revision:36387,
} as const;

function active(g:Game,b:TrialBinding,recovering=false){
  const p=g.players[b.owner];
  return b.versionKey===mei.versionKey && !!trialStamp(g,b) && !g.result && !g.prompt &&
    (p.life==="alive" || (recovering && p.life==="dying")) && !p.concealed && !muted(p) && p.withheld!=="恩怨";
}

// Only the trusted effect resolver knows the healer. No attribution by
// active seat, last card, beneficiary or displayed skill name.
export function meiHeal(g:Game,b:TrialBinding,seq:number,source:number|null){
  if(!active(g,b,true) || seq!==g.sequence || source===null || source===b.owner ||
    !Number.isSafeInteger(source) || g.players[source]?.life!=="alive")return false;
  const e=g.events.at(-1),delta=g.changes[b.owner].at(-1);
  if(e?.type!=="heal" || e.seq!==seq || e.turn!==g.turn.number || e.actor!==b.owner ||
    !Number.isSafeInteger(e.amount) || e.amount<=0 || delta?.kind!==2 || delta.amount!==e.amount)return false;
  recordSkill(g,b,"sk-16304","heal");
  draw(g,g.players[source],e.amount);
  return true;
}

// The hand options are server-private. Deliver the choice only to source.
type Window={
  stamp:NonNullable<ReturnType<typeof trialStamp>>;
  depth:number;source:number;amount:number;hearts:number[];closed:boolean;
};
export function meiWindow(g:Game,b:TrialBinding):Window|undefined{
  const stamp=trialStamp(g,b);
  if(!stamp || !active(g,b))return;
  const e=g.stack.at(-1);
  if(e?.kind!=="afterDamage" || e.reaction || e.actor!==b.owner || e.source===null ||
     e.source===b.owner || !Number.isSafeInteger(e.amount) || e.amount<=0)return;
  const p=g.players[e.source];
  if(p?.life!=="alive")return;
  const hearts=p.hand.filter(id=>printed(g,p,id).suit==="♥" && canGift(g,p.seat,id));
  return {stamp,depth:g.stack.length,source:p.seat,amount:e.amount,hearts,closed:false};
}
function validate(g:Game,b:TrialBinding,data:unknown){
  const w=meiWindow(g,b);
  return w && JSON.stringify(w)===JSON.stringify(data)?w:undefined;
}
export function saveMei(g:Game,b:TrialBinding,w:Window){
  return saveTrial(g,b,validate(g,b,w));
}
export function restoreMei(g:Game,b:TrialBinding,raw:string){
  return loadTrial(g,b,raw,data=>validate(g,b,data));
}

// Mandatory once per damage instance. Consumes the base step on a valid
// decision only; the host must not pop or dispatch the same step again.
export function answerMei(g:Game,b:TrialBinding,w:Window,actor:number,choice:number|"lose"){
  if(actor!==w.source || w.closed || !validate(g,b,w) ||
    (choice!=="lose" && !w.hearts.includes(choice)))return;
  const hit=g.stack.at(-1);
  if(hit?.kind!=="afterDamage")return;
  w.closed=true;
  g.stack.pop();
  resolveEffect(g,hit);
  if(choice==="lose"){
    recordSkill(g,b,"sk-16304","lose");
    lose(g,{kind:"loseHp",target:actor,amount:1});
    return "lose";
  }
  recordSkill(g,b,"sk-16304","give");
  resolveEffect(g,{kind:"gift",actor,target:b.owner,cards:[choice]});
  return "give";
}

// Immediately after fall(), in the same revision. Training does not append
// identity reward entries for ordinary deaths. Cross-check the actual death
// tick, vitals delta, death event and source-bearing trace instead.
export function lament(g:Game,b:TrialBinding,seq:number){
  if(b.versionKey!==mei.versionKey || !trialStamp(g,b) || g.result || g.prompt || seq!==g.sequence)return false;
  const p=g.players[b.owner],e=g.events.at(-1),tick=g.ticks.at(-1),d=g.trace.at(-1);
  if(p.life!=="dead" || p.concealed || muted(p) || p.withheld==="悲鸣" ||
    e?.type!=="death" || e.actor!==p.seat || e.seq!==seq || e.turn!==g.turn.number ||
    tick?.kind!==4 || tick.value!==p.seat || g.changes[p.seat].at(-1)?.kind!==4 ||
    d?.point!=="死亡" || d.actor!==p.seat || d.target==null || d.target===p.seat ||
    g.deaths.some(row=>row.victim===p.seat && row.credit!==d.target))return false;
  const hit=g.stack.findLast(step=>step.kind==="afterDamage" && step.actor===p.seat && !step.reaction);
  if(hit?.kind!=="afterDamage" || hit.source!==d.target || hit.amount<=0)return false;
  const killer=g.players[d.target];
  if(killer?.life!=="alive" || !killer.hand.length)return false;
  recordSkill(g,b,"sk-16306","base");
  payment(g,cost(killer.seat,"悲鸣",killer.hand));
  return true;
}
