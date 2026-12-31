import {committedUse} from "./atomic/use-history.ts";
import {pointStep,pointWindow,pointView} from "./atomic/point-check.ts";
import {matchMarkTrace,registeredMark} from "./ruleset/marks.ts";
import {answerMatches,answerPrompt,pendingRuleAnswer} from "./ruleset/answers.ts";
import {sameData} from "./same-data.ts";
import {counterMatches,counterView} from "./atomic/counter-check.ts";
import {replayHeader,completeEvidence} from "./replay-schema.ts";
import {delayMatches,delayTag,delayView,reuseUse,conversionKind} from "./atomic/delay-check.ts";
import {seriesView,sequenceMatches} from "./atomic/sequence-check.ts";
import {loadout} from "./intent.ts";
import {decisionView,decisionResult,decisionMatches} from "./atomic/decision-check.ts";
import {strikeMatches,strikeView} from "./atomic/strike-check.ts";
import {rewardState,rewardMatches} from "./atomic/progress-check.ts";
import {conversionKey,growthFor,recoveryFor} from "./skill-dsl/progress-book.ts";
import {prepared,paymentView,paymentMatches} from "./atomic/payment-check.ts";
import {reserveState,reserveView,reserveMatches} from "./atomic/reserve-check.ts";
import {reserveFor,exceptionFlag,suitExempt,postSuit} from "./skill-dsl/reserve-book.ts";
import {reactionCue,reactionView,reactionMatches,trackView} from "./atomic/reaction-check.ts";
import {restricted,restrictionFlag} from "./skill-dsl/reaction-book.ts";
import {giftActionChoice,giftActionMatches,giftActionTag} from "./atomic/gift-action.ts";
import {giftMatches} from "./atomic/gift-check.ts";
import {giftChoice,requestMatches,discardGiftStep,phaseTag} from "./atomic/gift-phase.ts";
import {returnView,returnMatches,returnRoute,returningDiscard,physicalChoice} from "./atomic/gift-return.ts";
import {giftLimit} from "./skill-dsl/gift-book.ts";
import {collection,fieldLimit,thresholdFor} from "./skill-dsl/field-book.ts";
import {queuedDraws} from "./atomic/distribution.ts";
import {offerMatches} from "./atomic/offer-check.ts";
import {setReceipt,setMatches,rankMatches} from "./atomic/set-check.ts";
import {transferTicket,transferMatches} from "./atomic/transfer-check.ts";
import {transferAt,allocations,allocationMoves} from "./skill-dsl/transfer-book.ts";
import {recordWire} from "./atomic/record-wire.ts";
import {comparisonWire} from "./atomic/comparison-wire.ts";
import {asking,phaseWindow,phaseRequest as skipRequest,phaseStep} from "./atomic/phase-offer.ts";
import {visible} from "./intent.ts";
import { localOrder, offerSize } from "./draft.ts";
import {ruleIdentity,reviewedRule,ruleEdition,poolKeys} from "../content/identity-pool.ts";
import {identityDeck,outsideDeck} from "./deck.ts";
import {offerView} from "./atomic/offer-view.ts";
import {attachedGate,fieldMatches,fieldView} from "./atomic/field-check.ts";
import {preparationView} from "./atomic/preparation-view.ts";
import {gateMatches} from "./atomic/gate-check.ts";
import {recordMatches,emptyRecords} from "./atomic/record-check.ts";
import {comparisonMatches} from "./atomic/comparison-check.ts";
import {suspended} from "./impact.ts";
import {judgmentMatches,judgmentView,judgmentTag} from "./atomic/judgment-check.ts";
import {suitMatches,suitView,suitTag} from "./atomic/suit-check.ts";
import {closingReceipt,closingTag,closingWindow,closingSettlement} from "./skill-dsl/closing.ts";
import {actionPrograms,historyPrograms} from "./skill-dsl/installed.ts";
import {refundView} from "./atomic/refunds.ts";
import {refundTransition,physicalRefund} from "./atomic/refund-check.ts";
import {claimView,claimMatches} from "./atomic/claim-check.ts";
import {appliedView,appliedMatches} from "./impact.ts";
import {collectionView,collectionMatches} from "./atomic/collection-check.ts";
import {phaseView,phaseMatches} from "./atomic/phase-check.ts";
import {stockMatches,stockView} from "./atomic/stock-check.ts";
import {stockLimit,stockSpent} from "./skill-dsl/stock-book.ts";
import {encodeAim,equipFor} from "./skill-dsl/staged-book.ts";
import {restrictionMatches,installMatches,expansionMatches} from "./atomic/staged-check.ts";
import {receiptCards} from "./atomic/transfers.ts";
import { frameUse, declarationOK, carried, legalDelay, recognized } from "./conversions.ts";
import { discardPlan,hasHandRules } from "./ruleset/permissions.ts";
import { statQuery, listens, activeEvent, activeName, canInvoke } from "./ruleset/core.ts";
import { statusMatches } from "./status.ts";
import { actionCode, lifeCode, promptCode, results, roleCode } from "./codes.ts";
import { catalog, phases, pilotRoster, roster } from "./generated.ts";
import type { Action, Game } from "./model.ts";
import { rule } from "./vm.ts";
import { attached, hand, stored, delay, gear, trash, table, deck } from "./movement.ts";
import { rankMultiple,validIntent, cardTag, extended, rulesView } from "./intent.ts";
import { assistants } from "./rules.ts";
import { windows, validWindows } from "./windows.ts";
import { scheduled } from "./schedule.ts";
import { nextUsage } from "./usage.ts";
import { trialVitals } from "./health.ts";
import type { Vitals } from "./health.ts";

// The projection is shared by the live transaction boundary and the JSON
// files consumed by formal/Main.lean. It contains hidden cards, so it must
// never be passed to a bot, display widget or public match log.
export function project(g: Game) {
  const q = g.prompt;
  const ruleAnswer=pendingRuleAnswer(g);
  requireRule(ruleAnswer!==null,"rule answer options");
  const demand = !q ? 0 : q.kind === "assist" ? q.request.kind === "evade" ? 1 : 2 :
    q.kind === "evade" ? 1 : q.kind === "duel" || q.kind === "borrow" ? 2 :
    q.kind === "counter" ? 3 : q.kind === "rescue" ? 4 : 0;
  const callAllowed = q?.kind === "play" ?
    assistants(g,{kind:"lordAttack",actor:q.actor,target:q.actor}).length > 0 :
    (q?.kind === "evade" || q?.kind === "duel" || q?.kind === "borrow") && assistants(g,q).length > 0;
  const slashReply = q?.kind === "assist" && q.request.kind === "lordAttack" ? 1 :
    (q?.kind === "assist" && q.request.kind === "borrow" && q.request.actor === g.turn.seat ||
     q?.kind === "borrow" && q.actor === g.turn.seat) ? 2 : 0;
  const restore=returnView(g,q?.kind==="pick"?q.options[0]?.steps[0]:undefined);
  const followUps = restore.tag?restore.follow:q?.kind === "pick" ? q.options.flatMap((opt,i) =>
    opt.steps.some(e=>e.kind === "launch" && e.use.actor === g.turn.seat || e.kind==="collection"&&e.stage==="target"&&e.actor===g.turn.seat || e.kind==="phaseCost"&&e.stage==="attack"&&e.actor===g.turn.seat ||
      e.kind==="offer" && e.stage==="inspect" && e.card===null && e.actor===g.turn.seat ||
      e.kind==="sequence" && e.stage==="commit" && e.action.type==="play" &&
        e.action.actor===g.turn.seat && ["杀","火杀","雷杀"].includes(e.action.as??"")) ? [i] : []) : [];
  const people = g.players.map((p,i) => {
    requireRule(p.seat === i && p.role != null, "seat index or identity");
    const pending = (q?.kind === "rescue" && q.target === i) ||
      g.stack.some(e => e.kind === "rescue" && e.target === i);
    return {
      general:ruleIdentity(p.general), slots:Object.keys(p.equipment),
      role:roleCode[p.role], hp:p.hp, cap:p.maxHp, life:lifeCode[p.life],
      returned:p.spent?.some(key=>key===growthFor(p.general?.versionKey)?.key)??false,
      patients:g.rewards?.owner===i?g.rewards.patients:[],aiding:g.rewards?.owner===i && g.rewards.offer==="aid",
      ...(p.heldExempt?.length?{heldExempt:[...p.heldExempt]}:{}),
      ...(p.equipmentExits?{equipmentExits:p.equipmentExits}:{}),
      ...(p.escrow?.length?{escrow:[...p.escrow]}:{}),
      fields:[...p.fields??[]], awakened:p.spent?.some(k=>k===thresholdFor(p.general?.versionKey)?.key)??false,
      hand:p.hand, equipment:Object.values(p.equipment), storage:p.storage,
      delays:p.delays.map(d=>d.card),
      delayKinds:p.delays.map(d=>["乐不思蜀","兵粮寸断","闪电"].indexOf(d.as ?? g.scenario.cards[d.card].name)),
      treasure:p.equipment.treasure != null, edits:g.edits[i],
      status:{linked:p.linked,faceDown:p.faceDown,shield:p.shield},
      pending, won:g.winners.includes(i), base:p.general?.hp ?? 0, changes:g.changes[i],
    };
  });
  requireRule(g.scenario.cards.length === 162, "identity deck");
  requireRule(g.winners.length === people.filter(p=>p.won).length, "winner seats");
  const pick=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
  const strike=strikeView(g,pick),stage=strike?.menu?.stage;
  const silenceTarget=stage==="planOffer"||stage==="sealPlan"?strike?.menu?.target:undefined;
  const result = results.findIndex(name => name === g.result);
  const count = q?.kind === "draft" ? (g.scenario.identity?.reviewed
    ? offerSize(roleCode[g.players[q.actor].role!],g.draft!.pool[q.actor].length)
    : g.draft!.pool[q.actor].length) :
    q?.kind === "pick" ? q.options.length : q?.kind === "discard" ? q.count : 0;
  const first=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
  const charge=offerView(g,first);
  const preparation=preparationView(g,first);
  const recorded=recordWire(g,first);
  const comparison=comparisonWire(g,first);
  const memory=first?.kind==="sequence"?g.series?.find(s=>s.id===first.id&&s.owner===first.owner)?.memory:undefined;
  const declaration=first?.kind==="sequence"&&first.stage==="commit"&&q?.kind==="pick"&&memory&&first.action.type==="play"
    ? {name:first.action.as??"",prior:memory.names,position:memory.next,cards:q.options.flatMap(o=>{
      const step=o.steps[0];
      return step?.kind==="sequence"&&step.stage==="commit"&&step.action.type==="play"&&step.action.as===memory.names[memory.next]?[step.action.card]:[];
    })}:undefined;
  const waiting=queuedDraws(g);
  const reserve=reserveView(g,first),reward=rewardState(g);
  const reaction=reactionView(g,first),suitTrack=trackView(g);
  const phaseRequest=giftChoice(g,first),activeRequest=giftActionChoice(g,first),request=phaseRequest??activeRequest;
  const requestTag=phaseTag(g.turn.phase,g.players[g.turn.seat]?.general?.versionKey,phaseRequest)||giftActionTag(activeRequest);
  const group=setReceipt(first),offerTicket=charge.ticket,field=fieldView(g,first);
  const transfer=q?.kind==="pick"?transferTicket(first,q.options):undefined;
  const held=suspended(first);
  const interruptions=held?[...g.absorbed??[],held]:g.absorbed;
  const judgment=judgmentTag(g,first);
  const delayPrompt=delayTag(first);
  return {
    counterWindow:counterView(g,first),
    refund:refundView(g),
    pilot:{
      ...collectionView(g,first),
      ...(declaration?{declaration}:{}),
      ...(transfer?{transfer}:{}),
      ...(group?{group}:{}),
      ...(waiting.length?{queuedDraws:waiting}:{}),
      ...(g.visits?.length?{visits:g.visits}:{}),
      ...decisionView(g,first),
      ...(strike?{strike}:{}),
      ...(reward?{reward}:{}),
      ...reserveState(g),
      ...(reserve?{reserve}:{}),
      ...(g.reactionNotice?{reactionCue:reactionCue(g)}:{}),
      ...(reaction?{reaction}:{}),
      ...(suitTrack?{suitTrack}:{}),
      ...(g.relations?{relations:g.relations}:{}),
      ...(request?{giftChoice:request}:{}),
      ...(g.giftRefill!==undefined?{giftRefill:g.giftRefill}:{}),
      ...(g.giftMarks?.length?{gifts:g.giftMarks.map(({program,owner,target,id,turn})=>({program,owner,target,id,turn}))}:{}),
      ...(g.giftRewards?.length?{giftRewards:g.giftRewards}:{}),
      ...(field?{field}:{}),
      ...(offerTicket?{offer:offerTicket}:{}),
      ...(g.inspection?{inspection:g.inspection}:{}),
      ...(silenceTarget!=null?{silenceTarget}:{}),
      ...(g.players.some(p=>p.mountedSilence)?{silenced:g.players.flatMap(p=>p.mountedSilence?[p.seat]:[])}:{}),
      ...(g.stack.some(e=>e.kind==="phaseBody"&&e.phase==="prepare")?{awaitingPrepare:true}:{}),
      ...charge.pending,
      ...(g.awakeningProof?{awakeningProof:g.awakeningProof}:{}),
      ...(interruptions?.length?{interruptions}:{}),
      ...charge.ledger,
      ...preparation.ledger,
      ...claimView(g,first),...appliedView(g),
      ...recorded.closing,
      stockWindow:stockView(g,first),
      ...phaseView(g,first),
      paymentTracks:paymentView(g),
      returns:restore.returns,
      ...(restore.recovery?{recovery:restore.recovery}:{}),
      lockedAttack:charge.lockedAttack,
      delayWindow:delayView(g,first),
      suitWindow:suitView(g,first),
      judgment:judgmentView(g,first),
      ...recorded.credit,
      ...comparison.second,
      ...recorded.loss,
      ...comparison.random,
      ...recorded.damage,
      ...comparison.first,
      tag:charge.tag?charge.tag:preparation.tag?preparation.tag:recorded.tag?recorded.tag:comparison.tag?comparison.tag:judgment?judgment:first?.kind==="suit"?suitTag(first):delayPrompt?delayPrompt:
        first?.kind==="phaseCost"?(first.stage==="plan"?"phasePlan":first.stage==="attack"?"phaseAttack":"phaseSettle"):
        first?.kind==="claim"?"claim-"+first.stage:
        requestTag?requestTag:stage?stage:
        restore.tag?restore.tag:
        q?.kind==="pick" && q.options[0]?.steps[0]?.kind==="chooseAllocation"?"loyalty":
        first?.kind==="staged"?(first.stage==="price"?"raidPay":first.stage==="aim"?"raidAim":first.stage):
        q?.kind==="pick"?closingTag(q.options[0]?.steps??[]):"",
      shown:(g.bookmark?.shown?.card??-1)+1,
      spent:g.players.some(p=>{const a=equipFor(p.general?.versionKey);return a&&p.spent?.includes(a.key)}),
      blocked:g.bookmark?.restricted===g.turn.number,
      range:g.expansion?.reduction??0,cost:g.expansion?.cost??[],raidCard:(g.expansion?.card??-1)+1,
      hit:g.expansion?.hit??0,settled:g.expansion?.settled??false,
      added:g.expansion?.added.map(encodeAim)??[],candidates:g.expansion?.choices.map(encodeAim)??[],
      extra:g.useRecord?.window.quota??0,boost:g.useRecord?.window.boost??false,
      banned:g.useRecord?.ban.cards??[],...receiptCards(g),
    },
    ...replayHeader(ruleEdition(g.scenario),pointView(g)),
    ...(g.scenario.identity?.reviewed ? {reviewed:true as const} : {}),
    ...seriesView(g,first),
    ...decisionResult(g),
    atlasRank:g.atlasRank??0,atlasWine:g.turn.atlasWine??0,borrowUse:q?.kind==="borrow",
    book:g.rules.rules, ruleMarks:g.ruleMarks, journal:g.journal,
    ...(ruleAnswer?{ruleAnswer}:{}),
    revision:g.revision, turn:g.turn.number, phase:phases.indexOf(g.turn.phase), owner:g.turn.seat,
    first:g.first, result, prompt:q ? promptCode[q.kind] : 0, actor:q?.actor ?? 0, count,
    aidedTarget:q?.kind==="assist" && q.request.kind==="lordAttack"?q.request.target:
      ruleEdition(g.scenario)!==1?0:q?.kind==="evade"?q.actor:
      q?.kind==="assist"&&q.request.kind==="evade"?q.request.actor:0,
    demand, patient:q?.kind === "rescue" ? q.target : 0,
    flags:[...g.turn.flags,...stockSpent(g.players[g.turn.seat].general?.versionKey,g.players[g.turn.seat].spent)],
    callAllowed, slashReply, followUps,
    pool:g.draft?.pool.map(row=>row.map(h=>ruleIdentity(h))) ?? [],
    phaseWindow:phaseWindow(g),
    receipts:g.receipts??[],windows:windows(g), transfers:g.transfers, deaths:g.deaths, initialOrder:g.initialOrder, ticks:g.ticks, round:g.turn.round, anchor:g.turn.anchor,
    extra:g.turn.extra, extras:[...g.extraTurns].reverse(),
    usage:{attacks:g.turn.attacks,drank:g.turn.drank,wine:g.turn.wine,pending:g.turn.pending}, modes:g.modes, bonuses:g.bonuses,
    depth:g.stack.length, people, draw:g.drawPile, discard:g.discardPile, resolving:g.resolving, market:g.market,
  };
}

export function command(a: Action) {
  // Only choose uses a menu index. For play/reply zero denotes a legacy
  // declaration, positive values identify an explicit conversion source.
  const via=a.type==="play" || a.type==="respond"?a.via:undefined;
  const source=via===undefined?undefined:conversionKey(via);
  return {
    name:a.type === "activate" ? a.name : a.type === "play" || a.type === "respond" ? a.as ?? "" : "",
    stamp:a.at, actor:a.actor, kind:actionCode[a.type], choice:a.type === "choose" ? a.index : source?.wire.choice??0,
    costs:a.type === "play" || a.type === "respond" ? a.materials ?? [a.card] : "card" in a ? [a.card] : [],
    targets:a.type === "play" && a.target !== null ? [a.target,...a.extra ?? []] : [],
  };
}

export type Frame = ReturnType<typeof project>;
export type Command = ReturnType<typeof command>;

export class KernelViolation extends Error {
  constructor(reason: string) { super("Identity kernel rejected " + reason); }
}
function requireRule(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new KernelViolation(reason);
}
const heroes = new Map<string,number>([...roster,...pilotRoster].map(h=>[h.name,h.hp]));
heroes.set("",0);
export function checkOpening(s: Frame) {
  requireRule(!s.series&&!s.pilot.declaration,"initial sequence ledger");
  requireRule(!s.pilot.decision&&!s.pilot.issued&&!s.decisionBranch&&s.decisionTarget===0&&!s.pilot.claims&&!s.pilot.consumed,"initial sealed ledger");
  requireRule(!s.pilot.strike,"initial strike ledger");
  requireRule(!s.pilot.reward,"initial reward ledger");
  requireRule(!s.pilot.reserve&&!s.pilot.reserveCue&&!s.pilot.namedCards&&!s.pilot.pledges&&!s.pilot.polarity,"initial reserve ledger");
  requireRule(!s.pilot.reactionCue&&!s.pilot.reaction&&!s.pilot.relations&&!s.pilot.suitTrack,"initial reaction ledger");
  requireRule(!s.pilot.giftChoice&&s.pilot.giftRefill===undefined&&!s.pilot.gifts&&!s.pilot.giftRewards,"initial gift ledger");
  requireRule(!s.pilot.returns.length&&!s.pilot.recovery,"initial return ledger");
  requireRule(!s.pilot.paymentTracks.length,"initial payment ledger");
  requireRule(!asking(s)&&!s.phaseWindow.answer.length,"initial phase receipt");
  requireRule(!s.pilot.blocked,"initial turn restriction");
  requireRule(!s.pilot.claimLedger&&!s.pilot.applied,"initial damage ledger");
  requireRule(sameData(s.refund,{program:0,owner:0,anchor:0,used:[],initial:0,card:0,eligible:false}),"initial discard credit");
  requireRule(sameData(s.counterWindow,{clock:0,rng:0,menu:[],pending:[],steps:[]}),"initial damage responses");
  requireRule(sameData(s.pilot.stockWindow,{program:0,menu:[],spent:[],pending:[],response:false,
    rng:0,clock:0,note:null}),"initial pile search ledger");
  requireRule(sameData(s.pilot.delayWindow,{program:0,card:0,current:0,clock:0,menu:[],issued:[],waiting:[],
    expired:[],aims:[],pending:null,result:null,declared:null,skipped:false}),"initial delayed-trick ledger");
  requireRule(sameData(s.pilot.suitWindow,{program:0,scraps:[],menu:[],note:null}),"initial suit ledger");
  requireRule(sameData(s.pilot.judgment,{program:0,cards:[],targets:[],paid:0,retrials:[],pending:[],
    rewards:[],journal:[],issued:[],waiting:[],answered:[],current:0,clock:0}),"initial judgment ledger");
  requireRule(!s.pilot.phaseAccount,"initial phase ledger");
  requireRule(!s.pilot.collection&&!s.pilot.collectionNotes&&
    s.people.every(p=>p.heldExempt===undefined&&p.equipmentExits===undefined),"initial collection ledger");
  requireRule(emptyRecords(s),"initial recorded events");
  checkFrame(s);
  requireRule(s.revision === 0 && s.prompt === 1 && s.actor === s.first && s.depth === 0 &&
    sameList(s.draw,identityDeck(s.reviewed)) && s.phase === 0 && s.turn === 0 && s.result === 0 &&
    !s.usage.attacks && !s.usage.wine && !s.usage.pending && !s.usage.drank && !s.modes.length && s.bonuses === 0 && !s.transfers.length,"opening");
}
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
const unique = (ids: number[] | string[]) => new Set<string | number>(ids).size === ids.length;

// Mirrors Cards.histogram, with an early rejection on duplicate ids.
// The public harvest row aliases resolving cards; it never owns them.
function allowance(s:Frame) {
  const p=s.people[s.actor];
  const hp=Math.max(0,p?.hp??0)+(p && giftLimit(p.general)?p.cap:fieldLimit(p?.general,p?.fields.length??0))+
    (s.actor===s.owner?stockLimit(p?.general,s.flags):0);
  const limit=listens(s.book,"@handLimit") ? statQuery(s.book,rulesView(s),"@handLimit",s.actor,hp) : hp;
  return (p?.heldExempt?.length&&s.actor===s.owner) || hasHandRules(s.book) || s.flags.some(f=>exceptionFlag(f) || restrictionFlag(f))?paymentSet(s,limit).allowance:limit;
}
function paymentSet(s:Frame,limit:number){
  const family=["基本","锦囊","延时","装备"] as const;
  const hand=s.people[s.actor]?.hand??[];
  const held=s.actor===s.owner?s.people[s.actor]?.heldExempt??[]:[];
  return discardPlan(s.book,rulesView(s),s.actor,hand,limit,
    id=>({name:catalog[id][0],family:family[catalog[id][1]]}),
    i=>suitExempt(s.flags,s.actor,catalog[i][2]) || held.includes(i),
    i=>restricted(s.flags,s.turn,s.actor,catalog[i][1]));
}
export function checkFrame(s: Frame) {
  requireRule(completeEvidence(s),"missing or unsupported replay evidence");
  if(s.reviewed)requireRule(s.pool.every(row=>row.every(reviewedRule)) &&
    s.people.every(p=>p.general===""||reviewedRule(p.general)),"unreviewed general");
  if(s.ruleAnswer)requireRule(answerPrompt(s,s.ruleAnswer),"rule answer prompt");
  // Includes the opening frame and every subsequent unfinished draft.
  if(s.prompt===1)requireRule(Array.isArray(s.ruleMarks)&&s.ruleMarks.length===0&&
    Array.isArray(s.journal)&&s.journal.length===0,"initial rule evidence during draft");
  requireRule(pointWindow(s),"per-point offer");
  if(s.receipts.length)requireRule(s.revision>0 && unique(s.receipts.map(r=>r.id)) &&
    s.receipts.every(r=>natural(r.id) && natural(r.kind) && r.kind<=6 && (s.resolving.includes(r.id) ||
      s.people.some(p=>p.delays.some((id,i)=>id===r.id && p.delayKinds[i]===r.kind)))),"inactive conversion");
  requireRule(s.ruleMarks.every(k=>natural(k.owner) && k.owner < s.people.length && natural(k.id) && registeredMark(s.book,k.id)) &&
    new Set(s.ruleMarks.map(k=>k.owner+"#"+k.id)).size === s.ruleMarks.length,"rule markers");
  requireRule([s.revision,s.turn,s.phase,s.owner,s.first,s.result,s.prompt,s.actor,s.count,s.depth,s.usage.attacks,s.bonuses].every(natural) &&
    s.modes.every(natural),"header");
  requireRule(natural(s.demand) && natural(s.patient) &&
    (s.prompt === 5 ? s.demand >= 1 && s.demand <= 4 : s.demand === 0) &&
    (s.demand === 4 ? s.people[s.patient]?.life === 1 : s.patient === 0),"reply demand");
  requireRule(natural(s.round) && natural(s.anchor) && (s.turn === 0 ?
    !s.round && !s.anchor && !s.extra && !s.extras.length && !s.ticks.length && !s.deaths.length && !s.initialOrder.length :
    s.round > 0 && s.anchor < s.people.length && (s.extra || s.owner === s.anchor)) &&
    s.extras.every(i=>natural(i) && i < s.people.length) && (!s.result || !s.extras.length),"turn context");
  requireRule((!s.usage.pending || (s.prompt === 2 || s.prompt === 5) && !s.usage.wine &&
      s.resolving.some(i=>recognized(s.receipts,i,catalog[i]?.[0],"酒"))) &&
    (!(s.usage.pending || s.usage.wine) || s.usage.drank) &&
    (!s.slashReply || (s.slashReply === 1 || s.slashReply === 2) && s.demand === 2) &&
    (s.slashReply===1 ? natural(s.aidedTarget) && s.aidedTarget<s.people.length && s.aidedTarget!==s.owner :
      s.ruleEdition===1&&s.demand===1?natural(s.aidedTarget)&&s.aidedTarget<s.people.length:s.aidedTarget===0) &&
    s.followUps.every(i=>natural(i) && i < s.count && s.prompt === 2),"usage context");
  if (asking(s)) {
    const owner = s.people[s.owner];
    requireRule(s.prompt === 2 && s.phase === 3 && s.actor === s.owner && s.count === 2 &&
      sameList(s.phaseWindow.request,skipRequest(s)) &&
      !s.followUps.length && !s.resolving.length && owner.life === 0 &&
      (s.ruleEdition===1||rule("overflow",owner.hand.length,allowance(s)) > 0),
      "phase skip choice");
  }
  if (s.prompt === 1) {
    const pool = s.pool.flat();
    const remaining = poolKeys.length - s.revision;
    const taken = s.people.map(p => p.general).filter(Boolean);
    const proper = s.reviewed ?
      unique(taken) && s.pool.every(row => row.length === remaining && unique(row) && row.every(k => !taken.includes(k))) &&
      s.actor === localOrder(s.first)[s.revision] && s.count === offerSize(s.people[s.actor]?.role,remaining) :
      s.pool.every(row => row.length === s.count) && unique(pool) &&
      s.count <= 3 && s.actor === (s.first+s.revision)%s.people.length;
    requireRule(s.pool.length === s.people.length && proper && s.count >= 1 &&
      pool.every(n => n && heroes.has(n)) && s.revision < s.people.length &&
      s.people[s.actor]?.general === "" && s.people.filter(p=>p.general === "").length + s.revision === s.people.length &&
      s.people.every(p=>p.hp === 4 && p.cap === 4 && !p.changes.length && !p.edits.length &&
        !p.status.linked && !p.status.faceDown && !p.status.shield) &&
      s.draw.length === identityDeck(s.reviewed).length && s.phase === 0 && s.depth === 0 && !s.usage.attacks && !s.usage.drank &&
      !s.usage.wine && !s.usage.pending && !s.modes.length && !s.bonuses,"draft");
  } else requireRule(!s.pool.length,"post-draft pool");
  requireRule(validWindows(s),"response priority or counter chain");
  const freq = new Uint8Array(162);
  function add(ids:readonly number[]) {
    for (const id of ids) {
      requireRule(natural(id) && id < 162 && freq[id] === 0,"physical card " + id);
      freq[id] = 1;
    }
  }
  add(outsideDeck(s.reviewed)); add(s.draw); add(s.discard); add(s.resolving);
  const counts = [0,0,0,0], alive = [0,0,0,0];
  let living = 0;
  for (const p of s.people) {
    requireRule(natural(p.cap) && natural(p.status.shield) && natural(p.role) && natural(p.life),"player fields");
    add(p.hand); add(p.fields); add(p.escrow??[]); add(p.equipment); add(p.storage); add(p.delays);
    requireRule(p.delays.length === p.delayKinds.length && p.delayKinds.every(natural) && unique(p.delayKinds),"delays");
    requireRule(p.slots.length === p.equipment.length && unique(p.slots) && p.slots.every((slot,i) =>
      slot && slot === catalog[p.equipment[i]][4]) && p.treasure === p.slots.includes("treasure"),"equipment slots");
    requireRule(p.delays.every((id,i)=>legalDelay(s.receipts,id,p.delayKinds[i],catalog[id][0],catalog[id][2]===3)),"delay type");
    requireRule(heroes.get(p.general) === p.base,"unknown general or base HP");
    const owned = p.hand.length + p.equipment.length + p.storage.length + p.delays.length + p.fields.length + (p.escrow?.length??0);
    requireRule(rule("person",p.hp,p.cap,p.life,owned,+(p.status.linked || p.status.faceDown || p.status.shield !== 0),+p.pending,s.result,p.role,p.storage.length,+p.treasure),"player");
    requireRule(rule("winner",s.result,p.role,p.life) === +p.won,"winner");
    counts[p.role]++;
    if (p.life !== 2) { living++; alive[p.role]++; }
  }
  requireRule(!freq.includes(0),"missing card");
  requireRule(unique(s.market) && s.market.every(id=>s.resolving.includes(id)),"market");
  const lord = s.people[s.first], actor = s.people[s.actor];
  requireRule(rule("layout",s.people.length,...counts,lord?.role ?? 4),"layout");
  requireRule(rule("outcome",Number(lord.life !== 2),living,alive[2],alive[3]) === s.result,"result");
  requireRule(rule("boundary",s.phase,s.owner,s.turn,s.people.length,s.prompt,s.actor,actor?.life ?? 3,
    s.count,actor?.hand.length ?? 0,allowance(s),s.depth,s.resolving.length,s.result),"decision boundary");
}

// Every UI, bot, save and replay action enters through this check in act().
// The expansion layer additionally checks the full card/skill target list.
export function authorize(s:Frame,c:Command) {
  requireRule([c.actor,c.stamp,c.kind,c.choice].every(natural) &&
    rule("command",s.result,s.revision,s.actor,s.prompt,s.count,c.stamp,c.actor,c.kind,c.choice),"command");
  const p = s.people[s.actor];
  requireRule((c.kind === 5 || c.kind === 3) ? c.costs.length === 1 :
    (c.kind === 2 || c.kind === 6) ? c.costs.length > 0 : !c.costs.length,"payment size");
  requireRule(unique(c.costs) && c.costs.every(i => p.hand.includes(i) ||
    (c.kind !== 5 && (p.storage.includes(i) || p.equipment.includes(i)))),"payment ownership");
  if(c.kind===5)
    requireRule(paymentSet(s,0).choices.includes(c.costs[0]),"protected hand");
  requireRule((c.kind === 2 || c.targets.length === 0) && unique(c.targets) &&
    c.targets.every(i => s.people[i]?.life === 0),"targets");
  requireRule(validIntent(s,c),"card or skill");
}

function sameList<T>(a: readonly T[], b: readonly T[]) {
  return a.length === b.length && a.every((x,i)=>x === b[i]);
}

function locations(s: Frame) {
  const board = new Uint8Array(162);
  const mark = (ids: number[], at: number) => { for (const id of ids) board[id] = at; };
  for(const id of outsideDeck(s.reviewed))board[id]=35;
  mark(s.draw,deck);
  mark(s.discard,trash);
  mark(s.resolving,table);
  s.people.forEach((p,i) => {
    mark([...p.fields,...p.escrow??[]],attached(i)); mark(p.hand,hand(i)); mark(p.equipment,gear(i)); mark(p.storage,stored(i)); mark(p.delays,delay(i));
  });
  return board;
}

const category = (z: number) => z < 3 ? z : z>=43 ? 7 : 3 + (z-3)%4;
function permitsPile(s:Frame,z:number,id:number) {
  const p=s.people[z-43];
  return p && (!!collection(p.general) || !!reserveFor("closing",p.general) ||
    s.people.some(t=>t!==p&&postSuit(t.general,catalog[id][2])));
}
export function receiptsAfter(s:Frame,c:Command,moves:Frame["transfers"]){
  if(reuseUse(s,c,moves))
    return carried([...s.receipts,{id:s.pilot.delayWindow.card-1,kind:conversionKind(s)}],moves.slice(1));
  return carried(frameUse(s,c),moves);
}
function checkTransfers(before: Frame, next: Frame, c: Command) {
  const n = before.people.length;
  const deal = before.prompt === 1 && next.prompt !== 1;
  const initial = next.initialOrder;
  const excluded = outsideDeck(before.reviewed);
  requireRule(deal ? initial.length === identityDeck(before.reviewed).length && unique(initial) &&
    initial.every(i=>natural(i) && i < 162 && !excluded.includes(i))
    : !initial.length,"initial shuffle");
  const stock = [...(deal ? initial : before.draw)], waste = [...before.discard];
  let sweeping = false;
  const board = locations(before);
  const claims=next.transfers.filter(m=>m.src===trash && category(m.dst)===3);
  const reuse=reuseUse(before,c,next.transfers);
  if(claims.length && reuse){
    requireRule(claims.length===1,"extra discard payment hop");
  }else if(claims.length && before.refund.card){
    requireRule(claims.length===1&&physicalRefund(before,c,claims[0].id,claims[0].dst),"single discard return");
  }else if(claims.length && returningDiscard(before)){
    requireRule(returnRoute(before,next,c),"invalid discard recovery");
  }else if(claims.length){
    const plan=transferAt("useEnd",before.people[before.actor].general);
    const facts={actor:before.owner,targets:before.pilot.aims,live:before.people.flatMap((p,i)=>p.life===0?[i]:[]),
      use:before.pilot.slash,reply:before.pilot.dodges,answered:true};
    const options=plan?allocations(plan,facts):[],selected=options[c.choice];
    const price=plan&&selected?allocationMoves(plan,facts,selected).filter(m=>m.from==="reply"):[];
    requireRule(!!plan&&!!selected&&before.count===options.length+1&&claims.length===price.length&&
      claims.every((m,i)=>m.dst===hand(price[i].actor)&&m.id===price[i].card)&&
      before.pilot.tag==="loyalty"&&before.actor===before.owner&&before.phase===3&&before.prompt===2&&c.kind===0&&
      sameList(claims.map(m=>m.id),before.pilot.dodges)&&
      next.transfers.every(m=>m.src!==deck&&m.dst!==deck),"move "+claims[0].id+" from "+claims[0].src+" to "+claims[0].dst+" (unverified response recovery)");
  }
  for (const m of next.transfers) {
    const recovery=m.src===trash && category(m.dst)===3;
    requireRule(natural(m.id) && !excluded.includes(m.id) && natural(m.dst) && board[m.id] === m.src &&
      m.src !== m.dst && (m.src>=43 ? (m.dst===trash || m.dst===table) && permitsPile(before,m.src,m.id) :
        m.dst>=43 ? m.src===table && permitsPile(before,m.dst,m.id) :
        m.dst < 3+4*n && (recovery || rule("path",category(m.src),category(m.dst)))),
      "move " + m.id + " from " + m.src + " to " + m.dst);
    requireRule(!m.bottom || m.src === table && m.dst === deck,"return to deck bottom");
    if (m.src === trash) {
      const index = waste.indexOf(m.id);
      if(recovery){
        requireRule(!sweeping && index>=0,"response unavailable");
        waste.splice(index,1);
        board[m.id]=m.dst;
        continue;
      }
      requireRule(m.dst === deck && (sweeping || !stock.length) && index >= 0,"invalid shuffle");
      waste.splice(index,1);
      stock.push(m.id);
      sweeping = !!waste.length;
    } else {
      requireRule(!sweeping,"interrupted shuffle");
      if (m.src === deck) requireRule(stock.pop() === m.id,"draw from deck top");
      else if (m.dst === deck) {
        requireRule(m.src === table,"return to deck");
        if (m.bottom) stock.unshift(m.id);
        else stock.push(m.id);
      } else if (m.dst === trash) waste.push(m.id);
    }
    board[m.id] = m.dst;
  }
  requireRule(!sweeping && sameList(stock,next.draw) && sameList(waste,next.discard),"pile order");
  const after = locations(next);
  requireRule(board.every((z,i)=>after[i] === z),"unrecorded card transfer");
  checkDeaths(before,next);
  const destination = c.kind === 2 || c.kind === 6 ? table : trash;
  requireRule(c.costs.every(i=>next.transfers.find(m=>m.id === i)?.dst === destination),"payment transfer");
  if (before.prompt !== 1) return;
  if (next.prompt === 1) requireRule(!next.transfers.length,"early deal");
  else for (let i=0;i<4*n;i++) {
    const m = next.transfers[i];
    requireRule(m?.src === deck && m.dst === hand((before.first+Math.floor(i/4))%n),"initial deal");
  }
}

// The scheduler establishes which death ends the game. For each earlier
// death reconstruct the inventory at the award, including reshuffles.
function checkDeaths(s:Frame,t:Frame) {
  const victims = t.ticks.filter(tick=>tick.kind===4).map(tick=>tick.value);
  requireRule(sameList(victims,t.deaths.map(r=>r.victim)),"death record");
  if (!victims.length) return;
  const board = locations(s);
  let cursor = 0, last = 0;
  for (let i=0; i<t.deaths.length; i++) {
    const {victim,credit,start,stop} = t.deaths[i];
    const result = i+1 === t.deaths.length ? t.result : 0;
    requireRule(natural(victim) && victim < s.people.length && natural(start) && natural(stop) &&
      last <= start && start <= stop && stop <= t.transfers.length,"award position");
    last = stop;
    requireRule(credit === null || (natural(credit) && credit<s.people.length && s.people[credit].life!==2 &&
      !victims.slice(0,i+1).includes(credit)),"dead source");
    if (result) for (let j=start;j<t.transfers.length;j++) {
      const m = t.transfers[j];
      requireRule(m.dst===trash && (m.src===table || m.src===attached(victim) || (hand(victim)<=m.src && m.src<=stored(victim))),"late transfer");
    }
    const k = credit ?? s.people.length;
    const award = rule("reward",result,s.people[k]?.role ?? 4,s.people[victim].role);
    if (!award) {
      requireRule(start===stop,"unexpected death reward");
      continue;
    }
    for (;cursor<start;cursor++) {
      const m = t.transfers[cursor];
      board[m.id] = m.dst;
    }
    const moves = t.transfers.slice(start,stop);
    if (award === 1) {
      const expected = Math.min(3,board.filter(z=>z===deck || z===trash).length);
      requireRule(moves.every(m=>m.src===trash && m.dst===deck || m.src===deck && m.dst===hand(k)) &&
        moves.filter(m=>m.src===deck).length===expected,"rebel reward");
    } else {
      const from = (z:number)=>z===hand(k) || z===gear(k) || z===stored(k);
      const ids = new Set(moves.map(m=>m.id));
      requireRule(moves.every(m=>from(m.src) && m.dst===trash) && ids.size===moves.length &&
        board.every((z,id)=>from(z)===ids.has(id)),"lord penalty");
    }
  }
}

// OpenSha.Closing. No extra play step is allowed once the player ends play.
// The compiled query supplies the source of each phase request.
function closePhase(s: Frame,t: Frame,c: Command) {
  requireRule(phaseStep(s,t,c),"phase request or selected branch");
  const ownReply=s.ruleEdition===1&&s.phase===3&&c.kind===6&&c.actor===s.owner;
  if(s.turn===t.turn&&(s.flags.includes("usedAttack")||(c.kind===2||ownReply)&&cardTag(c)===1)){
    requireRule(t.flags.includes("usedAttack"),"forgotten attack before phase skip");
  }
  const disposition=refundTransition(s,t,c);
  requireRule(disposition!=="invalid","single discard batch, recipient credit or return");
  if(disposition==="settled")return;
  const request=discardGiftStep(s,t,c,allowance);
  requireRule(request!=="invalid","phase gift and compulsory discard");
  if(request==="settled")return;
  if (c.kind !== 4 && !asking(s) && s.prompt !== 4) return;
  const p = s.people[s.actor], q = t.people[t.actor];
  const past = t.turn > s.turn || (t.turn === s.turn && t.phase > 4);
  const same = s.turn === t.turn && t.actor === s.actor && q?.hp === p.hp && allowance(t) === allowance(s);
  if (c.kind === 4) {
    const route = rule("closePlay",p.hand.length,allowance(s),Number(!!skipRequest(s).length),s.ruleEdition??0);
    if (route === 1) return requireRule(past,"end play");
    if (route === 2) return requireRule(same && asking(t) && sameList(t.phaseWindow.request,skipRequest(s)) &&
      sameList(q.hand,p.hand),"offer phase skip");
  } else if (asking(s)) {
    if(c.choice===0 || rule("overflow",p.hand.length,allowance(s))===0)return requireRule(past,"finish discard");
  } else {
    if (s.count === 1) return requireRule(past,"last discard");
    const remaining = p.hand.filter(id=>id !== c.costs[0]);
    return requireRule(same && t.prompt === 4 && t.count === s.count-1 &&
      sameList(q.hand,remaining),"discard countdown");
  }
  requireRule(same && t.prompt === 4 && t.count === rule("overflow",p.hand.length,allowance(s)) &&
    sameList(q.hand,p.hand),"mandatory discard");
}

// The wire format is JSON data. Object insertion order carries no rule
// meaning. Array order (including keys and skill names) does.
function useLedger(before:Frame,next:Frame,c:Command){
  const counters=historyPrograms.filter(a=>a.listen==="use");
  const used=c.actor===before.owner&&committedUse(before,c);
  return counters.every(a=>{
    const flag=a.key+"/use";
    const old=before.flags.filter(f=>f===flag).length,now=next.flags.filter(f=>f===flag).length;
    if(before.turn!==next.turn||next.people[next.owner]?.general!==a.versionKey)return now===0;
    return now===old+Number(used);
  });
}
// Rebuild a storage charge from physical moves. This also checks losses
// outside the activation itself, such as spending equipment as a card.
function storageLedger(s:Frame,t:Frame){
  if(!s.reviewed)return true;
  return actionPrograms.every(a=>{
    if(a.order!=="equipment" || a.cards.pay!=="store" || !a.once)return true;
    const id=s.people[s.owner]?.equipment.find(i=>catalog[i][0]===a.key);
    const paid=id!=null && t.transfers.some(m=>m.src===hand(s.owner) && m.dst===stored(s.owner));
    const lost=id!=null && t.transfers.some(m=>m.src===gear(s.owner) && m.id===id);
    const spent=s.flags.includes(a.key);
    const expected=s.turn===t.turn && !lost && (spent||paid);
    return !(paid&&spent) && t.flags.filter(f=>f===a.key).length===Number(expected);
  });
}

function patientAtGrowth(s:Frame,t:Frame,patients:readonly number[]){
  const witness=t.pilot.awakeningProof;
  if(!witness||!patients.includes(witness.patient))return false;
  const {patient,prefix}=witness,initial=s.people[patient],changes=t.people[patient]?.changes;
  if(!initial||!changes||!natural(prefix)||prefix>changes.length)return false;
  let v={hp:initial.hp,cap:initial.cap,life:initial.life};
  for(const d of changes.slice(0,prefix))v=trialVitals(v,d,false);
  return v.life===0 && v.hp<v.cap;
}
// The scheduler also consumes a queued extra turn for a dead seat, but
// only actual turns enter phase zero. Even a face-down turn has that tick.
// View.anchor is the active seat, not the previous ordinary turn's anchor.
function journalTurns(s:Frame,t:Frame){
  let current={owner:s.owner,extra:s.extra};
  const turns=[current];
  for(const {kind,value} of t.ticks){
    if(kind<=1)current={owner:value,extra:kind===1};
    if(kind===2&&value===0)turns.push(current);
  }
  return turns;
}

// A choice may finish several turns. Threshold skills are earned by the
// submitted choice itself. Automatic growth only takes effect on entering
// its owner's preparation and must explain *all* observations at once.
function journalLoadouts(s:Frame,t:Frame){
  if(!t.journal.length)return true;
  const turns=journalTurns(s,t);
  const views:ReturnType<typeof rulesView>[]=[];
  let previous=s.turn;
  for(const obs of t.journal){
    if(obs==="finish"||"step" in obs)continue;
    const v="begin" in obs?obs.begin.initial:"query" in obs?obs.query.view:obs.output.view;
    const entry=turns[v.turn-s.turn];
    if(!natural(v.turn)||!entry||v.turn<previous||v.turn>t.turn||v.anchor!==entry.owner||
        v.extra!==entry.extra||v.people.length!==t.people.length)return false;
    // A phase event cannot move to a different owner's turn, or past
    // the final phase reached by this submission, to borrow its grants.
    const event="begin" in obs?obs.begin.event:"query" in obs?obs.query.event:null;
    if(event){
      const point=event.point==="@drawCount"?"draw":event.point;
      const phase=phases.findIndex(name=>name===point);
      if(phase>=0&&(event.actor!==v.anchor||v.turn===s.turn&&phase<s.phase||
          v.turn===t.turn&&phase>t.phase))return false;
    }
    previous=v.turn;
    views.push(v);
  }
  return t.people.every((q,i)=>{
    const p=s.people[i];
    if(!p)return false;
    const growth=!p.returned&&q.returned;
    const matches=(since:number)=>views.every(v=>{
      const seat=v.people[i],active=v.turn>=since;
      const phase=v.turn===s.turn&&s.turn!==t.turn?s:t;
      const receipts={awakened:q.awakened,returned:q.returned&&active};
      return !seat.silenced&&!seat.partner&&seat.general===q.general&&
        (!growth||seat.cap===(active?q.cap:p.cap))&&
        sameData(seat.skills??[],loadout(q.general,receipts,!!phase.pilot.silenced?.includes(i)));
    });
    if(!growth)return matches(s.turn);
    const visits=turns.flatMap(({owner},j)=>j>0&&owner===i?[s.turn+j]:[]);
    // An injured beneficiary with no intervening health changes was
    // already eligible at the very first preparation.
    return visits.some((turn,j)=>(j===0||!!t.pilot.awakeningProof?.prefix)&&matches(turn));
  });
}
// A single response can run several turns. The closing reward is a
// prefix, before any other seat acts. Only a later draw phase of this
// same owner can explain a second batch at the end of the ledger.
function closingDraws(s:Frame,t:Frame,due:number){
  const moves=t.transfers.filter(m=>m.src!==trash||m.dst!==deck);
  const paid=(m:Frame["transfers"][number])=>m.src===deck&&m.dst===hand(s.owner)&&!m.bottom;
  const count=moves.filter(m=>m.src===deck&&m.dst===hand(s.owner)).length;
  if(count<due||!moves.slice(0,due).every(paid))return false;
  if(count===due)return true;
  const extra=count-due,stock=t.draw.length+t.discard.length+extra;
  if(t.turn<=s.turn||t.owner!==s.owner||t.phase<3||
     !t.ticks.some(e=>e.kind===2&&e.value===2)||!moves.slice(-extra).every(paid))return false;
  const expected=(n:number)=>extra===Math.min(n,stock);
  if(!s.book.some(r=>r.point==="@drawCount"))return expected(2);
  return t.journal.some(obs=>{
    if(obs==="finish"||!("query" in obs))return false;
    const {event,view,lo,hi,result}=obs.query;
    return event.point==="@drawCount"&&event.actor===s.owner&&event.amount===2&&event.target===null&&
      view.anchor===s.owner&&view.turn===t.turn&&view.stock===stock&&
      view.people[s.owner]?.hand+extra===t.people[s.owner].hand.length&&lo===0&&hi===catalog.length&&expected(result);
  });
}

export function certify(before: Frame, next: Frame, c: Command) {
  requireRule(completeEvidence(before),"missing or unsupported replay evidence");
  requireRule(answerMatches(before,next,c),"rule answer");
  requireRule(before.ruleEdition===next.ruleEdition,"rule edition");
  requireRule(before.reviewed===next.reviewed,"deck profile");
  requireRule(pointStep(before,next,c),"per-point continuation");
  const tag=before.pilot.tag,target=before.pilot.silenceTarget;
  requireRule(installMatches(before,next,c),"equipment grant lifetime");
  requireRule(restrictionMatches(before,next,c),"deferred comparison and turn restriction");
  requireRule(expansionMatches(before,next,c),"paid distance, target and damage reward");
  const applying=tag==="planOffer" && c.kind===0 && c.choice===0;
  const expected=before.turn!==next.turn?[]:before.people.flatMap((_,i)=>
    before.pilot.silenced?.includes(i) || applying && target===i?[i]:[]);
  requireRule((tag==="planOffer" || tag==="sealPlan"?
    target!=null && target!==before.actor && before.people[target]?.life===0:target==null) &&
    (!applying || next.pilot.silenceTarget===target && next.turn===before.turn) &&
    (tag!=="sealPlan" || target===next.actor && next.turn===before.turn) &&
    sameData(next.pilot.silenced??[],expected),"suppression lifetime");
  requireRule(sequenceMatches(before,next,c),"sequence history or private declaration");
  requireRule(decisionMatches(before,next,c),"sealed decision or physical payment");
  requireRule(strikeMatches(before,next,c),"targeted strike receipt");
  requireRule(useLedger(before,next,c),"turn use ledger");
  requireRule(storageLedger(before,next),"treasure use ledger");
  requireRule(sameData(before.book,next.book),"changed rule pack");
  requireRule(matchMarkTrace(before.book,before.people.length,before.ruleMarks,next.journal,next.ruleMarks),"match mark trace");
  requireRule(journalLoadouts(before,next),"public skill journal loadout");
  requireRule(paymentMatches(before,next,c),"Tagged payment progression");
  if (c.kind === 1 && c.name.startsWith("rule#")) {
    const v = rulesView(before);
    const r = before.book.find(r=>activeName(r.id) === c.name && canInvoke(r,before.actor,v,before.flags));
    const record = next.journal[0];
    requireRule(r && record && typeof record === "object" && "begin" in record &&
      sameData(record.begin.initial,v) &&
      sameData(record.begin.event,activeEvent(before.actor,r.id)),"missing rule invocation");
  }
  if (before.turn === next.turn) {
    requireRule(before.ruleMarks.every(m=>next.ruleMarks.some(n=>m.id===n.id && m.owner===n.owner)) &&
      before.flags.every(f=>!f.startsWith("rule#") || next.flags.includes(f)) &&
      (c.kind !== 1 || !c.name.startsWith("rule#") || next.flags.includes(c.name)),"forgotten rule use");
  }
  closePhase(before,next,c);
  const k = cardTag(c);
  const returned=physicalChoice(before,c);
  if(returned!==undefined)requireRule(before.phase===5 && before.owner===before.actor &&
    next.transfers.some(m=>m.id===returned && m.src===hand(before.owner) && m.dst===2),"return payment");
  let debits:number[] = [];
  if(returned!==undefined && catalog[returned][6]===3)debits=[0];
  else if (c.kind === 2 && k === 3 && !(before.usage.drank && rankMultiple(before,before.people[c.actor],c.costs))) debits = [0];
  else if (c.kind === 2 && k === 1 || c.kind === 6 && before.slashReply === 1)
    debits = [extended(before,c) ? 2 : 1];
  else if (c.kind === 0 && before.followUps.includes(c.choice) || c.kind === 6 && before.slashReply === 2)
    debits = [3];
  requireRule(sameList(next.modes,debits) ||
    debits[0] === 0 && (sameList(next.modes,[0,5]) || sameList(next.modes,[0,6])) ||
    !debits.length && before.usage.pending && (sameList(next.modes,[5]) || sameList(next.modes,[6])) ||
    !debits.length && before.usage.wine && (next.turn !== before.turn || next.phase === 5) &&
      sameList(next.modes,[4]),"card use charge");
  const names = before.people.map(p=>p.general);
  if (before.prompt === 1) {
    const chosen = before.pool[before.actor]?.[c.choice];
    requireRule(chosen && c.choice < before.count,"draft choice");
    names[before.actor] = chosen;
    if (before.revision + 1 < before.people.length) {
      requireRule(next.prompt === 1 && sameList(before.draw,next.draw) &&
        next.pool.length === before.pool.length && next.pool.every((row,i)=>
          sameList(row,before.reviewed ? before.pool[i].filter(k=>k!==chosen) : before.pool[i])),"draft order");
    } else {
      requireRule(next.prompt !== 1 && next.owner === before.first && next.turn === 1 &&
        !names.includes("") && unique(names),"first turn");
    }
  } else requireRule(next.prompt !== 1,"draft reopened");
  requireRule(sameList(names,next.people.map(p=>p.general)),"general change");
  requireRule(rule("advance",before.revision,next.revision,before.turn,next.turn,before.phase,next.phase,
    before.owner,next.owner),"turn sequence");
  requireRule(before.first === next.first && before.people.length === next.people.length &&
    before.people.every((p,i)=>p.role === next.people[i].role),"identity change");
  let budget = before.usage, bonuses = 0;
  for (const mode of next.modes) {
    const step = nextUsage(budget,mode);
    budget = step.budget;
    bonuses += step.bonus;
  }
  if (before.turn !== next.turn) budget = {attacks:0,drank:false,wine:false,pending:false};
  requireRule(bonuses === next.bonuses && budget.attacks === next.usage.attacks &&
    budget.drank === next.usage.drank && budget.wine === next.usage.wine && budget.pending === next.usage.pending,"attack or wine ledger");
  const dealing = before.prompt === 1 && next.prompt !== 1;
  for (let i=0;i<before.people.length;i++) {
    const p = before.people[i], q = next.people[i];
    requireRule(attachedGate(before,next,i),"honor routes");
    const released=(p.escrow??[]).filter(id=>!q.escrow?.includes(id));
    const posted=(q.escrow??[]).filter(id=>!p.escrow?.includes(id));
    const moved=(id:number,src:number,dst:number)=>next.transfers.some(m=>m.id===id&&m.src===src&&m.dst===dst&&!m.bottom);
    if(posted.length){
      const sender=before.people[before.actor];
      requireRule(before.prompt===2 && before.phase===3 && before.actor===before.owner &&
        !!reserveFor("playStart",sender.general) && before.actor!==i && p.life===0 &&
        sameList(posted,[...sender.hand,...sender.equipment].filter(id=>postSuit(sender.general,catalog[id][2]))) &&
        posted.every(id=>moved(id,table,attached(i)) &&
          (moved(id,hand(before.actor),table)||moved(id,gear(before.actor),table))),"escrow deposit");
    }
    requireRule(released.every(id=>q.life===2&&moved(id,attached(i),trash) ||
        moved(id,attached(i),table)&&next.people.some((_,j)=>moved(id,table,hand(j)))),"escrow settlement");
    const threshold=thresholdFor(q.general);
    requireRule(p.awakened ? q.awakened && p.general===q.general && !!threshold :
      !q.awakened || (!!threshold && p.general===q.general && p.fields.length>=threshold.require[1] &&
        q.changes.some(d=>d.kind===3 && d.amount===threshold.cost[1])),"awakening");
    let current: Vitals = p;
    if (dealing) {
      requireRule(p.life === 0 && (q.base === 3 || q.base === 4),"draft health");
      const cap = q.base + rule("lordBonus",q.role,before.people.length);
      current = {cap,hp:cap,life:0};
    }
    const add=p.aiding && c.kind===0 && c.choice===0 && !p.patients.includes(before.owner) &&
      next.transfers.some(m=>m.src===deck && m.dst===hand(before.owner));
    requireRule(sameList(q.patients,add?[...p.patients,before.owner]:p.patients) &&
      [p,q].every(r=>!!recoveryFor(r.general) || (!r.returned && !r.aiding && !r.patients.length)) &&
      (!p.returned || q.returned),"Recovery beneficiaries");
    if(q.aiding)requireRule(!q.returned && next.prompt===2 && next.actor===i && next.phase===3 &&
      next.people[next.owner].changes.some(d=>d.kind===2),"Recovery trigger");
    let grant=!p.returned && q.returned;
    if(grant)requireRule(p.general===q.general && p.life===0 && prepared(before,next,i) &&
      q.changes.some((d,j)=>d.kind===2 && d.amount===1 && q.changes[j-1]?.kind===5) &&
      patientAtGrowth(before,next,p.patients),"Recovery progression");
    for (const d of q.changes){current=trialVitals(current,d,grant);if(d.kind===5)grant=false;}
    requireRule(!grant,"missing growth");
    requireRule(current.hp === q.hp && current.cap === q.cap && current.life === q.life,"health ledger");
  }
  checkFrame(next);
  requireRule(delayMatches(before,next,c),"delayed payment, target or virtual attack ledger");
  requireRule(offerMatches(before,next,c),"Paid selection, response and settlement authority");
  requireRule(rewardMatches(before,next,c),"Recovery and equipment rewards");
  requireRule(reserveMatches(before,next,c),"Reserve choice or history");
  requireRule(reactionMatches(before,next,c),"Reaction choice or history");
  requireRule(requestMatches(before,next,c),"Gift request or exact payment");
  requireRule(giftActionMatches(before,next,c),"Gift action, price, recipient or refill");
  requireRule(returnMatches(before,next,c),"discard return, physical use or target");
  requireRule(giftMatches(before,next,c),"Gift history or draw recipient");
  requireRule(fieldMatches(before,next,c),"Attached card choice and settlement authority");
  requireRule(setMatches(before,next,c),"Ordered selection, price or equal return");
  requireRule(rankMatches(before,next,c),"Single-use rank history");
  requireRule(transferMatches(before,next,c),"Physical response allocation, charged gift and follow-up");
  requireRule(gateMatches(before,next,c),"Phase draw, physical payment, post-payment distance and colour restriction");
  requireRule(suitMatches(before,next,c),"printed suit payment, lock or reward");
  requireRule(judgmentMatches(before,next,c),"paid judgment, retrial, result, orientation and reward ledger");
  requireRule(comparisonMatches(before,next,c),"sealed cards, ranks, declared comparison effects and source windows");
  requireRule(recordMatches(before,next,c),"recorded choices, physical receipts and scheduled orders");
  requireRule(declarationOK(before,c,next),"menu declaration material");
  const inUse=frameUse(before,c);
  if(inUse.length || next.receipts.length || reuseUse(before,c,next.transfers))requireRule(sameData(receiptsAfter(before,c,next.transfers),next.receipts),"conversion receipt");
  requireRule(statusMatches(before,next,inUse,c),"status ledger");
  const receipt=closingReceipt(before.pilot.tag);
  if(receipt){
    const [count,flip]=closingSettlement(receipt.tag,c.choice===0,before.draw.length+before.discard.length);
    requireRule(closingWindow(before)===receipt&&c.kind===0&&
      closingDraws(before,next,count)&&
      next.people[before.owner].edits.filter(d=>d.kind===4).length===Number(flip)&&
      (next.turn>before.turn||next.result!==0||next.phase===5&&next.owner===before.owner&&
        next.prompt===2&&next.pilot.tag!==receipt.tag),"end-phase draw or close");
  }
  if(closingReceipt(next.pilot.tag))requireRule(!!closingWindow(next),"end-phase offer");
  requireRule(appliedMatches(before,next),"actual damage ledger");
  requireRule(claimMatches(before,next,c),"damage claims, suit comparison or redirect");
  requireRule(collectionMatches(before,next,c),"ordered collection or discount ledger");
  requireRule(phaseMatches(before,next,c),"phase costs and damage settlement");
  requireRule(counterMatches(before,next,c),"damage response, guarded follow-up or payment");
  requireRule(stockMatches(before,next,c),"pile search payment, order, random selection and reuse");
  requireRule(scheduled(before,next),"phase or turn ledger");
  checkTransfers(before,next,c);
}
