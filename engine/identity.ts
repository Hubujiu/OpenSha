import { rankOffers } from "./draft.ts";
import {openingDebit} from "./abilities/training.ts";
import { enqueueEffects, retainEffects } from "./atomic/stack.ts";
import {hostStatus} from "./atomic/status-boundaries.ts";
import {applyDraw,debitOwned} from "./atomic/apply.ts";
import {atom} from "./atomic/commands.ts";
import {distanceCue} from "./atomic/intercepts.ts";
import {openingVoices,deathVoices,resultVoices} from "./voice-origin.ts";
import {returnOnDeath} from "./atomic/reserves.ts";
import { returnSkill } from "./abilities/seizure.ts";
import { creditDeath } from "./abilities/endurance.ts";
import { releaseCamp } from "./abilities/camp.ts";
import { dropRage } from "./abilities/loadout.ts";
import { clearSky,openingStars } from "./abilities/weather.ts";
import { chooseFate } from "./abilities/sentence.ts";
import { openingMasks } from "./abilities/masks.ts";
import { openingWrits } from "./abilities/writ.ts";
import { silence } from "./abilities/maneuvers.ts";
import { inherit } from "./abilities/economy.ts";
import { spend } from "./usage.ts";
import { openContest,chooseContest } from "./contest/opening.ts";
import { contestDeath } from "./contest/verdict.ts";
import { unwind } from "./triggers.ts";
import type { Seat } from "./cards.ts";
import {finishProcessing} from "./atomic/materials.ts";
import { tick } from "./schedule.ts";
import { initialHp, lifeCode, results, roleCode } from "./codes.ts";
import { rule } from "./vm.ts";
import { updateVitals } from "./health.ts";
import type { Game, Player, Result } from "./model.ts";
import { seatOrder } from "./rules.ts";
import {hostCards} from "./atomic/card-boundaries.ts";
import {emit,shuffle,trace} from "./zones.ts";

export function prepareDraft(g: Game) {
  if(g.scenario.contest) return openContest(g);
  const config = g.scenario.identity;
  if (!config) return deal(g);
  const roles = [...config.roles];
  shuffle(g, roles);
  for (const p of g.players) p.role = roles[p.seat];
  g.first = roles.indexOf("主公");
  const all = [...config.generals];
  shuffle(g, all);
  if (config.reviewed) g.draft = rankOffers(g, all);
  else {
    const perSeat = Math.min(3, Math.floor(all.length / g.players.length));
    g.draft = { pool: g.players.map(() => all.splice(0, perSeat)), order: seatOrder(g, g.first) };
  }
  g.prompt = { kind: "draft", actor: g.first };
}

export function chooseGeneral(g: Game, actor: Seat, index: number) {
  if(g.contest) return chooseContest(g,actor,index);
  const draft = g.draft!;
  const p = g.players[actor];
  const chosen = draft.pool[actor][index];
  p.general = chosen;
  if (g.scenario.identity?.reviewed)
    draft.pool = draft.pool.map(row => row.filter(h => h.versionKey !== chosen.versionKey));
  const voiceOrigins=openingVoices(g);
  emit(g, { type: "selected", actor,...(voiceOrigins.length?{voiceOrigins}:{}) });
  draft.order.shift();
  if (draft.order.length) {
    g.prompt = { kind: "draft", actor: draft.order[0] };
    return;
  }
  g.draft = null;
  deal(g);
}

function deal(g: Game) {
  hostCards(g,"deal");
  for (const seat of seatOrder(g, g.first)) {
    const p = g.players[seat];
    if (p.general && g.scenario.identity) p.maxHp = p.hp = initialHp(p.general.hp,p.role!,g.players.length);
    const debit=openingDebit(g,p);
    if(debit)updateVitals(g,p,"loseHp",debit);
    applyDraw(g,atom.draw(p.seat,g.scenario.initialHand));
  }
  for(const p of g.players)distanceCue(g,p.seat,"opening");
  enqueueEffects(g,{ kind: "start", seat: g.first });
  if(g.scenario.training){
    openingWrits(g);
    openingStars(g);
    // Stack order matters. Every other opening prompt observes a declared mask.
    openingMasks(g);
  }
}

export function finish(g: Game, result: Result, winners: Seat[]) {
  if(g.scenario.training)returnSkill(g);
  delete g.players[g.turn.seat].breaches;
  g.result = result;
  g.winners = winners;
  g.prompt = null;
  if (g.turn.pending) spend(g,"fizzle");
  unwind(g);
  g.extraTurns = [];
  if(g.scenario.training)for(const p of g.players){delete p.finalBlow;delete p.pressure}
  finishProcessing(g,"terminal");
  const voiceOrigins=resultVoices(g,result,winners);
  emit(g, { type: "result", winner: result,...(voiceOrigins.length?{voiceOrigins}:{}) });
}

// Identity victory is checked immediately upon death, before rewards and
// before any remaining targets. Dead loyalists still share a lord victory.
export function identityOutcome(g: Game) {
  const alive = g.players.filter(p => p.life !== "dead");
  const code = rule("outcome", Number(g.players[g.first].life !== "dead"), alive.length,
    alive.filter(p => p.role === "反贼").length, alive.filter(p => p.role === "内奸").length);
  const winner = results[code];
  if (winner) finish(g, winner, g.players.filter(p =>
    rule("winner",code,roleCode[p.role!],lifeCode[p.life]) === 1).map(p=>p.seat));
}

export function fall(g: Game, p: Player, source: Seat | null) {
  retainEffects(g,e=>e.kind !== "rescue" || e.target !== p.seat);
  if(g.scenario.training && chooseFate(g,p,source))return;
  if(g.fate?.stage==="doomed" && g.fate.target===p.seat){
    g.fate={...g.fate,stage:"dead"};
    p.hp=Math.min(0,p.hp);
    p.life="dead";
    g.changes[p.seat].push({kind:8,amount:0});
  }else updateVitals(g,p,"death",0);
  if(g.scenario.training)returnSkill(g,p.seat);
  if(g.camp)releaseCamp(g,p);
  if(p.strategy!=null)delete p.strategy;
  if(p.rage!=null)dropRage(p);
  if(g.sky)clearSky(g,p);
  tick(g,"death",p.seat);
  trace(g, { point: "死亡", actor: p.seat, target:source });
  hostStatus(g,p.seat,"death");
  const voiceOrigins=deathVoices(g,p);
  emit(g, { type: "death", actor: p.seat,...(voiceOrigins.length?{voiceOrigins}:{}) });
  returnOnDeath(g,p);
  if(g.contest) contestDeath(g,p,source);
  if (g.scenario.identity) {
    const start = g.transfers.length;
    const credit = source !== null && g.players[source].life === "alive" ? source : null;
    identityOutcome(g);
    const killer = credit === null ? null : g.players[credit];
    const award = rule("reward",results.findIndex(name=>name===g.result),killer ? roleCode[killer.role!] : 4,roleCode[p.role!]);
    if (killer && award === 1) applyDraw(g,atom.draw(killer.seat,3));
    if (killer && award === 2) {
      emit(g, { type: "penalty", actor: killer.seat });
      for (const card of [...killer.hand, ...Object.values(killer.equipment)]) {
        debitOwned(g,killer.seat,card);
      }
    }
    // A decisive death may already have swept the processing zone. Such
    // cleanup is separate from award transfers, which must then be empty.
    g.deaths.push({victim:p.seat,credit,start,stop:g.result === null ? g.transfers.length : start});
  }
  if(g.scenario.training){silence(g,p,source);creditDeath(g,p,source);inherit(g,p)}
  hostCards(g,"death",p.seat);
}
