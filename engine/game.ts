import { zhongLordView } from "./abilities/native-lord-source.ts";
import {openHuomoUse,closeHuomoSlash} from "./abilities/h4c-zhong-huomo-active.ts";
import {phaseZhong} from "./abilities/h4c-zhong-zuoding.ts";
import {phaseSunLiu,endDiscardSunLiu} from "./abilities/h4c-sun-liu.ts";
import {endHan,phaseHan} from "./abilities/h4b-han.ts";
import {jingce} from "./abilities/msgs-2846.ts";
import {windowA} from "./abilities/h4a.ts";
import {guansha} from "./abilities/msgs-14393.ts";
import {activateLou} from "./abilities/lou-runtime.ts";
import {qingStart,qingDiscarded,qingAnswer} from "./abilities/qing-closing.ts";
import {h4b2Start} from "./abilities/kuai.ts";
import {miDeal} from "./abilities/mi-gift.ts";
import {fumanUse,fumanEnd} from "./abilities/ma-gift.ts";
import {startYizan,awaken,recordYizan} from "./abilities/h108c.ts";
import {bindA,fanxiang,sunWindow} from "./abilities/h108a.ts";
import {dengPhase} from "./abilities/deng.ts";
import {startH207} from "./abilities/h207.ts";
import {guoEnd,startGuo} from "./abilities/guo-pilot.ts";
import {xyOpen} from "./abilities/xi-yang.ts";
import {phaseLC,damageLC} from "./abilities/li-cheng.ts";
import {dzPhase} from "./abilities/du-zhong.ts";
import {caoWindow} from "./abilities/cao-pilot.ts";
import {askCai,caiStep} from "./abilities/cai-pilot.ts";
import {offerJun} from "./abilities/sima-pilot.ts";
import {mouCaoOpening,mouCaoPlay} from "./abilities/h4b-mou-cao.ts";
import {xiaOffer,xiaRecover} from "./abilities/h4b-xia.ts";
import {zhenOffer} from "./abilities/h4b-zhen.ts";
import {pilotPhase} from "./abilities/pilot-windows.ts";
import {skipDraw} from "./abilities/h2/wurong.ts";
import { returnSkill } from "./abilities/seizure.ts";
import { creditDiscard,planPursuit } from "./abilities/endurance.ts";
import { enterCamp } from "./abilities/camp.ts";
import { clearSky } from "./abilities/weather.ts";
import { matchCards } from "./abilities/deposits.ts";
import { beginBluff } from "./abilities/bluff.ts";
import { afterPlay,afterPaymentPhase,beforeDiscard } from "./abilities/authority.ts";
import { beforePhase } from "./abilities/maneuvers.ts";
import { beginUse } from "./conversions.ts";
import { skipPlay } from "./abilities/awakening.ts";
import { afterDiscard as reclaim } from "./abilities/control.ts";
import { activeName, activeRules, drawCount } from "./ruleset/core.ts";
import { dispatch } from "./triggers.ts";
import { statusChange } from "./status.ts";
import { branchContest } from "./contest/types.ts";
import { certifyContest,checkContest } from "./contest/check.ts";
import { advanceContest } from "./contest/verdict.ts";
import { askSupport,beginContestTurn, contestPhase, contestActivation } from "./contest/events.ts";
import { checkScenario } from "./cards.ts";
import type { Scenario, Seat } from "./cards.ts";
import { resolveEffect } from "./effects.ts";
import { beginHuomoEvade,answer } from "./responses.ts";
import { commit } from "./use.ts";
import { phases } from "./model.ts";
import type { Action, Effect, Game, Phase, Player, Turn } from "./model.ts";
import { assistants, seatOrder, has, legalActions, sameAction, discardOptions } from "./rules.ts";
import { specialDraw } from "./abilities/economy.ts";
import { phaseTraits } from "./traits.ts";
import { detach, draw, emit, trace } from "./zones.ts";
import { chooseGeneral, finish, prepareDraft } from "./identity.ts";
import { discard } from "./movement.ts";
import { tick } from "./schedule.ts";
import { spend } from "./usage.ts";
import { specialPhase,skippedPhase } from "./abilities/reactions.ts";
import { startTalent } from "./abilities/actions.ts";
import { certifyTrial } from "./abilities/certify.ts";
import { rule } from "./vm.ts";
import { authorize, certify, checkFrame, checkOpening, command, project, supplyUse, receiptsAfter } from "./kernel.ts";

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
  startH207(g);
  if(g.turn.number===0 && g.scenario.identity){
    miDeal(g);
    const sun=g.players.find(t=>t.general?.versionKey==="msgs-3004-classic");
    if(sun && !bindA(g,sun.seat,"msgs-3004-classic",g.scenario.id))throw Error("Sun binding");
  }
  startGuo(g);
  startYizan(g);
  delete g.loyalty;
  delete g.raid;
  delete g.xia;
  delete g.lou14393;
  for(const t of g.players)if(t.zhenExempt)delete t.zhenExempt;
  g.turn = turn(seat, g.turn.number + 1, g.turn.round || 1);
  delete g.qingBatch;
  g.turn.extra = extra;
  g.ruleMarks = [];
  if (extra) g.turn.anchor = anchor;
  emit(g, { type: "turn", actor: seat });
  if(p.general?.versionKey)pilotPhase(g,p,"start");
  if(g.scenario.training)enterCamp(g,p);
  if(g.contest) beginContestTurn(g,p);
  if (!extra) g.stack.push({ kind: "next", after: seat });
  h4b2Start(g,p);
  if(g.scenario.training)planPursuit(g);
  if(g.masks?.owner===seat)g.stack.push({kind:"mask",actor:seat,name:"回合结束"});
  if(g.camp?.holder===seat && g.camp.owner!==seat)g.stack.push({kind:"camp",actor:seat,collect:true});
  if(g.scenario.training)g.stack.push({kind:"closeOrders",actor:seat});
  if(g.scenario.identity && g.players.some(p=>p.general?.versionKey==="msgs-2611-classic"))g.stack.push({kind:"hao",stage:"close",actor:seat});
  if(g.scenario.training && has(p,"放权"))g.stack.push({kind:"legacy",actor:seat,name:"放权"});
  dispatch(g,{point:"回合结束时",actor:seat});
  if (p.faceDown) {
    statusChange(g,p,"faceUp",0);
    emit(g, { type: "flip", actor: seat, active: false });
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
  for (const phase of [...phases].reverse()) g.stack.push({ kind: "phase", phase });
  dispatch(g,{point:"回合开始时",actor:seat});
  if(g.notifiedRound!==g.turn.round){
    g.notifiedRound=g.turn.round;
    dispatch(g,{point:"轮次开始时",actor:seat,amount:g.turn.round});
  }
  if(g.turn.number===1)for(const actor of seatOrder(g,seat).reverse())dispatch(g,{point:"登场",actor});
  if(g.masks?.owner===seat)g.stack.push({kind:"mask",actor:seat,name:"回合开始"});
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
    if (count > 0) { qingStart(g,discardOptions(g,p).allowance);g.prompt = { kind: "discard", actor: seat, count }; }
  }
}

function enter(g: Game, phase: Phase, checked = false) {
  const actor = g.turn.seat;
  const p = g.players[actor];
  if (p.life !== "alive") {
    tick(g,"phase",phases.indexOf(phase));
    g.turn.phase = phase;
    return;
  }
  if(!checked && g.scenario.training && (beforePhase(g,p,phase) || phase==="play" && skipPlay(g,p)))return;
  if (phase === "discard" && !checked && !g.turn.skipped.includes(phase) &&
      rule("closePlay",p.hand.length,discardOptions(g,p).allowance,+(has(p,"克己") && !g.turn.flags.includes("usedAttack"))) === 2) {
    g.prompt = { kind:"pick", actor, title:"克己", keji:true, options:[
      { label: "跳过弃牌", priority: 2, steps: [{ kind: "logSkill", actor, name: "克己" }, { kind: "skip", phase }, { kind: "phase", phase, checked:true }] },
      { label: "弃牌", steps: [{ kind: "phase", phase, checked: true }] },
    ] };
    return;
  }
  tick(g,"phase",phases.indexOf(phase));
  g.turn.phase = phase;
  phaseSunLiu(g,phase);
  phaseZhong(g,phase);
  // Discard is one mandatory countdown. Observers see its aggregate
  // only after the clock exited that boundary, before end-phase skills.
  const afterDiscard=()=>{
    if(phase!=="end" || g.turn.skipped.includes("discard"))return;
    delete g.qingBatch;
    const amount=g.turn.compulsory??0;
    if(g.scenario.training){reclaim(g,p);afterPaymentPhase(g,p)}
    dispatch(g,{point:"弃牌阶段结束时",actor,amount});
    if(amount)dispatch(g,{point:"失去牌后",actor,amount});
  };
  if(phase==="draw" && g.rongSkips?.includes(actor)){
    g.rongSkips=g.rongSkips.slice();
    skipDraw(g.rongSkips,actor);
    if(!g.turn.skipped.includes(phase))g.turn.skipped.push(phase);
  }
  if (g.turn.skipped.includes(phase)) {
    afterDiscard();
    emit(g, { type: "skip", actor, phase });
    if(g.scenario.training)skippedPhase(g,p,phase);
    return;
  }
  if(phase==="play" && p.general?.versionKey){
    const prefix=p.general.versionKey+"/";
    g.turn.flags=g.turn.flags.filter(f=>!f.startsWith(prefix));
  }
  emit(g, { type: "phase", actor, phase });
  if(phase==="prepare"&&g.turn.number===1)mouCaoOpening(g);
  if(phase==="prepare"&&p.general?.versionKey==="msgs-14396-classic")xiaOffer(g,p);
  if(phase==="prepare" && g.h108c?.owner===actor)awaken(g,actor);
  if(phase==="prepare" && g.scenario.identity && g.h108a)fanxiang(g,g.sequence);
  if(phase==="prepare"||phase==="judge"||phase==="draw"){
    dispatch(g,{actor,point:phase==="prepare"?"准备阶段结束时":phase==="judge"?"判定阶段结束时":"摸牌阶段结束时"});
  }
  if(phase==="draw" && g.scenario.training && has(p,"七星"))g.stack.push(matchCards(actor,"七星"));
  g.stack.push({ kind: "phaseBody", phase });
  dengPhase(g,phase);
  dzPhase(g,phase);
  if(phase==="prepare" && g.turn.number===1)xyOpen(g);
  trace(g, { point: phase, actor });
  if(g.contest) contestPhase(g,p);
  if(g.scenario.training){
    phaseTraits(g,p,phase);
    specialPhase(g,p,phase);
    if(phase==="discard")beforeDiscard(g,p);
  }
  afterDiscard();
  if(phase==="end"){endHan(g);endDiscardSunLiu(g);}
}

function phaseBody(g: Game, phase: Phase) {
  const actor = g.turn.seat;
  const p = g.players[actor];
  if (p.life !== "alive") return;
  switch (phase) {
    case "prepare":
      if(p.general?.versionKey==="msgs-12405-classic")zhenOffer(g,p);
      for (const name of ["洛神", "观星"]) if (has(p, name)) g.stack.push({ kind: "skill", actor, name });
      break;
    case "judge":
      // The most recently attached delayed card resolves first.
      for (const { card } of p.delays) g.stack.push({ kind: "judge", card });
      phaseHan(g);
      break;
    case "draw": {
      if(g.scenario.training && specialDraw(g,p))break;
      const choices = ["突袭", "裸衣"].filter(s => has(p, s));
      if (choices.length>1) g.prompt={kind:"pick",actor,title:"摸牌阶段 · 选择替代技能",options:[
        ...choices.map(name=>({label:name,steps:[{kind:"skill" as const,actor,name}]})),
        {label:"正常摸牌",steps:[{kind:"draw",actor,count:drawCount(g)}]}]};
      else if (choices.length) g.stack.push({ kind: "skill", actor, name:choices[0] });
      else draw(g, p, drawCount(g));
      break;
    }
    case "play":
      if(mouCaoPlay(g,p))break;
      if(p.general?.versionKey)pilotPhase(g,p,"play");
      if(!g.prompt)resume(g);
      break;
    case "discard": delete g.raid; resume(g); break;
    case "end":
      if (g.turn.wine) spend(g,"expire");
      guoEnd(g);
      if(p.general?.versionKey==="msgs-14396-classic")xiaRecover(g,p);
      if(p.general?.versionKey)pilotPhase(g,p,"end");
      if(!g.prompt)offerJun(g);
      if(!g.prompt && g.cai?.actor===actor)caiStep(g,{kind:"cai",stage:"recall"});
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
    if(g.h109c)fumanUse(g);
    if(g.h108a && g.stack.at(-1)?.kind!=="sun")sunWindow(g);
    if(g.prompt)break;
    if(!g.prompt)windowA(g);
    if(!g.prompt && g.stack.at(-1)?.kind==="rescue")askCai(g);
    if(!g.prompt && (g.feint3833 || g.stack.at(-1)?.kind==="phaseBody"))caoWindow(g);
    if(!g.prompt && g.stack.at(-1)?.kind==="afterDamage")damageLC(g);
    if(!g.prompt && g.stack.at(-1)?.kind==="phaseBody")phaseLC(g);
    if(g.prompt)break;
    const e = g.stack.pop();
    if (!e) throw new Error("Missing continuation");
    if (e.kind === "resume" || e.kind === "phase" || e.kind === "phaseBody" || e.kind === "judge" || e.kind === "next") {
      checkOutcome(g);
      if (g.result !== null) return;
    }
    switch (e.kind) {
      case "start": begin(g, e.seat, e.extra); break;
      case "phase": enter(g, e.phase, e.checked); break;
      case "skip":
        g.turn.skipped.push(e.phase);
        break;
      case "phaseBody": phaseBody(g, e.phase); break;
      case "resume": resume(g); break;
      case "next": {
        if(g.h109c)fumanEnd(g,g.turn.seat);
        const extra = g.extraTurns.pop();
        if (extra !== undefined) {
          g.stack.push(e, { kind: "start", seat: extra, extra: true });
          break;
        }
        if(g.contest) {advanceContest(g);break;}
        const seat = seatOrder(g, e.after + 1)[0];
        const order = (s: Seat) => (s - g.first + g.players.length) % g.players.length;
        if (order(seat) <= order(e.after)) g.turn.round++;
        g.stack.push({ kind: "start", seat });
        break;
      }
      case "extraTurn": tick(g,"enqueue",e.target); g.extraTurns.push(e.target); break;
      default: resolveEffect(g, e);
    }
  }
}

/** Starts at the first decision, with all dealing and phase events recorded. */
export function createGame(scenario: Scenario, seed: number): Game {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("Invalid seed");
  const rules = checkScenario(scenario);
  const players = scenario.seats.map(({ team, maxHp, general }, seat): Player => ({
    seat, team, general:scenario.identity ? undefined : general, hp: maxHp, maxHp,
    life: "alive", linked: false, faceDown: false, shield: 0, hand: [], storage: [], equipment: {}, delays: [],
  }));
  const g: Game = {
    scenario, rules, ruleMarks:[], journal:[], seed, rng: seed, players, changes:players.map(()=>[]), edits:players.map(()=>[]), modes:[], bonuses:0, transfers:[], ticks:[], deaths:[], initialOrder:[], revision: 0, turn: turn(0, 0, 0),
    drawPile: scenario.cards.map((_, i) => i), discardPile: [], resolving: [], market: [], trace: [],
    first: 0, draft: null, winners: [], extraTurns: [],
    stack: [], result: null, prompt: null, events: [], sequence: 0,
  };
  if(scenario.training)for(const p of players){
    if(has(p,"怀橘"))p.oranges=3;
    if(has(p,"狂暴"))p.rage=2;
    if(has(p,"结营"))p.linked=true;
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
  return {
    ...g, ruleMarks:[...g.ruleMarks], journal:[], revision: g.revision + 1, prompt: null, changes:g.players.map(()=>[]), edits:g.players.map(()=>[]), modes:[], bonuses:0, transfers:[], ticks:[], deaths:[], initialOrder:[],
    ...(g.mouCreated?{mouCreated:[]}:{}),...(g.mouConsumed?{mouConsumed:[]}:{}),...(g.mouDamage?{mouDamage:[]}:{}),
    ...(g.haoReceipts?{haoReceipts:[]}:{}),
    ...(g.chenJournal?{chenJournal:[]}:{}),
    ...(g.zhongJournal?{zhongJournal:[]}:{}),...(g.zhongDamage?{zhongDamage:[]}:{}),
    ...(g.zhongQueued?{zhongQueued:[]}:{}),...(g.zhongConsumed?{zhongConsumed:[]}:{}),
    ...(g.huomoIssued?{huomoIssued:[]}:{}),...(g.huomoClosed?{huomoClosed:[]}:{}),...(g.huomoHits?{huomoHits:[]}:{}),...(g.huomoEffects?{huomoEffects:[]}:{}),
    ...(g.zhongChecked?{zhongChecked:[]}:{}),
    ...(g.xiaHits?{xiaHits:[]}:{}),
    ...(g.enduranceUse?{enduranceUse:undefined}:{}),
    ...(g.rotated!=null?{rotated:undefined}:{}),
    ...(g.camps?{camps:[]}:{}),
    ...(g.exchange?{exchange:undefined}:{}),
    ...(g.clashes?{clashes:[]}:{}),
    ...(g.stratagem?{stratagem:undefined}:{}),
    ...(g.disarms?{disarms:[]}:{}),
    ...(g.mao?{mao:{...g.mao,suits:[...g.mao.suits],pending:[...g.mao.pending]}}:{}),
    ...(g.h108b?{h108b:JSON.parse(JSON.stringify(g.h108b))}:{}),
    ...(g.h207?{h207:JSON.parse(JSON.stringify(g.h207))}:{}),
    ...(g.raid?{raid:{...g.raid}}:{}),
    ...(g.guo?{guo:JSON.parse(JSON.stringify(g.guo))}:{}),
    ...(g.loyalty?{loyalty:{window:{...g.loyalty.window},ban:{...g.loyalty.ban,cards:g.loyalty.ban.cards.slice()},
      pending:g.loyalty.pending.map(r=>({...r,targets:r.targets.slice(),responses:r.responses.slice(),invalid:r.invalid.slice()}))}}:{}),
    ...(g.xi3956?{xi3956:{...g.xi3956}}:{}),
    ...(g.cai?{cai:{...g.cai,...(g.cai.pending?{pending:{...g.cai.pending}}:{}),
      ...(g.cai.memory?{memory:{...g.cai.memory,names:g.cai.memory.names.slice()}}:{})}}:{}),
    ...(g.commandHero?{commandHero:{...g.commandHero,...(g.commandHero.shown?{shown:{...g.commandHero.shown}}:{})}}:{}),
    ...(g.rongResult?{rongResult:undefined}:{}),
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
  const action = legalActions(previous).find(a => sameAction(a, input));
  if (!q || !action) throw new Error("Illegal action at step " + previous.revision);
  const before = previous.scenario.identity ? project(previous) : null;
  if (before) {
    checkFrame(before);
    authorize(before,command(action));
  }
  const g = fork(previous);
  const actor = action.actor;
  if((action.type==="play" || action.type==="respond") && action.via==="msgs-2468-classic/sk-2469")recordYizan(g,actor);
  switch (action.type) {
    case "activate":
      if(g.scenario.training && action.name==="蛊惑"){beginBluff(g,q);break}
      if (q.kind === "evade" || q.kind === "duel" || q.kind === "borrow") {
        emit(g, { type: "skill", actor, name: action.name });
        g.stack.push({ kind: "request", request: q, seats: assistants(g,q) });
      } else {
        if(action.name==="msgs-2846-classic/sk-2847"){
          if(!jingce(g,actor,g.revision,true))throw Error("Invalid 精策");
          dispatch(g,{point:"出牌阶段结束时",actor});
          break;
        }
        if(action.name==="msgs-14393-classic/sk-14394"){
          dispatch(g,{point:"出牌阶段结束时",actor});
          if(!guansha(g,actor,g.sequence,true))throw Error("Invalid Guansha");
          break;
        }
        const r = activeRules(g,actor).find(r=>activeName(r.id) === action.name);
        g.stack.push({kind:"resume"});
        if(activateLou(g,g.players[actor],action.name))break;
        if(g.contest && contestActivation(g,actor,action.name)) break;
        if(g.scenario.training && startTalent(g,actor,action.name))break;
        if(g.scenario.training && action.name==="机捷"){
          g.turn.flags.push(action.name);
          emit(g,{type:"skill",actor,name:action.name});
          g.stack.push({kind:"trait",actor,name:action.name});
          break;
        }
        if (r) {
          g.turn.flags.push(action.name);
          trace(g,{point:"主动发动",actor,amount:r.id});
        } else g.stack.push({kind:"selectSkill",actor,name:action.name,cards:[],targets:[]});
      }
      break;
    case "choose":
      if (q.kind === "draft") chooseGeneral(g, actor, action.index);
      else if (q.kind === "pick" && !qingAnswer(g,actor,action.index)) g.stack.push(...[...q.options[action.index].steps].reverse());
      break;
    case "play": {
      const use=action.via==="msgs-2593-classic/sk-2658"?openHuomoUse(previous,g,action,q):{actor,card:action.card,target:action.target,extra:action.extra,as:action.as,materials:action.materials};
      if(g.scenario.contest!=="pact" || !askSupport(g,use))commit(g,use);
      break;
    }
    case "recast":
      if(g.scenario.training && g.scenario.cards[action.card].family==="装备")
        emit(g,{type:"skill",actor,name:"怀柔"});
      g.stack.push({ kind: "resume" }, { kind: "draw", actor, count: 1 });
      discard(g,action.card,detach(g,g.players[actor],action.card));
      emit(g, { type: "recast", actor, card: action.card });
      break;
    case "end":
      if(g.turn.fury)delete g.turn.fury;
      dispatch(g,{point:"出牌阶段结束时",actor});
      if(g.scenario.training)afterPlay(g,g.players[actor]);
      break;
    case "discard":
      if(g.scenario.training || g.players[actor].general?.versionKey==="msgs-1532-classic")g.turn.scraps=[...g.turn.scraps??[],action.card];
      g.stack.push({ kind: "resume" });
      discard(g,action.card,detach(g,g.players[actor],action.card,true,"discard"));
      emit(g, { type: "discard", actor, card: action.card });
      qingDiscarded(g,action.card);
      if(g.scenario.training)creditDiscard(g,g.players[actor]);
      break;
    case "respond":
    case "pass":
      if (q.kind === "play" || q.kind === "discard" || q.kind === "draft" || q.kind === "pick") throw new Error("Unexpected response");
      if(action.type==="respond"&&action.via==="msgs-2593-classic/sk-2658"){
        const use=openHuomoUse(previous,g,action,q);
        if(q.kind==="evade")beginHuomoEvade(g,q,use);
        else if(q.kind==="rescue"){
          g.stack.push({kind:"rescue",source:q.source,target:q.target,seats:[actor,...q.rest]});
          commit(g,use,false,actor,false);
        }else if(q.kind==="borrow")commit(g,use,false,actor,false);
        else throw Error("Unsupported Huomo response");
      }else answer(g, q, action.type === "pass" ? null : action);
      break;
  }
  advance(g);
  if(g.result!==null&&g.huomoActive)closeHuomoSlash(g,g.huomoActive.token);
  if(g.hanSupplies){
    const remaining=g.hanSupplies.filter(r=>g.resolving.includes(r.card) &&
      !g.transfers.some(m=>m.id===r.card && m.src===2 && m.dst!==2));
    if(remaining.length)g.hanSupplies=remaining;else delete g.hanSupplies;
  }
  if(g.players.some(p=>p.general?.versionKey==="msgs-2593-classic")){
    g.nativeBladeEvents=g.events.flatMap(e=>e.seq>previous.sequence&&(e.type==="play"||e.type==="respond")?[{type:e.type,actor:e.actor,card:e.card,target:e.type==="play"?e.target??null:null,as:e.as??"",seq:e.seq,turn:e.turn}]:[]);
  }else delete g.nativeBladeEvents;
  const lordBefore=zhongLordView(previous);
  if(g.players.some(p=>p.general?.versionKey==="msgs-2593-classic")&&(lordBefore.menu.length||lordBefore.ask.length||action.type==="activate"&&action.name==="激将")){
    g.nativeLordEvents=g.events.flatMap(e=>e.seq>previous.sequence&&(e.type==="play"||e.type==="respond"||e.type==="skill"||e.type==="damage")?[{type:e.type,actor:e.actor,target:e.type==="play"?e.target??null:null,card:e.type==="play"||e.type==="respond"?e.card:0,name:e.type==="skill"?e.name:"",as:e.type==="play"||e.type==="respond"?e.as??"":"",seq:e.seq,turn:e.turn,source:e.type==="damage"?e.source??g.players.length:g.players.length,amount:e.type==="damage"?e.amount:0,nature:e.type==="damage"?e.nature:""}]:[]);
  }else delete g.nativeLordEvents;
  if(previous.attempts || action.type==="activate")rememberDecline(previous,g,action);
  if (before) {
    const c=command(action);
    const active=beginUse(before.receipts,c);
    if(active.length || supplyUse(before,c,g.transfers))g.receipts=receiptsAfter(before,c,g.transfers);
    certify(before,project(g),c);
  }
  if (g.contest) certifyContest(previous,g,action);
  if (g.scenario.training)certifyTrial(previous,g,action);
  return {state:g, action};
}
