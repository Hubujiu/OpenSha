import { localRulePack } from "../content/selected.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { encode, newMatch, restore, submit, trySubmit } from "../engine/match.ts";
import type { Match, Submission } from "../engine/match.ts";
import type { Action } from "../engine/model.ts";
import { perspective } from "../engine/view.ts";
import { identity } from "../standard/identity.ts";
import { contest,contestById,forms } from "../standard/contest.ts";
import type { General,Scenario } from "../engine/cards.ts";
import { sealScenario } from "../engine/ruleset/pack.ts";
import type { Contest } from "../engine/contest/types.ts";

export const SAVE_KEY = "opensha.identity.v1";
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
export const layoutName = (index: number) => index>=6 ? forms[lineup[index-6]][0] :
  index === 5 ? "8 人双内" : (4 + index) + " 人";
export const serialize = encode;
export const layoutIndex=(s:Scenario)=>layouts.findIndex(l=>s.contest ? s.contest===l.contest : s.id===l.id);

export function load(text: string) {
  if (text.length > 12_000_000) throw new Error("Save too large");
  const { scenario } = JSON.parse(text);
  const layout = layouts.find(l => l.id === scenario)??contestById(scenario,localRulePack);
  if (!layout) throw new Error("Unknown save format");
  return restore(layout, text);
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
export function localDecision(m: Match, input?: Action, nominee?:General|null): Submission {
  const prompt = m.state.prompt;
  if (!prompt) return {accepted:false,match:m,reason:"Match has ended"};
  try {
    const action = input ?? chooseBotAction(perspective(m.state,prompt.actor));
    const decision = trySubmit(m,action);
    if (!decision.accepted) return decision;
    const next=draftBots(decision.match);
    return {accepted:true,match:nominee && m.state.draft ? deployNominee(next,nominee) : next};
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

// A nomination is a local opening preference. Accept only a normal deal
// offering that hero to this seat. The save remains an ordinary seed and
// legal choices, including in modes with faction or first-seat restrictions.
export function nominatedTable(index:number,seed:number,opener:number,hero:General) {
  for(let i=0;i<256;i++){
    const game=startTable(index,(seed+Math.imul(i,0x9e3779b9))>>>0,opener);
    const v=perspective(game.state,0);
    // In relay and tandem reserve a private recruit so the player still
    // decides all contested picks. The opponent cannot take this hero.
    const pool=v.contest?.bidding?v.contest.recruits:v.candidates;
    if(pool.some(h=>h.name===hero.name))return deployNominee(game,hero);
  }
  throw new Error("No compatible opening");
}

function deployNominee(game:Match,hero:General) {
  if(!game.state.draft)return game;
  const v=perspective(game.state,0);
  if(v.prompt?.kind!=="draft" || v.contest?.bidding || v.players[0].general)return game;
  const index=v.candidates.findIndex(h=>h.name===hero.name);
  const pick=v.actions.find(a=>a.type==="choose" && a.index===index);
  if(!pick)throw new Error("Reserved general missing");
  return draftBots(submit(game,pick));
}
