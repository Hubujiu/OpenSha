import {reserveFor} from "./skill-dsl/reserve-book.ts";
import {collection} from "./skill-dsl/field-book.ts";
import { supported } from "./abilities/defiance.ts";
import type { Game } from "./model.ts";
import { fallback, discardOptions, legalActions, sameAction } from "./rules.ts";
import { authorize, command, project } from "./kernel.ts";
import { def } from "./zones.ts";
import { outsideDeck } from "./deck.ts";
import { checkContest } from "./contest/check.ts";

/** Development assertions for snapshots at a decision boundary or game over. */
export function checkState(g: Game) {
  function check(ok: unknown, what: string) {
    if (!ok) throw new Error(`${g.scenario.id} seed=${g.seed} step=${g.revision}: ${what}`);
  }
  const ids = [...outsideDeck(g.scenario.identity?.reviewed), ...g.drawPile, ...g.discardPile, ...g.resolving];
  const q = g.prompt;
  const deck = g.scenario.cards;
  if(g.scenario.contest) checkContest(g);
  check(Number.isSafeInteger(g.revision) && g.revision >= 0, "revision");
  check(g.players.length === g.scenario.seats.length && g.players.every((p,i) => p.seat === i), "seat identity");
  check(g.events.every((e,i) => e.seq === g.sequence - g.events.length + i + 1 && e.turn <= g.turn.number), "event order");
  if (g.scenario.identity) {
    const roles = g.players.map(p=>p.role).sort();
    check(g.players[g.first].role === "主公" && roles.join() === [...g.scenario.identity.roles].sort().join(), "role layout");
    if (g.draft) check(q?.kind === "draft" && q.actor === g.draft.order[0] && g.turn.number === 0, "draft order");
  }
  for (const p of g.players) {
    for (const [slot, id] of Object.entries(p.equipment)) {
      const e = deck[id].effect;
      check(e.kind === "equipment" && e.slot === slot, "equipment slot");
    }
    check(!p.disabled?.some(slot=>p.equipment[slot]!=null) && (!p.noJudge || !p.delays.length),"disabled zone");
    const delayed = p.delays.map(d => def(g, d));
    check(delayed.every(c => c.effect.kind === "delay") &&
      new Set(delayed.map(c => c.name)).size === delayed.length, "delay zone");
    const owned = [...p.hand, ...p.storage, ...p.fields??[], ...p.escrow??[], ...Object.values(p.equipment), ...p.delays.map(d => d.card)];
    ids.push(...owned);
    const deposit=g.reserveStock?.holder===p.seat?g.reserveStock:undefined;
    const post=deposit&&reserveFor("playStart",g.players[deposit.owner]?.general?.versionKey);
    check((p.escrow?.length??0)===(deposit?.cards.length??0) &&
      (!deposit || (post && deposit.id===post.id && deposit.owner!==p.seat &&
       deposit.cards.every((id,j)=>p.escrow?.[j]===id && g.scenario.cards[id].suit===post.put[4]))),"invalid deposit");
    check(!p.fields?.length || !!g.scenario.training || !!collection(p.general?.versionKey) || !!reserveFor("closing",p.general?.versionKey), "unexpected attachment");
    check(!p.storage.length || p.equipment.treasure != null, "missing treasure");
    check(Number.isInteger(p.hp) && Number.isInteger(p.maxHp) && p.maxHp >= 0 &&
      p.hp <= p.maxHp && ((p.hp > 0) === (p.life === "alive") || p.life==="alive" && supported(g,p)), "life and hp");
    check(Number.isInteger(p.shield) && p.shield >= 0, "shield");
    if (p.life === "dead") check(!owned.length && !p.shield && !p.linked && !p.faceDown, "dead seat");
    if (p.life === "dying" && g.result === null) check((q?.kind === "rescue" && q.target === p.seat) ||
      (q?.kind==="pick" && q.options.length>0 && q.options.every(o=>o.steps.some(e=>
        e.kind==="sentence" && e.actor===p.seat ||
        e.kind==="bluff" && e.origin.kind==="rescue" && e.origin.target===p.seat))) ||
      g.stack.some(e => (e.kind === "rescue" || e.kind==="distress") && e.target === p.seat), "missing rescue");
  }
  const seen = new Set(ids);
  check(ids.length === deck.length && deck.every((_, i) => seen.has(i)), "lost or duplicated card");
  check(new Set(g.market).size === g.market.length && g.market.every(id => g.resolving.includes(id)), "invalid market card");
  check(g.turn.attacks >= 0, "attack count");
  if (g.result !== null) {
    check(!q && !g.stack.length && !g.resolving.length && !legalActions(g).length, "terminal state");
    if (typeof g.result === "number" && !g.contest) {
      const living = g.players.filter(p => p.life === "alive");
      check(living.length && living.every(p => p.team === g.result), "wrong team won");
    } else if (g.scenario.identity) {
      const alive = g.players.filter(p=>p.life !== "dead");
      const lord = g.players[g.first].life !== "dead";
      const spy = alive.length === 1 && alive[0].role === "内奸";
      const winners = g.players.filter(p=>g.result === "主忠" ? p.role === "主公" || p.role === "忠臣" :
        g.result === "内奸" ? p.life !== "dead" && p.role === "内奸" : p.role === "反贼");
      check(g.result === "主忠" ? lord && alive.every(p=>p.role==="主公" || p.role==="忠臣") :
        g.result === "内奸" ? !lord && spy : g.result === "反贼" && !lord && !spy, "identity result");
      check(winners.length === g.winners.length && winners.every(p=>g.winners.includes(p.seat)), "identity winners");
    }
    return;
  }
  if (!q) throw new Error("Missing prompt");
  check(g.winners.length === 0, "premature winners");
  check(g.players[q.actor].life !== "dead" && (q.kind === "draft" || g.stack.length), "invalid priority seat");
  const actions = legalActions(g);
  const witness = fallback(g);
  check(witness && actions.some(a=>sameAction(a,witness)),"missing fallback action");
  if (witness && g.scenario.identity) authorize(project(g),command(witness));
  check(actions.length && actions.every(a => a.actor === q.actor && a.at === g.revision), "empty or stale actions");
  if (q.kind === "draft" || q.kind === "pick") {
    check(actions.every(a => a.type === "choose"), "invalid option");
  } else if (q.kind === "play" || q.kind === "discard") {
    check(g.turn.phase === q.kind && g.turn.seat === q.actor && !g.resolving.length, "wrong phase");
    if (q.kind === "discard") {
      const p = g.players[q.actor];
      check(q.count > 0 && q.count === p.hand.length - discardOptions(g,p).allowance, "discard count");
    }
  } else {
    check(actions.some(a => a.type === "respond" || a.type === "activate") && actions.some(a => a.type === "pass"), "invalid response");
  }
}
