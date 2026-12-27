import type { Effect, Game } from "../model.ts";
import { rule } from "../vm.ts";
import { has, learned } from "./loadout.ts";
import { flag, show } from "./jobs.ts";
import { spent } from "./filters.ts";

// BWIKI 1791@35429. Both phase openings and the seat/version association
// are supplied by the trusted scheduler. Do not add a second native trigger.
export const versionKey = "msgs-1791-classic";
export const jiangwei = {
  tiaoxin: versionKey+"/sk-4680", // 38870
  zhiji: versionKey+"/sk-4683",   // 23276
  guanxing: versionKey+"/sk-4682", // 23358, derived from zhiji
} as const;
type Trigger = { key:string; owner:number; at:number };

// Return steps in execution order. The resolver runs against the same revision
// on the private transaction copy. A cancelled target never spends a use.
export function tiaoxin(g:Game,e:Trigger,target:number|null):Effect[]|undefined {
  const p=g.players[e.owner];
  if(e.key!==jiangwei.tiaoxin || e.at!==g.revision || g.turn.seat!==e.owner ||
    g.turn.phase!=="play" || g.turn.skipped.includes("play") || p?.life!=="alive" ||
    !has(p,"挑衅") || g.turn.flags.includes("挑衅") || target===null ||
    target===e.owner || g.players[target]?.life!=="alive")return;
  // Unlike the older print, reverse reach constrains only the slash option.
  // 应战 rechecks reach including the slash's cost, enumerates conversions
  // privately, and on refusal/absence routes through 撤牌 (blind hand or gear).
  return [show(e.owner,"挑衅"),flag("挑衅"),
    {kind:"control",actor:target,name:"应战",target:e.owner}];
}

export function zhiji(g:Game,e:Trigger):Effect[]|undefined {
  const p=g.players[e.owner];
  if(e.key!==jiangwei.zhiji || e.at!==g.revision || g.turn.seat!==e.owner ||
    g.turn.phase!=="prepare" || g.turn.skipped.includes("prepare") ||
    p?.life!=="alive" || !has(p,"志继") || spent(p,"志继") || p.hand.length)return;
  // The existing awakening job validates once more, offers draw 2 or heal
  // 1 if wounded, then lowers max HP and grants 观星 via the spent log.
  return [{kind:"legacy",actor:e.owner,name:"志继"}];
}

export function guanxing(g:Game,e:Trigger,accept:boolean):Effect[]|undefined {
  const p=g.players[e.owner],phase=g.turn.phase;
  if(e.key!==jiangwei.guanxing || e.at!==g.revision || g.turn.seat!==e.owner ||
    p?.life!=="alive" || !learned(p,"观星") || !spent(p,"志继") ||
    g.turn.skipped.includes(phase) || !(phase==="prepare" ||
      phase==="end" && g.turn.flags.includes("尽置底")))return;
  const mark=e.key+"/"+phase;
  if(g.turn.flags.includes(mark))return;
  // A decline closes only this opening. The native stars job keeps cards
  // private and sets 尽置底 only after all inspected cards went to bottom.
  const result=[flag(mark)];
  if(accept){
    const count=g.players.filter(q=>q.life!=="dead").length;
    result.push(show(e.owner,"观星"),{kind:"stars",actor:e.owner,look:rule("survey",count),
      remaining:[],top:[],bottom:[],repeat:phase==="prepare"});
  }
  return result;
}
