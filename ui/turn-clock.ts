import { signal } from "nsh";
import type { Match } from "../engine/match.ts";

export type TurnClock = ReturnType<typeof turnClock>;

// One budget per decision. Reopening the same prompt after inspecting a
// general, backgrounding or switching menus resumes the remaining time.
export function turnClock() {
  const fraction = signal(1), seconds = signal(0);
  let current: Match | undefined, total = 0, left = 0;
  function run(m: Match, fast: boolean, expire: (human: boolean) => void) {
    const q = m.state.prompt!;
    const human = !fast && q.actor === 0;
    const budget = human ? (q.kind === "play" ? 30000 : 15000)
      : fast || m.state.players[0].life === "dead" ? 65 : q.kind === "play" ? 540 : 300;
    if (current !== m || total !== budget) {
      current = m;
      total = left = budget;
    }
    const deadline = Date.now() + left;
    const remaining = () => Math.min(total, Math.max(0, deadline - Date.now()));
    const update = () => {
      const ms = remaining();
      fraction.set(ms / total);
      seconds.set(human ? Math.ceil(ms / 1000) : 0);
    };
    update();
    const tick = setInterval(update, human ? 250 : 55);
    const end = setTimeout(() => expire(human), left);
    return () => {
      clearInterval(tick);
      clearTimeout(end);
      left = remaining();
    };
  }
  return { run, fraction, seconds };
}
