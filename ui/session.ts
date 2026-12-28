import { pilotIdentity,pilotKeys } from "../standard/hero-pilot.ts";
import { productHero } from "../standard/product-heroes.ts";
import { localRulePack } from "../content/selected.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { encode, newMatch, restore, restoreAsync, submit, trySubmit } from "../engine/match.ts";
import type { Match, Submission } from "../engine/match.ts";
import type { Action } from "../engine/model.ts";
import { perspective } from "../engine/view.ts";
import { identity } from "../standard/identity.ts";
import { contest,contestById,forms } from "../standard/contest.ts";
import type { Scenario } from "../engine/cards.ts";
import { sealScenario } from "../engine/ruleset/pack.ts";
import type { Contest } from "../engine/contest/types.ts";

export const SAVE_KEY = "opensha.identity.v1";
export const PRODUCT_LAYOUT_INDEX = 1;
export const groups=["身份","对决","军阵","合战","奇局","演阵"];
export const lineup:Contest[]=[
  "duel","relay","tandem","surge","pairs","reserves",
  "squads","command","banner","crossing","fort","race",
  "landlord","allies","siege","warlord","factions","court",
  "stratagem","triad","chess","melee","streak","pact",
  "auction","openFactions","mixedFactions","adaptive","chessLeader","chessWing",
];
export const layouts = [4, 5, 6, 7, 8].map(n => identity(n)).concat(identity(8, true))
  .map(s=>localRulePack === undefined ? s : sealScenario({...s,rulePack:localRulePack}))
  .concat(lineup.map(key=>contest(key,localRulePack)));
const pilotKey=(id:string)=>pilotKeys.find(key=>id==="identity-pilot-1-5-"+key);
export const layoutName = (index: number) => index>=6 ? forms[lineup[index-6]][0] :
  index === 5 ? "8 人双内" : (4 + index) + " 人";
export const serialize = encode;
export const layoutIndex=(s:Scenario)=>pilotKey(s.id)?1:layouts.findIndex(l=>s.contest ? s.contest===l.contest : s.id===l.id);

function saveLayout(text: string) {
  if (text.length > 12_000_000) throw new Error("Save too large");
  const { scenario } = JSON.parse(text);
  const key=pilotKey(scenario);
  const layout = key?pilotIdentity(5,key,localRulePack):layouts.find(l => l.id === scenario)??contestById(scenario,localRulePack);
  if (!layout) throw new Error("Unknown save format");
  return layout;
}

export function load(text: string) {
  return restore(saveLayout(text), text);
}

export async function loadAsync(text: string) {
  return restoreAsync(saveLayout(text), text);
}

// Serialize writes even on hosts with asynchronous storage. If a fast bot
// reached several newer decisions in the meantime, persist only the latest.
export function saveQueue(write: (text: string | null) => Promise<unknown>, report: (notice: string) => void) {
  let queued: string | null | undefined;
  let busy = false;
  return async (text: string | null) => {
    queued = text;
    if (busy) return;
    busy = true;
    try {
      while (queued !== undefined) {
        const next = queued;
        queued = undefined;
        try {
          await write(next);
          report("");
        } catch {
          report(next == null ? "未能清除已结束的存档。" : "本机存档失败，退出应用会丢失进度。");
        }
      }
    } finally {
      busy = false;
    }
  };
}

export function automatic(m: Match) {
  const q = m.state.prompt;
  if (!q) return m;
  return submit(m, chooseBotAction(perspective(m.state, q.actor)));
}

// A human choice and the rest of the hidden draft publish atomically.
// On failure retain the snapshot the user was looking at before this call.
export function localDecision(m: Match, input?: Action): Submission {
  const prompt = m.state.prompt;
  if (!prompt) return {accepted:false,match:m,reason:"Match has ended"};
  try {
    const action = input ?? chooseBotAction(perspective(m.state,prompt.actor));
    const decision = trySubmit(m,action);
    if (!decision.accepted) return decision;
    return {accepted:true,match:draftBots(decision.match)};
  } catch (error) {
    return {accepted:false,match:m,reason:error instanceof Error ? error.message : String(error)};
  }
}

export function draftBots(m: Match) {
  while (m.state.draft && m.state.prompt?.actor !== 0) m = automatic(m);
  return m;
}

export function startTable(index: number, seed: number,opener=0) {
  const game=layouts[index];
  if(opener && game.contest!=="auction")throw new Error("Unexpected bid");
  return draftBots(newMatch(opener?contest("auction",localRulePack,opener):game, seed));
}

export function startProductTable(seed: number) {
  return startTable(PRODUCT_LAYOUT_INDEX, seed);
}

/** Seat zero chooses a public catalog version through an ordinary, valid
 * draft. Each extended version keeps its already verified 25+1 scenario.
 * Only the seed changes until the requested hero is among our candidates;
 * neither a draft pool nor a completed game is patched after creation. */
export function startChosenProductTable(versionKey: string, seed: number) {
  const hero = productHero(versionKey);
  const game = hero.extended ? pilotIdentity(5, versionKey, localRulePack) : layouts[PRODUCT_LAYOUT_INDEX];
  for (let offset = 0; offset < 256; offset++) {
    const match = draftBots(newMatch(game, (seed + offset) >>> 0));
    const view = perspective(match.state, 0);
    const index = view.candidates.findIndex(h => hero.extended
      ? h.versionKey === versionKey : h.versionKey === undefined && h.name === hero.general.name);
    if (index < 0) continue;
    const chosen = localDecision(match, view.actions[index]);
    if (!chosen.accepted) throw new Error(chosen.reason);
    return chosen.match;
  }
  throw new Error("未能为所选武将创建开局，请重试。");
}
