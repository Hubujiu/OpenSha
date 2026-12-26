import { localRulePack } from "../content/selected.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { encode, newMatch, restore, submit, trySubmit } from "../engine/match.ts";
import type { Match, Submission } from "../engine/match.ts";
import type { Action } from "../engine/model.ts";
import { perspective } from "../engine/view.ts";
import { identity } from "../standard/identity.ts";

export const SAVE_KEY = "opensha.identity.v1";
export const layouts = [4, 5, 6, 7, 8].map(n => identity(n)).concat(identity(8, true))
  .map(s=>localRulePack === undefined ? s : {...s,rulePack:localRulePack});
export const layoutName = (index: number) => index === 5 ? "8 人双内" : (4 + index) + " 人";
export const serialize = encode;

export function load(text: string) {
  if (text.length > 12_000_000) throw new Error("Save too large");
  const { scenario } = JSON.parse(text);
  const layout = layouts.find(l => l.id === scenario);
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

export function startTable(index: number, seed: number) {
  return draftBots(newMatch(layouts[index], seed));
}
