import {matchMarks} from "./ruleset/marks.ts";
import { enqueueEffects, peekEffect, popEffect } from "./atomic/stack.ts";
import {hostStatus} from "./atomic/status-boundaries.ts";
import {requireResult} from "./atomic/projection.ts";
import {atom} from "./atomic/commands.ts";
import {enqueueTurn,applyDraw,announceSkill,applyFlag,debitOwned,discardOwned} from "./atomic/apply.ts";
import {saveReturnSources} from "./atomic/gift-return.ts";
import {requestGift,startingGifts,followGifts,expireGifts} from "./atomic/gifts.ts";
import {orderBoundary} from "./atomic/records.ts";
import {eventRules} from "./atomic/events.ts";
import {skipPhase} from "./atomic/queries.ts";
import {offerSkip,recordPhase} from "./atomic/phase-offer.ts";
import {openingDeck} from "./deck.ts";
import {damageOffer,queueEndOffers,resumeOffer} from "./atomic/offers.ts";
import {scheduleThreshold,damageField,releaseAll,fieldWindow} from "./atomic/fields.ts";
import {closeWards} from "./atomic/challenges.ts";
import {offerGate} from "./atomic/intercepts.ts";
import {finishScraps} from "./atomic/suits.ts";
import {distinctFor} from "./skill-dsl/suit-book.ts";
import {deferDiscards,openClearing} from "./atomic/delays.ts";
import {trackPlacement} from "./atomic/delay-ledger.ts";
import {reuseUse} from "./atomic/delay-check.ts";
import {historyReady,closeHistory,turnFlag} from "./atomic/history.ts";
import {exchangeFor} from "./skill-dsl/stock-book.ts";
import {askGather,finishExchange} from "./atomic/stocks.ts";
import {completeBatch,oneDiscard} from "./atomic/refunds.ts";
import {atTurnClose,offerBalance,offerRecord,postAtPlay} from "./atomic/reserves.ts";
import {startProgress,prepareProgress,rewardWindow,countPayment} from "./atomic/progress.ts";
import {startStrikes} from "./atomic/strikes.ts";
import {linkAtOpening} from "./atomic/reactions.ts";
import {offerIntervention} from "./atomic/sequences.ts";
import {visitPhase} from "./phase-hooks.ts";
import {offerComparison} from "./atomic/claims.ts";
import {checkCredits} from "./atomic/claim-check.ts";
import {isTrialFlag} from "./skill-dsl/judgment-book.ts";
import {openVisit} from "./atomic/collections.ts";
import {stagedPhase} from "./atomic/staged.ts";
import {skipClaim} from "./atomic/decisions.ts";
import { returnSkill } from "./abilities/seizure.ts";
import { creditDiscard,planPursuit } from "./abilities/endurance.ts";
import { enterCamp } from "./abilities/camp.ts";
import { clearSky } from "./abilities/weather.ts";
import { matchCards } from "./abilities/deposits.ts";
import { beginBluff } from "./abilities/bluff.ts";
import { afterPlay,afterPaymentPhase,beforeDiscard } from "./abilities/authority.ts";
import { beforePhase } from "./abilities/maneuvers.ts";
import { frameUse } from "./conversions.ts";
import { skipPlay } from "./abilities/awakening.ts";
import { afterDiscard as reclaim } from "./abilities/control.ts";
import { activeName, activeRules, drawCount, snapshot } from "./ruleset/core.ts";
import { dispatch,takeExpectation } from "./triggers.ts";
import { statusChange } from "./status.ts";
import { branchContest } from "./contest/types.ts";
import { certifyContest,checkContest } from "./contest/check.ts";
import { advanceContest } from "./contest/verdict.ts";
import { askSupport,beginContestTurn, contestPhase, contestActivation } from "./contest/events.ts";
import { prepareScenario } from "./cards.ts";
import type { Scenario, Seat } from "./cards.ts";
import { resolveEffect } from "./effects.ts";
import { answer } from "./responses.ts";
import { commit } from "./use.ts";
import { phases } from "./model.ts";
import type {Action,Game,Phase,Player,Turn} from "./model.ts";
import { assistants, seatOrder, has, legalMenu, sameAction, discardOptions } from "./rules.ts";
import {matchesConversion} from "./card-forms.ts";
import { specialDraw } from "./abilities/economy.ts";
import { phaseTraits } from "./traits.ts";
import {emit,trace} from "./zones.ts";
import { chooseGeneral, finish, prepareDraft } from "./identity.ts";
import { tick } from "./schedule.ts";
import { spend } from "./usage.ts";
import { specialPhase,skippedPhase } from "./abilities/reactions.ts";
import { startTalent } from "./abilities/actions.ts";
import { certifyTrial } from "./abilities/certify.ts";
import { rule } from "./vm.ts";
import { authorize, certify, checkFrame, checkOpening, command, project, receiptsAfter } from "./kernel.ts";

function turn(seat: Seat, number: number, round: number): Turn {
  return { seat, anchor:seat, number, round, phase: "prepare", skipped: [], attacks: 0, wine: false, drank: false, pending: false, extra: false, flags: [] };
}

function begin(g: Game, seat: Seat, extra = false) {
  const p = g.players[seat];
  tick(g,extra ? "extra" : "normal",seat);
  if (p.life === "dead") return;
  if(g.scenario.training && g.players[g.turn.seat].withheld)returnSkill(g,g.turn.seat);
  if(g.sky)clearSky(g,p);
  delete g.players[g.turn.seat].breaches;
  const anchor = g.turn.anchor;
  if(g.players[g.turn.seat].finalBlow)delete g.players[g.turn.seat].finalBlow;
  startStrikes(g);
  if(g.turn.number===0 && g.scenario.identity){
    startingGifts(g);
    startProgress(g);
  }
  delete g.useRecord;
  delete g.expansion;
  delete g.phasePlan;
  delete g.stockObligation;
  delete g.materialGate;
  for(const t of g.players)if(t.heldExempt)delete t.heldExempt;
  // Expirations explain missing offers only within their turn. A single
  // choice can exhaust the last target and advance straight to the next turn.
  delete g.discardOffers;
  delete g.expiredDiscards;
  g.turn = turn(seat, g.turn.number + 1, g.turn.round || 1);
  delete g.discardBatch;
  g.turn.extra = extra;
  g.ruleMarks = matchMarks(g.rules.rules,g.ruleMarks);
  if (extra) g.turn.anchor = anchor;
  emit(g, { type: "turn", actor: seat });
  if(p.general?.versionKey)stagedPhase(g,p,"start");
  if(g.scenario.training)enterCamp(g,p);
  if(g.contest) beginContestTurn(g,p);
  if (!extra) enqueueEffects(g,{ kind: "next", after: seat });
  atTurnClose(g);
  if(g.scenario.training)planPursuit(g);
  if(g.masks?.owner===seat)enqueueEffects(g,{kind:"mask",actor:seat,name:"回合结束"});
  if(g.camp?.holder===seat && g.camp.owner!==seat)enqueueEffects(g,{kind:"camp",actor:seat,collect:true});
  if(g.scenario.training)enqueueEffects(g,{kind:"closeOrders",actor:seat});
  orderBoundary(g,seat);
  if(g.scenario.training && has(p,"放权"))enqueueEffects(g,{kind:"legacy",actor:seat,name:"放权"});
  dispatch(g,{point:"回合结束时",actor:seat});
  if (p.faceDown) {
    statusChange(g,seat,"faceUp");
    for (const phase of phases) {
      tick(g,"phase",phases.indexOf(phase));
      g.turn.phase = phase;
      emit(g, { type: "skip", actor: seat, phase });
      if(g.scenario.training)skippedPhase(g,p,phase);
    }
    return;
  }
  // Stack order is the reverse of play order. A phase may place effects on
  // top, but it never needs to call another phase, even after a skipped turn.
  for (const phase of [...phases].reverse()) enqueueEffects(g,{ kind: "phase", phase });
  dispatch(g,{point:"回合开始时",actor:seat});
  if(g.notifiedRound!==g.turn.round){
    g.notifiedRound=g.turn.round;
    dispatch(g,{point:"轮次开始时",actor:seat,amount:g.turn.round});
  }
  if(g.turn.number===1)for(const actor of seatOrder(g,seat).reverse())dispatch(g,{point:"登场",actor});
  if(g.masks?.owner===seat)enqueueEffects(g,{kind:"mask",actor:seat,name:"回合开始"});
}

function resume(g: Game) {
  const { seat, phase } = g.turn;
  const p = g.players[seat];
  if (p.life !== "alive") return;
  if (phase === "play") {
    if(g.scenario.training && g.turn.flags.includes("魄袭停牌")){
      dispatch(g,{point:"出牌阶段结束时",actor:seat});
      afterPlay(g,p);
    }else g.prompt = { kind: "play", actor: seat };
  }
  if (phase === "discard") {
    const count = rule("overflow",p.hand.length,discardOptions(g,p).allowance);
    if (count > 0) { completeBatch(g,discardOptions(g,p).allowance);g.prompt = { kind: "discard", actor: seat, count }; }
  }
}

function enter(g: Game, phase: Phase, checked = false, query?:number) {
  if(query!==undefined)recordPhase(g,phase,checked,query);
  const actor = g.turn.seat;
  const p = g.players[actor];
  if (p.life !== "alive") {
    tick(g,"phase",phases.indexOf(phase));
    g.turn.phase = phase;
    return;
  }
  if(!checked && g.scenario.training && (beforePhase(g,p,phase) || phase==="play" && skipPlay(g,p)))return;
  const skip=phase==="discard" && !checked && !g.turn.skipped.includes(phase) && skipPhase(p,g.turn.flags,phase);
  if(skip){
    offerSkip(g,skip);
    return;
  }
  tick(g,"phase",phases.indexOf(phase));
  g.turn.phase = phase;
  // Discard is one mandatory countdown. Observers see its aggregate
  // only after the clock exited that boundary, before end-phase skills.
  const afterDiscard=()=>{
    if(phase!=="end" || g.turn.skipped.includes("discard"))return;
    delete g.discardBatch;
    const amount=g.turn.compulsory??0;
    if(g.scenario.training){reclaim(g,p);afterPaymentPhase(g,p)}
    dispatch(g,{point:"弃牌阶段结束时",actor,amount});
    if(amount)dispatch(g,{point:"失去牌后",actor,amount});
  };
  if(phase==="draw"&&skipClaim(g,actor)){
    if(!g.turn.skipped.includes(phase))g.turn.skipped.push(phase);
  }
  if (g.turn.skipped.includes(phase)) {
    afterDiscard();
    emit(g, { type: "skip", actor, phase });
    if(g.scenario.training)skippedPhase(g,p,phase);
    return;
  }
  if(phase==="play" && p.general?.versionKey){
    const version=p.general.versionKey,prefix=version+"/";
    // Keep turn-scoped history, including counterspells during judgment.
    g.turn.flags=g.turn.flags.filter(f=>turnFlag(f) || isTrialFlag(version,f) || !f.startsWith(prefix));
  }
  emit(g, { type: "phase", actor, phase });
  scheduleThreshold(g,p,phase,"before");
  if(phase==="prepare" && g.scenario.identity)prepareProgress(g,p);
  if(phase==="prepare"||phase==="judge"||phase==="draw"){
    dispatch(g,{actor,point:phase==="prepare"?"准备阶段结束时":phase==="judge"?"判定阶段结束时":"摸牌阶段结束时"});
  }
  if(phase==="draw" && g.scenario.training && has(p,"七星"))enqueueEffects(g,matchCards(actor,"七星"));
  enqueueEffects(g,{ kind: "phaseBody", phase });
  requestGift(g,phase);
  postAtPlay(g,phase);
  scheduleThreshold(g,p,phase,"after");
  if(phase==="prepare" && g.turn.number===1)linkAtOpening(g);
  if(phase==="prepare" && g.scenario.identity)visitPhase(g,"opening");
  trace(g, { point: phase, actor });
  if(g.contest) contestPhase(g,p);
  if(g.scenario.training){
    phaseTraits(g,p,phase);
    specialPhase(g,p,phase);
    if(phase==="discard")beforeDiscard(g,p);
  }
  afterDiscard();
  if(phase==="end"){deferDiscards(g);finishScraps(g);}
  if(phase==="end")queueEndOffers(g);
}

function phaseBody(g: Game, phase: Phase) {
  const actor = g.turn.seat;
  const p = g.players[actor];
  if (p.life !== "alive") return;
  switch (phase) {
    case "prepare":
      offerGate(g,p);
      openVisit(g,p);
      for(const row of eventRules(p,"prepare"))enqueueEffects(g,{kind:"skill",actor,name:row.key});
      break;
    case "judge":
      // The most recently attached delayed card resolves first.
      for (const { card } of p.delays) enqueueEffects(g,{ kind: "judge", card });
      openClearing(g);
      break;
    case "draw": {
      if(g.scenario.training && specialDraw(g,p))break;
      const choices=eventRules(p,"replaceDraw").map(row=>row.key);
      if (choices.length>1) g.prompt={kind:"pick",actor,title:"摸牌阶段 · 选择替代技能",options:[
        ...choices.map(name=>({label:name,steps:[{kind:"skill" as const,actor,name}]})),
        {label:"正常摸牌",steps:[atom.draw(actor,drawCount(g))]}]};
      else if (choices.length) enqueueEffects(g,{ kind: "skill", actor, name:choices[0] });
      else applyDraw(g,atom.draw(p.seat,drawCount(g)));
      break;
    }
    case "play":
      if(offerComparison(g,p))break;
      if(p.general?.versionKey)stagedPhase(g,p,"play");
      if(!g.prompt)resume(g);
      break;
    case "discard": delete g.expansion; resume(g); break;
    case "end":
      if (g.turn.wine) spend(g,"expire");
      visitPhase(g,"closing");
      break;
  }
}

// Test scenarios without identities settle a whole effect before checking teams.
function checkOutcome(g: Game) {
  if (g.scenario.identity || g.contest) return;
  const teams = new Set(g.players.filter(p => p.life !== "dead").map(p => p.team));
  if (teams.size === 0) finish(g, "draw", []);
  else if (teams.size === 1) finish(g, [...teams][0], g.players.filter(p => teams.has(p.team)).map(p => p.seat));
}

function advance(g: Game) {
  let depth = 0;
  while (!g.prompt && g.result === null) {
    if (++depth > 10000) throw new Error("Runaway effect loop");
    if(g.giftMarks?.length)followGifts(g);
    // Only the reaction windows below inspect a job before popEffect.
    // Avoid scanning unrelated bus programs and card payloads a third time.
    const top=g.stack.at(-1),kind=top&&Object.getOwnPropertyDescriptor(top,"kind")?.value;
    if(g.rewards||g.inspection||!kind||kind==="rescue"||kind==="phaseBody"||kind==="afterDamage")
      peekEffect(g);
    // An equipment exit can open an exact transfer before the reward
    // window. Keep the credit pending until its last card is committed.
    // Otherwise the reward would replace the next payment prompt and
    // invalidate the continuation's sequence number and stack depth.
    if(g.rewards&&top?.kind!=="progress"&&!(top?.kind==="donate"&&top.stage==="exact"))rewardWindow(g);
    if(g.prompt)break;
    if(!g.prompt)damageOffer(g);
    if(!g.prompt)fieldWindow(g);
    if(!g.prompt && g.stack.at(-1)?.kind==="rescue")offerIntervention(g);
    if(!g.prompt && (g.inspection || g.stack.at(-1)?.kind==="phaseBody"))resumeOffer(g);
    if(!g.prompt && g.stack.at(-1)?.kind==="afterDamage")damageField(g);
    if(!g.prompt && g.stack.at(-1)?.kind==="afterDamage")offerBalance(g);
    if(!g.prompt && g.stack.at(-1)?.kind==="phaseBody")releaseAll(g);
    if(!g.prompt && g.stack.at(-1)?.kind==="phaseBody")offerRecord(g);
    if(g.prompt)break;
    const e = popEffect(g);
    if (!e) throw new Error("Missing continuation");
    if (e.kind === "resume" || e.kind === "phase" || e.kind === "phaseBody" || e.kind === "judge" || e.kind === "next") {
      checkOutcome(g);
      if (g.result !== null) return;
    }
    const expected=takeExpectation(g);
    switch (e.kind) {
      case "start": begin(g, e.seat, e.extra); break;
      case "phase": enter(g, e.phase, e.checked, e.query); break;
      case "skip":
        g.turn.skipped.push(e.phase);
        break;
      case "phaseBody": phaseBody(g, e.phase); break;
      case "phaseHooks": visitPhase(g,e.point,e.index,e.actor,e.turn); break;
      case "resume": resume(g); break;
      case "next": {
        stagedPhase(g,g.players[g.turn.seat],"finish");
        closeWards(g);
        if(g.giftMarks?.length)expireGifts(g);
        const extra = g.extraTurns.pop();
        if (extra !== undefined) {
          enqueueEffects(g,e, { kind: "start", seat: extra, extra: true });
          break;
        }
        if(g.contest) {advanceContest(g);break;}
        const seat = seatOrder(g, e.after + 1)[0];
        const order = (s: Seat) => (s - g.first + g.players.length) % g.players.length;
        if (order(seat) <= order(e.after)) g.turn.round++;
        enqueueEffects(g,{ kind: "start", seat });
        break;
      }
      case "extraTurn": enqueueTurn(g,e); break;
      default: resolveEffect(g, e);
    }
    // Observe the direct command before any queued post-effect callback.
    if(expected)requireResult(expected,snapshot(g));
  }
}

/** Starts at the first decision, with all dealing and phase events recorded. */
export function createGame(scenario: Scenario, seed: number): Game {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("Invalid seed");
  const {scenario:table,book:rules} = prepareScenario(scenario);
  scenario=table;
  const players = scenario.seats.map(({ team, maxHp, general }, seat): Player => ({
    seat, team, general:scenario.identity ? undefined : general, hp: maxHp, maxHp,
    life: "alive", linked: false, faceDown: false, shield: 0, hand: [], storage: [], equipment: {}, delays: [],
  }));
  const g: Game = {
    scenario, rules, ruleMarks:[], journal:[], seed, rng: seed, players, changes:players.map(()=>[]), edits:players.map(()=>[]), modes:[], bonuses:0, transfers:[], ticks:[], deaths:[], initialOrder:[], revision: 0, turn: turn(0, 0, 0),
    drawPile: openingDeck(scenario), discardPile: [], resolving: [], market: [], trace: [],
    first: 0, draft: null, winners: [], extraTurns: [],
    stack: [], result: null, prompt: null, events: [], sequence: 0,
  };
  if(scenario.training)for(const p of players){
    if(has(p,"怀橘"))p.oranges=3;
    if(has(p,"狂暴"))p.rage=2;
    if(has(p,"结营"))hostStatus(g,p.seat,"trainingOpen");
  }
  prepareDraft(g);
  advance(g);
  if (scenario.identity) checkOpening(project(g));
  if(g.contest) checkContest(g);
  return g;
}

// All existing stack entries and events are immutable. Only the arrays that
// hold them need copying. The same input can branch into independent games.
function fork(g: Game): Game {
  const next:Game = {
    ...g, ruleMarks:[...g.ruleMarks], journal:[], revision: g.revision + 1, prompt: null, changes:g.players.map(()=>[]), edits:g.players.map(()=>[]), modes:[], bonuses:0, transfers:[], ticks:[], deaths:[], initialOrder:[],
    ...(g.issuedTickets?{issuedTickets:[]}:{}),...(g.usedTickets?{usedTickets:[]}:{}),
    ...(g.claimReceipt?{claimReceipt:undefined}:{}),
    ...(g.recordJournal?{recordJournal:{...g.recordJournal,acquisition:undefined,grant:undefined,settled:undefined}}:{}),
    ...(g.newDiscards?{newDiscards:[]}:{}),
    ...(g.expiredDiscards?{expiredDiscards:[]}:{}),
    ...(g.delayDeclaration?{delayDeclaration:undefined}:{}),
    ...(g.delayResult?{delayResult:undefined}:{}),
    ...(g.judgmentJournal?{judgmentJournal:[]}:{}),
    ...(g.issuedStatus?{issuedStatus:[]}:{}),
    ...(g.statusResults?{statusResults:[]}:{}),
    ...(g.awakeningProof?{awakeningProof:undefined}:{}),
    ...(g.rewardStart!==undefined?{rewardStart:undefined}:{}),
    ...(g.rewardNotice?{rewardNotice:undefined}:{}),
    ...(g.rewardExits?{rewardExits:undefined}:{}),
    ...(g.reserveNotice?{reserveNotice:undefined}:{}),
    ...(g.reactionNotice?{reactionNotice:undefined}:{}),
    ...(g.giftRefill!==undefined?{giftRefill:undefined}:{}),
    ...(g.giftRewards?{giftRewards:undefined}:{}),
    ...(g.visits?{visits:undefined}:{}),
    ...(g.offerProof?{offerProof:undefined}:{}),
    ...(g.materialGate?{materialGate:{...g.materialGate,...(g.materialGate.ban?{ban:{...g.materialGate.ban}}:{})}}:{}),
    ...(g.comparison?{comparison:{pending:g.comparison.pending,wards:g.comparison.wards}}:{}),
    ...(g.enduranceUse?{enduranceUse:undefined}:{}),
    ...(g.rotated!=null?{rotated:undefined}:{}),
    ...(g.camps?{camps:[]}:{}),
    ...(g.exchange?{exchange:undefined}:{}),
    ...(g.clashes?{clashes:[]}:{}),
    ...(g.stratagem?{stratagem:undefined}:{}),
    ...(g.disarms?{disarms:[]}:{}),
    ...(g.suitTrack?{suitTrack:{...g.suitTrack,suits:[...g.suitTrack.suits],pending:[...g.suitTrack.pending]}}:{}),
    ...(g.strikes?{strikes:JSON.parse(JSON.stringify(g.strikes))}:{}),
    ...(g.strikeRecords?{strikeRecords:undefined}:{}),
    ...(g.expansion?{expansion:{...g.expansion}}:{}),
    ...(g.useRecord?{useRecord:{id:g.useRecord.id,window:{...g.useRecord.window},ban:{...g.useRecord.ban,cards:g.useRecord.ban.cards.slice()},
      pending:g.useRecord.pending.map(r=>({...r,targets:r.targets.slice(),responses:r.responses.slice(),invalid:r.invalid.slice()}))}}:{}),
    ...(g.relations?{relations:g.relations}:{}),
    ...(g.series?{series:g.series.map(s=>({...s,...s.memory?{memory:{...s.memory}}:{}}))}:{}),
    ...(g.suitReceipt?{suitReceipt:undefined}:{}),
    ...(g.phaseReceipt?{phaseReceipt:undefined}:{}),
    ...(g.collectionNotes?{collectionNotes:undefined}:{}),
    ...(g.seriesEmpty?{seriesEmpty:undefined}:{}),
    ...(g.seriesNotice?{seriesNotice:undefined}:{}),
    ...(g.seriesPlays?{seriesPlays:undefined}:{}),
    ...(g.bookmark?{bookmark:{...g.bookmark,...(g.bookmark.shown?{shown:{...g.bookmark.shown}}:{})}}:{}),
    ...(g.decisionResult?{decisionResult:undefined}:{}),
    ...(g.consumedDraws?{consumedDraws:undefined}:{}),
    ...(g.hits?{hits:[]}:{}),
    ...(g.settledHits?{settledHits:[]}:{}),
    ...(g.tokens?{tokens:[]}:{}),
    ...(g.ragePaid?{ragePaid:undefined}:{}),
    ...(g.patterns?{patterns:[]}:{}),
    ...(g.verdictAt!=null?{verdictAt:undefined}:{}),
    ...(g.thresholds?{thresholds:{}}:{}),
    ...(g.contest ? {contest:branchContest(g.contest)} : {}),
    draft: g.draft ? { ...g.draft, order: [...g.draft.order], ...(g.draft.shared?{shared:g.draft.shared.slice()}:{}),
      pool:g.contest ? g.draft.pool.map(p=>p.slice()) : g.draft.pool } : null,
    turn: { ...g.turn, skipped: [...g.turn.skipped], flags: [...g.turn.flags] },
    extraTurns: [...g.extraTurns],
    players: g.players.map(p => ({
      ...p, hand: [...p.hand], storage: [...p.storage], equipment: { ...p.equipment }, delays: [...p.delays],
    })),
    drawPile: [...g.drawPile], discardPile: [...g.discardPile], resolving: [...g.resolving],
    stack: [...g.stack], events: [...g.events], market: [...g.market], trace: [...g.trace],
  };
  // Receipts describe this transition only. Do not retain an empty ledger
  // in ordinary saves after the first damage of the game.
  delete next.counterSteps;
  delete next.returnedPlay;
  delete next.phaseAnswer;
  delete next.stockReceipt;
  delete next.applied;
  delete next.absorbed;
  return next;
}

/** Only remember an explicitly abandoned, cost-free activation. Choosing
 * it again is legal. The private hint keeps a deterministic bot from
 * opening the same empty menu over and over after it declines a gift. */
function rememberDecline(g:Game,t:Game,a:Action) {
  const old=g.attempts;
  if(old)delete t.attempts;
  if(g.sequence!==t.sequence || t.prompt?.actor!==a.actor || g.turn.number!==t.turn.number)return;
  if(a.type==="activate" && (g.prompt?.kind==="play" || a.name==="蛊惑") && t.prompt.kind==="pick"){
    t.attempts={actor:a.actor,current:a.name,declined:old?.declined??[]};
    return;
  }
  if(!old?.current || old.actor!==a.actor || a.type!=="choose" || g.prompt?.kind!=="pick")return;
  if(t.prompt.kind==="pick")t.attempts=old;
  const steps=g.prompt.options[a.index].steps;
  if(t.prompt.kind==="play" && !steps.length || steps.some(e=>e.kind==="bluff" && e.name==="撤回")){
    t.attempts={actor:a.actor,declined:old.declined.includes(old.current)?old.declined:[...old.declined,old.current]};
  }
}

/** Pure command boundary. Rejects wrong-seat, stale, wrong-phase, forged
 * target and unavailable-card commands before touching the input. */
export function act(previous: Game, input: Action): Game {
  return transition(previous,input).state;
}

/** Return the command reconstructed by the engine, never the caller's
 * mutable object. This is the only command that may enter a replay. */
export function transition(previous: Game, input: Action) {
  const q = previous.prompt;
  const menu = legalMenu(previous);
  const action = menu.actions.find(a => sameAction(a, input));
  if (!q || !action) throw new Error("Illegal action at step " + previous.revision);
  const before = previous.scenario.identity ? project(previous) : null;
  if (before) {
    checkFrame(before);
    authorize(before,command(action));
  }
  const g = fork(previous);
  const actor = action.actor;
  // Annotate the existing event. An extra announcement would evict older
  // evidence from the bounded public history used by the identity bots.
  const form=menu.conversions?.find(row=>matchesConversion(action,row));
  const convertedBy=form?.steps.map(step=>step.key);
  if((action.type==="play" || action.type==="respond") && action.via)countPayment(g,actor,action.via);
  switch (action.type) {
    case "activate":
      if(g.scenario.training && action.name==="蛊惑"){beginBluff(g,q);break}
      if (q.kind === "evade" || q.kind === "duel" || q.kind === "borrow") {
        announceSkill(g,atom.announce(actor,action.name));
        enqueueEffects(g,{ kind: "request", request: q, seats: assistants(g,q) });
      } else {
        if(historyReady(g,actor,action.name)){
          if(!closeHistory(g,actor,action.name,g.revision,true))throw Error("Invalid closing action");
          dispatch(g,{point:"出牌阶段结束时",actor});
          break;
        }
        if(action.name===exchangeFor(g.players[actor].general?.versionKey)?.key){
          dispatch(g,{point:"出牌阶段结束时",actor});
          if(!finishExchange(g,actor,g.sequence,true))throw Error("Invalid closing exchange");
          break;
        }
        const r = activeRules(g,actor).find(r=>activeName(r.id) === action.name);
        enqueueEffects(g,{kind:"resume"});
        if(askGather(g,g.players[actor],action.name))break;
        if(g.contest && contestActivation(g,actor,action.name)) break;
        if(g.scenario.training && startTalent(g,actor,action.name))break;
        if(g.scenario.training && action.name==="机捷"){
          applyFlag(g,atom.flag(action.name));
          announceSkill(g,atom.announce(actor,action.name));
          enqueueEffects(g,{kind:"trait",actor,name:action.name});
          break;
        }
        if (r) {
          applyFlag(g,atom.flag(action.name));
          trace(g,{point:"主动发动",actor,amount:r.id});
        } else enqueueEffects(g,{kind:"selectSkill",actor,name:action.name,cards:[],targets:[]});
      }
      break;
    case "choose":
      if (q.kind === "draft") chooseGeneral(g, actor, action.index);
      else if (q.kind === "pick") enqueueEffects(g,...[...q.options[action.index].steps].reverse());
      break;
    case "play": {
      const use={actor,card:action.card,target:action.target,extra:action.extra,as:action.as,materials:action.materials,
        ...(convertedBy?{convertedBy}:{})};
      if(g.scenario.contest!=="pact" || !askSupport(g,use))commit(g,use);
      break;
    }
    case "recast":
      if(g.scenario.training && g.scenario.cards[action.card].family==="装备")
        announceSkill(g,atom.announce(actor,"怀柔"));
      enqueueEffects(g,{ kind: "resume" }, atom.draw(actor,1));
      debitOwned(g,actor,action.card);
      emit(g, { type: "recast", actor, card: action.card });
      break;
    case "end":
      if(g.turn.fury)delete g.turn.fury;
      dispatch(g,{point:"出牌阶段结束时",actor});
      if(g.scenario.training)afterPlay(g,g.players[actor]);
      break;
    case "discard":
      if(g.scenario.training || distinctFor(g.players[actor].general?.versionKey))g.turn.scraps=[...g.turn.scraps??[],action.card];
      enqueueEffects(g,{ kind: "resume" });
      discardOwned(g,actor,action.card,true,"discard");
      oneDiscard(g,action.card);
      if(g.scenario.training)creditDiscard(g,g.players[actor]);
      break;
    case "respond":
    case "pass":
      if (q.kind === "play" || q.kind === "discard" || q.kind === "draft" || q.kind === "pick") throw new Error("Unexpected response");
      answer(g, q, action.type === "pass" ? null : action,false,convertedBy);
      break;
  }
  advance(g);
  // A direct pick or a decisive death can end advance before its next
  // iteration. Close departed gift marks before publishing either boundary.
  if(g.giftMarks?.length&&g.transfers.length)followGifts(g);
  if(g.result!==null)delete g.counterPending;
  trackPlacement(g);
  if(previous.attempts || action.type==="activate")rememberDecline(previous,g,action);
  if (before) {
    const c=command(action);
    const active=frameUse(before,c);
    if(active.length || reuseUse(before,c,g.transfers))g.receipts=receiptsAfter(before,c,g.transfers);
    saveReturnSources(before,g,c);
    const committed=project(g);
    certify(before,committed,c);
    checkCredits(previous,g,before,committed);
  }
  if (g.contest) certifyContest(previous,g,action);
  if (g.scenario.training)certifyTrial(previous,g,action);
  return {state:g, action};
}
