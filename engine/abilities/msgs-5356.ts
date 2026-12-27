import type { Effect, Game } from "../model.ts";
import { muted } from "./loadout.ts";
import { cost, payment } from "./payment.ts";
import { decide } from "../ruleset/permissions.ts";
import { listens, snapshot } from "../ruleset/core.ts";

// 5356@37948. No legacy name or fallbacks to the other 夏侯氏 prints.
export const mouXiahoushi={
  versionKey:"msgs-5356-classic", name:"谋夏侯氏", version:"经典",
  skills:{"sk-5359":"樵拾","sk-5360":"燕语"},
} as const;
function cue(skillId:keyof typeof mouXiahoushi.skills,branchId:string){
  return {versionKey:mouXiahoushi.versionKey,sourceId:"printed",kind:"skill",skillId,branchId} as const;
}
export const xiahoushiCues={
  qiaoshi:cue("sk-5359","base"),cycle:cue("sk-5360","cycle"),gift:cue("sk-5360","gift"),
};

// Trusted host state. Fork and save alongside the game, never in perspective.
// Phase seq (not turn alone) distinguishes extra play phases. Damage receipts
// are captured at emission, so delayed resolution does not reread a rolling log.
type Hit={turn:number;seq:number;source:number;amount:number};
export type XiahoushiState={
  versionKey:string; owner:number; usedTurn?:number; lastDamage?:number; hits:Hit[];
  phase?:{turn:number;seq:number;count:number;closed:boolean;lastAction?:number};
};
function bound(g:Game,s:XiahoushiState){
  return s.versionKey===mouXiahoushi.versionKey && g.result===null && !g.draft &&
    g.turn.number>0 && !!g.players[s.owner];
}
function enabled(g:Game,s:XiahoushiState,name:"樵拾"|"燕语"){
  const p=g.players[s.owner];
  return bound(g,s) && p.life==="alive" && !p.concealed && !muted(p) && !p.pressure && p.withheld!==name;
}

// 5359@20119. Capture the actual post-mitigation amount, even if the victim
// must be rescued before the afterDamage window opens. No source, no choice.
export function recordQiaoshi(g:Game,s:XiahoushiState){
  const e=g.events[g.events.length-1];
  if(!bound(g,s) || e?.type!=="damage" || e.seq!==g.sequence || e.actor!==s.owner ||
      e.turn!==g.turn.number || e.source===null || e.source===s.owner || e.amount<=0 ||
      e.seq<=(s.lastDamage??-1) || s.usedTurn===e.turn)return;
  s.lastDamage=e.seq;
  s.hits=s.hits.filter(h=>h.turn===e.turn);
  s.hits.push({turn:e.turn,seq:e.seq,source:e.source,amount:e.amount});
  return e.seq;
}

// Call only at the matching afterDamage boundary. The source alone may
// answer. A decline spends this receipt, not the accepted-use turn limit.
export function qiaoshiActor(g:Game,s:XiahoushiState,seq:number){
  const h=s.hits[s.hits.length-1];
  if(h && h.seq===seq && h.turn===g.turn.number && s.usedTurn!==h.turn &&
      enabled(g,s,"樵拾") && g.players[h.source]?.life==="alive")return h.source;
}
export function qiaoshi(g:Game,s:XiahoushiState,seq:number,revision:number,actor:number,accept:boolean){
  const source=qiaoshiActor(g,s,seq);
  if(source===undefined || revision!==g.revision || actor!==source)return;
  const hit=s.hits.pop()!;
  if(!accept)return;
  s.usedTurn=hit.turn;
  s.hits=[];
  // Native stack is LIFO. Finish recovery (including its triggers) first.
  g.stack.push({kind:"draw",actor,count:2},{kind:"heal",actor:s.owner,amount:hit.amount});
  return xiahoushiCues.qiaoshi;
}

// 5360@38998. Open immediately after the real play phase event. A skipped
// phase cannot open a window, and replaying an opener cannot reset the cap.
export function startYanyu(g:Game,s:XiahoushiState){
  const e=g.events[g.events.length-1];
  if(!bound(g,s) || e?.type!=="phase" || e.phase!=="play" || e.actor!==s.owner ||
    e.turn!==g.turn.number || e.seq!==g.sequence || e.seq<=(s.phase?.seq??-1) ||
    g.turn.seat!==s.owner || g.turn.phase!=="play" || g.turn.skipped.includes("play"))return;
  s.phase={turn:e.turn,seq:e.seq,count:0,closed:false};
  return e.seq;
}
function current(g:Game,s:XiahoushiState,seq:number,revision:number){
  const phase=s.phase;
  return phase && phase.seq===seq && !phase.closed && phase.turn===g.turn.number &&
    revision===g.revision && g.turn.phase==="play" && g.turn.seat===s.owner &&
    !g.turn.skipped.includes("play") && enabled(g,s,"燕语")?phase:undefined;
}
export function yanyu(g:Game,s:XiahoushiState,seq:number,revision:number,card:number|null){
  const phase=current(g,s,seq,revision);
  if(!phase || phase.count>=2 || phase.lastAction===revision || g.prompt?.kind!=="play" ||
    g.prompt.actor!==s.owner || card===null || !g.players[s.owner].hand.includes(card))return;
  const c=g.scenario.cards[card],book=g.rules.rules;
  if(!["杀","火杀","雷杀"].includes(c.name) ||
      (listens(book,"@canPay") && !decide(book,snapshot(g),"@canPay",s.owner,null,c,1,0,1)))return;
  phase.lastAction=revision;
  phase.count++;
  // Discard a real attack from hand. This is not a recast or a card use.
  const after:Effect[]=[{kind:"draw",actor:s.owner,count:1}];
  payment(g,{...cost(s.owner,"燕语",[card]),equipment:false,after});
  return xiahoushiCues.cycle;
}

// The host consumes the end action before asking (prompt cleared). Submit
// a single other living seat, irrespective of gender, or null to decline.
export function finishYanyu(g:Game,s:XiahoushiState,seq:number,revision:number,target:number|null){
  const phase=current(g,s,seq,revision);
  if(!phase || g.prompt || target!==null && (target===s.owner || g.players[target]?.life!=="alive"))return;
  phase.closed=true;
  if(target===null || phase.count===0)return;
  g.stack.push({kind:"draw",actor:target,count:3*phase.count});
  return xiahoushiCues.gift;
}
