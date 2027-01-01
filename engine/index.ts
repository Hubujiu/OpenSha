/** Platform-independent entry points. Internal reducers are deliberately
 * omitted: external callers advance a game through validated actions only. */
export { createGame, act } from "./game.ts";
export { newMatch, submit, trySubmit, encode, restore, restoreAsync, SAVE_VERSION } from "./match.ts";
export { perspective } from "./view.ts";
export { chooseBotAction } from "./bot.ts";
export { checkState } from "./invariants.ts";
export { legalActions, fallback, distance, handLimit, reach, attackRange, turnLimit, seatOrder } from "./rules.ts";
export { phases, phaseName, useTimings } from "./model.ts";
export { isBlack, pip } from "./cards.ts";
export type { Card, CardId, General, Nature, Role, Scenario, Seat, Slot, Suit } from "./cards.ts";
export type { Action, Effect, Game, GameEvent, Phase, Player, Prompt, Timing, Trace, Turn } from "./model.ts";
export type { Match, Submission } from "./match.ts";
export type { Contest,Plan } from "./contest/types.ts";
export type { ContestView } from "./contest/public.ts";
export type { Perspective, VisiblePlayer } from "./view.ts";
export { readPack, readTable, definePack, asFace, actOn, askOwner, sequence, when } from "./ruleset/pack.ts";
export type { Definition } from "./ruleset/pack.ts";
export { agenda, modify, snapshot } from "./ruleset/core.ts";
export type { Pack, Rule, Key, View, Signal, Program, Guard, Operation, Edit as Modifier, Observation } from "./ruleset/language.ts";
