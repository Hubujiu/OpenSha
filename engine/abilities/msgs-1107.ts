import type { Attack, Effect, Game, Prompt, Reply } from "../model.ts";
import { isBlack } from "../cards.ts";
import { declarations, responses } from "../rules.ts";
import { answer } from "../responses.ts";
import { printed } from "./filters.ts";
import { announce, owned, show } from "./jobs.ts";
import { has, suppressedArmor } from "./loadout.ts";

// BWIKI 1107@33806. Only the trusted host supplies owner and E2 key.
// Old laboratory conversions are hand-only; this print also admits gear.
export const versionKey="msgs-1107-classic";
export const wolong={
  bazhen:versionKey+"/sk-4534", // 34530
  huoji:versionKey+"/sk-4535", // 20682
  kanpo:versionKey+"/sk-4536", // 20683
} as const;
type Trigger={key:string;owner:number;at:number};
function active(g:Game,e:Trigger,key:string){
  return g.result===null && e.key===key && e.at===g.revision && g.players[e.owner]?.life==="alive";
}

// An armor query has no physical card, transfer, equipment loss or replacement.
// Prefer a real armor card, even if its own effect is currently ignored.
export function bazhen(g:Game,e:Trigger){
  const p=g.players[e.owner];
  if(active(g,e,wolong.bazhen) && has(p,"八阵") && p.equipment.armor==null &&
    !suppressedArmor(g,p))return "八卦阵";
}

// After any lord-assistance window, when asked for a dodge. Let the
// existing judge resolver handle retrials, double dodge and failed judgments.
export function judgeDodge(g:Game,e:Trigger,attack:Attack,accept:boolean):Effect[]|undefined{
  if(!bazhen(g,e) || attack.target!==e.owner || attack.ignoreArmor)return;
  return accept?[show(e.owner,"八阵"),{kind:"judgeStart",judge:{actor:e.owner,reason:"八卦阵",attack}}]
    :[{kind:"evade",attack}];
}

// Active use, including the second cost (optional discard matching the
// shown suit) and all counter windows via the engine's normal fire attack.
export function huoji(g:Game,e:Trigger,card:number|null,target:number):Effect[]|undefined{
  const p=g.players[e.owner],q=g.prompt;
  if(!active(g,e,wolong.huoji) || !has(p,"火计") || g.turn.phase!=="play" ||
    g.turn.seat!==e.owner || q?.kind!=="play" || q.actor!==e.owner ||
    card===null || !(owned(p).includes(card) || p.storage.includes(card)) ||
    (g.turn.lockedHand===e.owner && p.hand.includes(card)) || isBlack(printed(g,p,card)))return;
  // declarations checks the physical payment and virtual face separately,
  // including the self-target's hand size after the payment leaves.
  if(!declarations(g,q,card).some(a=>a.type==="play" && a.as==="火攻" &&
    a.target===target && !a.extra))return;
  return [show(e.owner,"火计"),{kind:"launch",use:{actor:e.owner,card,target,as:"火攻"}}];
}

// Private query. The host must include these options when determining
// whether a counter window exists, even if the only black card is equipped.
export function kanpoOptions(g:Game,e:Trigger,q:Prompt):Reply[]{
  const p=g.players[e.owner];
  if(!active(g,e,wolong.kanpo) || !has(p,"看破") || q.kind!=="counter" || q.actor!==e.owner)return [];
  const inputs=[...owned(p),...p.storage].filter(id=>isBlack(printed(g,p,id)) &&
    !(g.turn.lockedHand===p.seat && p.hand.includes(id))).map(card=>({card,as:"无懈可击"}));
  return responses(g,q,inputs).filter((a):a is Reply=>a.type==="respond");
}

// Commit only on the host's private game fork, then resume its stack as
// for an ordinary response. A cancelled selection leaves the prompt intact.
export function kanpo(g:Game,e:Trigger,card:number|null){
  const q=g.prompt;
  if(card===null || q?.kind!=="counter")return false;
  const reply=kanpoOptions(g,e,q).find(r=>r.card===card);
  if(!reply)return false;
  g.prompt=null;
  announce(g,e.owner,"看破");
  answer(g,q,reply);
  return true;
}
