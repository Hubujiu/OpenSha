import { enqueueEffects } from "./atomic/stack.ts";
import {applyFlag,debitOwned} from "./atomic/apply.ts";
import {atom} from "./atomic/commands.ts";
import {recordLoss} from "./atomic/records.ts";
import {observeJudgment} from "./atomic/judgments.ts";
import {observeDelay} from "./atomic/delays.ts";
import {distanceCue} from "./atomic/intercepts.ts";
import {recordDiscard} from "./atomic/gifts.ts";
import { has,suppressedArmor } from "./abilities/loadout.ts";
import type { CardId, Slot } from "./cards.ts";
import type { EventData, Game, Option, Player, Trace, Use } from "./model.ts";
import { attached, deck, trash, table, gear, delay, hand, stored, move, receive, discard } from "./movement.ts";
import { dispatch } from "./triggers.ts";

export function trace(g: Game, data: Trace) {
  g.trace.push(data);
  if (g.trace.length > 256) g.trace.shift();
  dispatch(g, data);
}

export function pick(g: Game, actor: number, title: string, options: Option[]) {
  if (!options.length || g.players[actor].life === "dead") return;
  if (g.prompt) throw new Error("Unanswered choice before "+title);
  g.prompt = { kind: "pick", actor, title, options };
}

export function def(g: Pick<Game,"scenario">, u: Pick<Use, "card" | "as">) {
  if (!u.as) return g.scenario.cards[u.card];
  const c = g.scenario.cards.find(c => c.name === u.as);
  if (!c) throw new Error("Unknown virtual card");
  return c;
}

export function randomIndex(g: Game, length: number) {
  g.rng = (Math.imul(1664525, g.rng) + 1013904223) >>> 0;
  return Math.floor(g.rng / 4294967296 * length);
}

export function emit(g: Game, data: EventData) {
  if(data.type==="discard")recordDiscard(g,data.actor,data.card);
  if(g.scenario.training && data.type==="discard" && data.actor===g.turn.seat)g.turn.threw=true;
  // A concealed skill cannot become a public voice address later on reveal.
  if(data.type==="skill" && data.origin && g.players[data.actor]?.concealed){
    const {origin:_,...visible}=data;data=visible;
  }
  // A trusted face-down payment is not identified by the public log.
  if(g.veil && "card" in data && data.card===g.veil.card)data={...data,card:g.veil.face};
  g.events.push({ ...data, seq: ++g.sequence, turn: g.turn.number });
  if (g.events.length > 160) g.events.shift();
  recordLoss(g,g.events.at(-1)!);
  observeJudgment(g,g.events.at(-1)!);
  observeDelay(g,g.events.at(-1)!);
  if(data.type==="damage" || data.type==="loseHp")distanceCue(g,data.actor,"wound");
  if(data.type==="flip"||data.type==="link"){
    dispatch(g,{point:data.type==="flip"?"翻面后":"横置变化后",actor:data.actor,amount:+data.active});
  }
}

// The whole PRNG state travels with the game, including across reshuffles.
export function shuffle<T>(g: Game, pile: T[]) {
  for (let i = pile.length - 1; i > 0; i--) {
    const j = randomIndex(g, i + 1);
    [pile[i], pile[j]] = [pile[j], pile[i]];
  }
}

function refill(g: Game) {
  if (!g.drawPile.length && g.discardPile.length) {
    g.drawPile = g.discardPile;
    g.discardPile = [];
    if(g.turn.scraps?.length)g.turn.scraps=[];
    shuffle(g, g.drawPile);
    for (const id of g.drawPile) move(g,id,trash,deck);
    emit(g, { type: "shuffle" });
  }
}
export function takeTop(g: Game): CardId | null {
  refill(g);
  return g.drawPile.pop() ?? null;
}
export function takeBottom(g: Game): CardId | null {
  refill(g);
  return g.drawPile.shift() ?? null;
}

export function draw(g: Game, p: Player, count: number) {
  let amount = 0;
  const bottom=!!g.scenario.training && g.turn.number>0 && has(p,"存目");
  for (; amount < count; amount++) {
    const id = bottom?takeBottom(g):takeTop(g);
    if (id === null) break;
    receive(g,p,id,deck,false,bottom);
  }
  emit(g, { type: "draw", actor: p.seat, amount });
  if(amount && g.turn.number)dispatch(g,{point:"获得牌后",actor:p.seat,amount});
}

export function remove(zone: CardId[], card: CardId) {
  const index = zone.indexOf(card);
  if (index < 0) throw new Error("Card missing from zone: " + card);
  zone.splice(index, 1);
}

export function equip(g: Game, p: Player, slot: Slot, card: CardId) {
  if(p.disabled?.includes(slot))throw Error("Disabled equipment area");
  const old = p.equipment[slot];
  if (old != null) {
    debitOwned(g,p.seat,old);
  }
  remove(g.resolving, card);
  move(g,card,table,gear(p.seat));
  p.equipment[slot] = card;
  dispatch(g,{point:"装备后",actor:p.seat,card});
}

// In the reviewed deck the storage limit belongs to the equipped treasure.
// Losing it ends that use, even if it comes back in the same play phase.
// The caller decides whether the cargo follows the treasure or is discarded.
export function releaseTreasure(g:Game,p:Player) {
  const card=p.equipment.treasure;
  if(card==null)return;
  if(g.scenario.identity?.reviewed && p.seat===g.turn.seat){
    const key=g.scenario.cards[card].name;
    g.turn.flags=g.turn.flags.filter(flag=>flag!==key);
  }
  delete p.equipment.treasure;
}

/** Only the first loss of a simultaneous payment opens this window. */
export function offTurnLoss(g:Game,p:Player) {
  if(g.scenario.training && p.seat!==g.turn.seat && p.life==="alive" && has(p,"屯田"))
    enqueueEffects(g,{kind:"legacy",actor:p.seat,name:"屯田"});
}

/** Detach one physical card without moving it to a destination. */
export function detach(g: Game, p: Player, card: CardId, first=true,reason?:"discard"): number {
  if(p.fields?.includes(card)) {
    p.fields=p.fields.filter(c=>c!==card);
    return attached(p.seat);
  }
  if(first && g.scenario.training && (p.hand.includes(card) || Object.values(p.equipment).includes(card)))
    offTurnLoss(g,p);
  if(g.contest?.bonus===3 && p.seat!==g.turn.seat && p.life==="alive" &&
    !p.storage.includes(card) && !p.delays.some(d=>d.card===card)){
    const name="回流-"+p.seat;
    if(g.turn.flags.filter(f=>f===name).length<2){
      applyFlag(g,atom.flag(name));
      enqueueEffects(g,atom.draw(p.seat,1));
    }
  }
  if(reason==="discard" && g.turn.phase==="discard" && g.turn.seat===p.seat && p.hand.includes(card)){
    g.turn.compulsory=(g.turn.compulsory??0)+1;
  }else dispatch(g,{point:"失去牌后",actor:p.seat,amount:1});
  if (p.hand.includes(card)) {
    remove(p.hand, card);
    if (!p.hand.length) dispatch(g,{point:"失去最后手牌后",actor:p.seat});
    return hand(p.seat);
  }
  if (p.storage.includes(card)) { remove(p.storage,card); return stored(p.seat); }
  const i = p.delays.findIndex(d => d.card === card);
  if (i >= 0) { p.delays.splice(i, 1); return delay(p.seat); }
  const slot = (Object.keys(p.equipment) as Slot[]).find(k => p.equipment[k] === card);
  if (!slot) throw new Error("Missing owned card " + card);
  if (slot === "treasure") {
    releaseTreasure(g,p);
    for (const id of p.storage) discard(g,id,stored(p.seat));
    p.storage = [];
  } else delete p.equipment[slot];
  dispatch(g,{point:"离开装备区后",actor:p.seat,card});
  if (g.scenario.cards[card].name === "白银狮子" && p.hp < p.maxHp && !suppressedArmor(g,p)) {
    enqueueEffects(g,atom.heal(p.seat,1));
  }
  return gear(p.seat);
}

export function settle(g: Game, card: CardId) {
  if (g.resolving.includes(card)) {
    remove(g.resolving, card);
    discard(g,card,table);
  }
}

export function clearZones(g: Game, p: Player) {
  if(p.escrow?.length){
    for(const id of p.escrow)discard(g,id,attached(p.seat));
    p.escrow=[];
  }
  if(p.fields?.length){
    for(const id of p.fields)discard(g,id,attached(p.seat));
    p.fields=[];
  }
  for (const id of p.hand) discard(g,id,hand(p.seat));
  for (const id of p.storage) discard(g,id,stored(p.seat));
  for (const id of Object.values(p.equipment)) discard(g,id,gear(p.seat));
  releaseTreasure(g,p);
  for (const d of p.delays) discard(g,d.card,delay(p.seat));
  p.hand = [];
  p.storage = [];
  p.delays = [];
  p.equipment = {};
}
