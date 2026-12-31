import { encode, restore, restoreAsync } from "../engine/match.ts";
import { savedScenario } from "../standard/save-format.ts";
import { releasedScenarioById } from "../standard/unified-identity.ts";

export { automatic, draftBots, localDecision, startChosenProductTable, startProductTable } from "../standard/product-table.ts";

// An older game remains recoverable with its original version. Starting
// or finishing a reviewed game never rewrites the legacy slot.
export const SAVE_KEY = "opensha.identity.reviewed.v1";
export const serialize = encode;

function saveLayout(text: string) {
  const layout = releasedScenarioById(savedScenario(text));
  if (!layout) throw new Error("存档不属于当前武将池。");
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
