import type {DamageEffect,Game,Use} from "../model.ts";
import {item} from "../rules.ts";
import {rule} from "../vm.ts";
import {def,draw,emit} from "../zones.ts";
import {loadTrial,recordSkill,saveTrial,trialStamp} from "./h1-04.ts";
import type {TrialBinding} from "./h1-04.ts";
import {muted,suppressedArmor} from "./loadout.ts";

export const niuTou={
  versionKey:"msgs-16315-classic",skillIds:["sk-16318","sk-16320","sk-16321"],
  mode:"驱鬼逐邪",stage:2,hp:7,maxHp:7,
} as const;
export type NiuBinding=TrialBinding;

function active(g:Game,b:NiuBinding){
  const p=g.players[b.owner];
  return b.versionKey===niuTou.versionKey && b.mode===niuTou.mode && b.stage===niuTou.stage &&
    !!trialStamp(g,b) && p?.life==="alive" && !p.concealed && !muted(p) && g.result===null;
}
function ending(g:Game,b:NiuBinding){
  return active(g,b) && g.turn.phase==="end" && g.turn.seat===b.owner && !g.prompt;
}

// The host binds the mode and seat. Never derive ownership from a name or an answer.
type AfterLevy={actor:number;turn:number;phaseSeq:number;depth:number};
export function levy(g:Game,b:NiuBinding,seq:number):AfterLevy|undefined{
  const e=g.events[g.events.length-1];
  if(!ending(g,b) || seq!==g.sequence || e?.seq!==seq || e.type!=="phase" ||
     e.phase!=="end" || e.actor!==b.owner || e.turn!==g.turn.number)return;
  const after={actor:b.owner,turn:g.turn.number,phaseSeq:seq,depth:g.stack.length};
  recordSkill(g,b.owner,b.versionKey,"sk-16318","base");
  draw(g,g.players[b.owner],2);
  return after;
}

export function executionTargets(g:Game,b:NiuBinding){
  if(!ending(g,b) || g.players[b.owner].pressure)return [];
  const owner=g.players[b.owner];
  return g.players.filter(p=>p!==owner && p.life==="alive" && p.hp>=owner.hp).map(p=>p.seat);
}

type Execution=AfterLevy & {
  schema:1;versionKey:string;revision:number;seq:number;cursor:number;targets:number[];closed:boolean;
};

// Invoke after all draw reactions return to the saved depth. The target menu
// belongs to the owner only. Its snapshot never includes hand or deck IDs.
export function executionWindow(g:Game,b:NiuBinding,a:AfterLevy):Execution|undefined{
  if(!ending(g,b) || a.actor!==b.owner || a.depth!==g.stack.length || a.turn!==g.turn.number)return;
  const index=g.events.findIndex(e=>e.seq===a.phaseSeq);
  if(index<0)return;
  const phase=g.events[index],skill=g.events[index+1];
  if(phase.type!=="phase" || phase.turn!==a.turn || phase.phase!=="end" || phase.actor!==b.owner ||
    skill?.type!=="skill" || skill.name!=="暴敛" || skill.actor!==b.owner)return;
  if(!("origin" in skill) || !skill.origin || typeof skill.origin!=="object")return;
  const origin=skill.origin;
  if(!("versionKey" in origin) || origin.versionKey!==b.versionKey ||
     !("skillId" in origin) || origin.skillId!=="sk-16318" ||
     !("sourceId" in origin) || origin.sourceId!=="printed" ||
     !("branchId" in origin) || origin.branchId!=="base")return;
  const tail=g.events.slice(index+2);
  if(!tail.some(e=>e.type==="draw" && e.actor===b.owner) ||
     tail.some(e=>e.type==="phase" || e.type==="turn" || (e.type==="skill" && e.actor===b.owner && e.name==="枭首")))return;
  const targets=executionTargets(g,b);
  if(!targets.length)return;
  return {schema:1,versionKey:niuTou.versionKey,actor:b.owner,turn:a.turn,phaseSeq:a.phaseSeq,
    depth:a.depth,revision:g.revision,seq:g.sequence,cursor:b.cursor,targets,closed:false};
}

// A save boundary for this private choice only. Restore from the matching trusted
// game revision, never from a client-supplied state. Recompute the complete menu.
function validate(g:Game,b:NiuBinding,data:unknown){
  if(!data || typeof data!=="object" || !("phaseSeq" in data) || typeof data.phaseSeq!=="number")return;
  const rebuilt=executionWindow(g,b,{actor:b.owner,depth:g.stack.length,turn:g.turn.number,phaseSeq:data.phaseSeq});
  if(rebuilt && JSON.stringify(rebuilt)===JSON.stringify(data))return rebuilt;
}
export function saveExecution(g:Game,b:NiuBinding,w:Execution){
  return saveTrial(g,b,validate(g,b,w));
}
export function restoreExecution(g:Game,b:NiuBinding,raw:string){
  return loadTrial(g,b,raw,data=>validate(g,b,data));
}

// Host must consume the continuation and advance its cursor even on decline.
// Never reopen the same end-phase window. Commit the ordinary
// damage effect so that prevention, shields, rescue and death keep their windows.
export function executeNiu(g:Game,b:NiuBinding,w:Execution,seat:number,seq:number,target:number|null){
  if(w.closed || seat!==b.owner || seq!==w.seq || seq!==g.sequence ||
     !validate(g,b,w))return;
  if(target!==null && !w.targets.includes(target))return;
  w.closed=true;
  if(target===null)return "declined";
  recordSkill(g,b.owner,b.versionKey,"sk-16321","base");
  g.stack.push({kind:"damage",source:b.owner,target,damage:3,nature:"normal",spread:false});
  return "damage";
}

// No synthetic equipment ID. A real armor, including ID zero, takes priority.
export function manJia(g:Game,b:NiuBinding){
  if(!active(g,b))return false;
  const p=g.players[b.owner];
  return p.equipment.armor==null && !p.disabled?.includes("armor") && !suppressedArmor(g,p);
}

// Call once at validateTarget; true means skip the ordinary card resolution.
export function vineImmune(g:Game,b:NiuBinding,u:Use){
  if(u.target!==b.owner || !manJia(g,b) || g.players[u.actor]?.life!=="alive" ||
    !g.scenario.cards[u.card])return false;
  const e=def(g,u).effect;
  if(e.kind!=="invasion" && !(e.kind==="attack" && (u.element??e.nature)==="normal"))return false;
  if(e.kind==="attack" && e.aim==="other" && item(g,g.players[u.actor],"weapon")==="青釭剑")return false;
  recordSkill(g,b.owner,b.versionKey,"sk-16320","immune");
  emit(g,{type:"immune",actor:b.owner,card:u.card,as:u.as});
  return true;
}

// Pure armor-stage query. Pass the post-shield amount, never the raw damage.
// The host emits a single fire cue only after committing a real increase.
export function vineDamage(g:Game,b:NiuBinding,hit:Pick<DamageEffect,"target"|"ignoreArmor"|"nature">,amount:number){
  return amount>0 && hit.target===b.owner && hit.nature==="fire" && !hit.ignoreArmor && manJia(g,b)
    ? rule("armor",amount,1,0) : amount;
}

// Trusted commit hook at the post-shield armor step. Pass the returned value
// to the ordinary damage pipeline. Preview and AI queries use vineDamage only.
export function commitVineDamage(g:Game,b:NiuBinding,seq:number,hit:DamageEffect,amount:number){
  if(seq!==g.sequence || !Number.isSafeInteger(amount) || amount<0 || hit.damage<=0)return;
  const result=vineDamage(g,b,hit,amount);
  if(result>amount)recordSkill(g,b.owner,b.versionKey,"sk-16320","fire");
  return result;
}
