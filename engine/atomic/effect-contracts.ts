import type {Action,Attack,DamageEffect,Effect,Game,Judge,Request,Response,Use} from "../model.ts";
import type {Contest,ContestEffect} from "../contest/types.ts";
import type {EventContext,EventCursor} from "./events.ts";
import type {Capability} from "./registry.ts";
import type {atom,AtomicName,AtomicStep} from "./commands.ts";
import {atomicContract,registeredContract} from "./commands.ts";
import {eventAt} from "../skill-dsl/event-book.ts";
import * as book from "../skill-dsl/installed.ts";
import {decodeCard} from "../skill-dsl/counters.ts";

type Kind=Effect["kind"];
type Operation=Capability["operation"];
type Family="turn"|"card"|"judgment"|"response"|"damage"|"health"|"movement"|"status"|
  "choice"|"event"|"program"|"record"|"mode";
type Authority="command"|"scheduler"|"host"|"installed"|"contest"|"training";
type Scope="any"|"identity"|"training"|"contest";
type Entry=Readonly<{
  family:Family;
  authority:Authority;
  scope:Scope;
  obligation:string;
  operations:readonly Operation[];
  command?:AtomicName;
  modes?:readonly Contest[];
  programIds?:readonly number[];
}>;
export type EffectContract=Entry&Readonly<{kind:Kind}>;

// Link each command to its real factory and contract. A host continuation
// may depend on the same operations, but cannot be issued by that factory.
type CommandFor<K extends Kind>={
  [N in AtomicName]:ReturnType<typeof atom[N]> extends {kind:K}?N:never
}[AtomicName];
type Table={
  [K in Kind]:K extends AtomicStep["kind"] ? Entry&{command:CommandFor<K>} :
    K extends ContestEffect["kind"] ? Entry&{authority:"contest"} : Entry;
};
type Programs=readonly {readonly id:number}[];
function command<N extends AtomicName>(name:N,family:Family,programs?:Programs){
  const c=atomicContract(name);
  return {family,authority:"command",scope:programs?"identity":"any",command:name,
    obligation:c.boundary,operations:[c.operation],programIds:programs?.map(p=>p.id)} as const;
}
function scheduler(obligation:string,...operations:Operation[]):Entry{
  return {family:"turn",authority:"scheduler",scope:"any",obligation,operations};
}
function host(family:Family,obligation:string,...operations:Operation[]):Entry{
  return {family,authority:"host",scope:"any",obligation,operations};
}
function installed(programs:Programs,family:Family,obligation:string,...operations:Operation[]):Entry{
  return {family,authority:"installed",scope:"identity",obligation,operations,programIds:programs.map(p=>p.id)};
}
function training(obligation:string,...operations:Operation[]):Entry{
  return {family:"program",authority:"training",scope:"training",obligation,operations};
}
function contest(obligation:string,...modes:Contest[]){
  return {family:"mode",authority:"contest",scope:"contest",obligation,operations:[],modes} as const;
}
const actions=book.actionPrograms.filter(a=>a.body.some(op=>op[0]==="chooseSuit"||op[0]==="sampleHand"));
const regularEvents=book.eventPrograms.filter(a=>!a.record);
const otherPlay=book.fieldPrograms.filter(a=>"release" in a&&a.release?.[0]==="otherPlay");
const exchanges=book.setPrograms.filter(a=>a.form==="close");
const matrices=book.decisionPrograms.filter(a=>a.decision==="matrix");
const records=book.eventPrograms.filter(a=>a.record);
const gifts=book.transferPrograms.filter(a=>a.trigger==="targeted");
const lastReply=book.transferPrograms.filter(a=>a.trigger==="lastReply");
const captures=book.transferPrograms.filter(a=>a.trigger==="useEnd");

// Operations are links to contracts used by the handler, not an exhaustive
// transitive write set or an additional grant of those operations. The live
// handler must recheck the stated obligation after earlier windows resolve.
const table:Table={
  draw:command("draw","movement"),
  heal:command("heal","health"),
  damage:command("damage","damage"),
  loseHp:command("loseHp","health"),
  loseMaxHp:command("loseMaxHp","health"),
  extraTurn:command("extraTurn","turn"),
  discard:command("discard","movement"),
  gain:command("claim","movement"),
  gift:command("gift","movement"),
  store:command("store","movement"),
  take:command("take","movement"),
  flag:command("flag","status"),
  logSkill:command("announce","event"),
  duel:command("duel","response"),
  eventTurnOver:command("turnOver","status",regularEvents.filter(a=>a.closing?.flip)),

  start:scheduler("Start an ordinary or queued extra turn for the bound seat and retain only match-scoped rule marks.","retainMark"),
  next:scheduler("Drain extra turns before advancing the normal anchor."),
  phase:scheduler("Consume one phase tick even for a dead or skipped actor.","skipPhase"),
  skip:scheduler("Record a pending phase skip before resuming the phase clock.","skipPhase"),
  phaseBody:scheduler("Resolve the current phase only after phase listeners."),
  phaseHooks:scheduler("Resume the next subscription at the original turn, phase and actor."),
  resume:scheduler("Recompute the live play prompt or outstanding discard obligation."),

  bus:host("event","Use a registered key and preserve event, nested returns and exactly one output.","ask","signal","mark","retainMark"),
  time:host("event","Publish the bound use timing, preserving target identity and subscriptions."),
  closeDrink:host("status","Fizzle only a still pending drink."),
  targetCheck:host("card","A failed target query cancels only the matching use."),
  target:host("card","Open a target window without paying for the card a second time."),
  validate:host("card","Recheck immunity, target and cancellation before resolution."),
  launch:host("card","Commit the bound non-active use under its original authority."),
  commitPlay:host("card","Resume payment for the pending active use exactly once."),
  perform:host("card","Schedule the live card and its ordered target effects."),
  apply:host("card","Apply the supplied card definition and any approved conversion."),
  cancel:host("card","Publish cancellation and pass on a transferable delayed card."),
  judge:host("judgment","Open the delayed card from its actual judgment area.","judge"),
  judgeStart:host("judgment","Bind a judgment reason and reveal from the live deck.","judge"),
  replaceJudge:host("judgment","Walk remaining retrial seats in order.","retrial"),
  swapJudge:host("judgment","Pay the replacement and move the prior revealed card once.","retrial"),
  judgeResult:host("judgment","Resolve the final revealed face after substitutions.","judge","finalColor"),
  judgeReward:host("judgment","Only an available revealed card can be claimed.","claim"),
  transfer:host("judgment","Find a valid recipient for the pending delayed card."),
  settle:host("movement","Finish only a remaining processing card, allowing an earlier claim."),
  market:host("movement","Consume a corresponding market entry and processing card together.","claim"),
  show:host("choice","Require a still held card before revealing it and offering a matching discard.","revealCard"),
  payment:host("choice","Check the whole price before paying, then resume the bound suffix.","payCards","giftCards"),
  resolveReply:host("response","Use the committed reply with its original request and material.","replyAttack"),
  request:host("response","Offer only remaining ordered helpers for this request.","recruit"),
  assist:host("response","Keep the helper distinct from the beneficiary.","recruit"),
  helped:host("response","Discharge one outstanding response for the beneficiary.","recruit"),
  counter:host("response","Preserve cancellation parity and the remaining response order."),
  borrow:host("response","Require living participants and a target in weapon range."),
  attack:host("response","Enter the initial defense and weapon window.","resolveStrike"),
  evade:host("response","Resume the original attack after the first defense window.","resolveStrike"),
  hit:host("damage","Recheck attack and equipment before issuing damage.","damage"),
  miss:host("response","Resolve a missed attack with its original source and materials."),
  ice:host("response","Offer only a remaining weapon discard against the bound target."),
  twin:host("response","Resolve the target weapon choice before the following attack."),
  silver:host("health","Resolve the armor loss recovery against the current life state.","heal"),
  applyDamage:host("damage","Resume after the exact interception checkpoint without reopening earlier gates.","adjustHit","hitGuard"),
  afterDamage:host("damage","Retain the actual debit, source and material evidence through rescue.","bindDamage","issueTicket"),
  distress:host("health","Check the target before entering dying and rescue."),
  rescue:host("health","Ask the next listed seat only while dying, or fall after exhaustion."),
  skill:host("event","Resolve a skill name through the installed event entry points."),
  selectSkill:host("choice","Rebuild the ordered card and target prefixes before confirmation.","selectCards","selectTargets"),
  stars:host("choice","Keep top, bottom and remaining processing cards separate.","arrangeTop"),
  distribute:host("choice","Allocate a reserved card once before the next distribution step.","distribute"),

  // Equipment, base events and borrowed skills are also legal on trial tables.
  programStep:{...installed(actions,"program","Resume only a legal action offset and its bound participants.",
    "chooseSuit","sampleHand","moveCard","revealCard","differentSuit"),scope:"any"},
  eventStart:{...installed(regularEvents,"event","Bind an owned event, rechecking any printed edition and timing.",
    "nextPoint","again"),scope:"any"},
  eventChoice:{...installed(regularEvents,"choice","Resolve a choice at the installed block and offset.","choose"),scope:"any"},
  eventCondition:{...installed(regularEvents,"event","Evaluate the condition against the live recipient hand.",
    "ifHandBelow","drawTo"),scope:"any"},
  eventGifts:installed(regularEvents,"choice","Recheck the remaining cap and current hand for each pair.","giveUpTo"),
  recordReply:installed(records,"record","Require a recorded event and an eligible recipient.","recordChoice","sampleOwned","shield"),
  handOrder:installed(records.filter(a=>a.record?.[1]==="closing"),"record","Honor the original order at the two closing boundaries.","schedule","matchHand"),
  challenge:installed(book.challengePrograms,"choice","Check the price, then bind both sealed cards and comparison result.","afterCostRange","compareRanks"),
  hitReply:installed(book.interceptPrograms.filter(a=>a.timing==="enhance"||a.timing==="replace"),"damage",
    "Bind the uncommitted hit and complete any bill before resumption.","adjustHit","hitGuard"),
  gateReply:installed(book.interceptPrograms.filter(a=>a.timing==="prepare"),"choice","Require the current phase ticket and paid material.","banMaterials"),
  giftOffer:installed(gifts,"choice","Check range and a legal gift for the targeted use.","targetRadius","giveOther"),
  replyAllocation:installed(lastReply,"response","Reserve the final responder's actual materials for a recipient.","moveSet"),
  finishCapture:installed(captures,"record","Close the corresponding captured use, including cancelled targets.","captureUse"),
  chooseAllocation:installed(captures,"choice","Distribute only a still unallocated set of captured cards.","moveSet"),
  setStep:installed(book.setPrograms.filter(a=>a.form==="activate"),"choice","Recheck selections, ordering and payment at the current sequence.","seatOrder","selectCards"),
  drawExchange:installed(exchanges,"movement","Return as many cards as were actually supplied.","returnEqual"),
  offer:installed(book.offerPrograms,"choice","Rebind requester, payer and target for this offer stage.","forceOwned","otherFamily","inspectHand"),
  field:installed(book.fieldPrograms,"movement","Account for deposits, releases and the awakening threshold.","deposit","releaseField","fieldThreshold"),
  donate:installed(book.giftPrograms,"movement","Recheck the ordered gift and any return obligation.","giveExact","returnDiscard"),
  reaction:installed(book.reactionPrograms,"event","Match the original published event, session or target.","mirrorActual","originalTargets"),
  reserve:installed(book.reservePrograms,"movement","Check possession and the status of the reservation before a release.","watchPossession","claimOne"),
  progress:installed(book.progressPrograms.filter(a=>a.watch==="healed"||"grant" in a),"record","Check the underlying recovery or equipment loss before rewarding.","actualRecovery","eachGearExit"),
  staged:{...installed(book.stagedPrograms,"program","Respect the saved phase, aim and payment across suspension.","carryToPlay","spendAim"),scope:"any"},
  strikeChoice:installed(book.strikePrograms,"response","Retain attack identity through the target and private plan.","bindTarget","sealPlan"),
  decisionChoice:installed(matrices,"choice","Bind both choices and any visible or blind source.","sealedMatrix","blindSource"),
  sequence:installed(book.sequencePrograms,"response","Respect the rescue or declaration cursor and resume stack depth.","rescueUse","restoreDepth"),
  collection:installed(book.collectionPrograms,"choice","Visit eligible seats in order and recompute discounted payment.","visitSeats","discountPrice"),
  phaseCost:installed(book.phasePrograms,"turn","Pay the selected phase set before sequential attacks.","phaseSubset","orderedAttack"),
  claim:installed(book.claimPrograms,"record","Match the installed meter, damage ticket or redirect.","consumeTicket","priceSuits","redirectHit"),
  suit:installed(book.suitPrograms,"status","Bind the phase discard record or target payment and resulting suit ban.","distinctSuits","blockSuit"),
  judgment:installed(book.judgmentPrograms,"judgment","Check the paid trial or the actual orientation change.","openJudgment","consumeStatus"),
  delayAction:installed(book.delayPrograms,"judgment","Use only a current discard reservation or an eligible judgment-area payment.","reserveDiscard","clearDelay"),
  stockSearch:installed(book.stockPrograms.filter(a=>a.stockRule==="gather"),"movement",
    "Check the payment before searching for the other families.","otherGroups","trackMaterials"),
  damageResponse:{...host("damage","Resume only the top damage ticket and its bound stage.","resumeReaction","followOnce"),scope:"identity"},
  refund:installed(book.refundPrograms,"movement","Check the complete discard obligation and remaining recipient credit.","oneDiscard","recipientCredit","discardRefund"),

  redraw:contest("Check opening redraw eligibility before replacing the full hand."),
  support:contest("Offer support to the surviving partner.","pairs","landlord","allies","auction","siege"),
  clearDelay:contest("Pay two distinct hand cards before discarding a delay.","landlord","allies","auction"),
  mission:contest("Offer a fresh bounded talent selection at the damage threshold.","surge"),
  talent:contest("Grant an eligible talent once before drawing.","surge"),
  recon:contest("Consume charge before privately reporting hidden information.","stratagem"),
  unveil:contest("Reveal a still concealed leader once.","stratagem"),
  charge:contest("Spend charge for the current action allowance.","stratagem"),
  march:contest("Resolve the seat's grid destination.","chess","chessLeader","chessWing"),
  supply:contest("Choose an eligible hand card for a teammate.","allies"),
  trade:contest("Preserve the count taken and ordered return obligation.","allies"),
  ward:contest("Consume one remaining protection charge.","pact"),

  ability:training("Resolve a bound trial action, target, payment or comparison."),
  economy:training("Recheck trial draw replacement, recovery or ordered hand exchange."),
  trait:training("Retain the trial trigger, owner and remaining count."),
  seizure:training("Bind the loan to an eligible window and its paid equipment slot."),
  endurance:training("Check the trial resource and exact enabled decision."),
  chain:training("Apply the selected link or conversion to the eligible trial seats."),
  rage:training("Bind the trial resource bill to its card or target."),
  camp:training("Follow the current holder and settle the collection before moving the camp."),
  tribute:training("Preserve the per-point visit order and eligible zones."),
  strategy:training("Retain the paid amount and ordered targets across the fire sequence."),
  four:training("Collect the complete suit price before allocating the damage."),
  forecast:training("Pair the selected deposits and targets under the current weather."),
  matching:training("Require equal, disjoint hand and attached-card sets."),
  sentence:training("Bind a death target before the delayed trial judgment."),
  execution:training("Require the doomed target of the pending judgment."),
  blackPair:training("Resolve the two-material trial conversion after payment."),
  inspection:training("Reveal or privately inspect only eligible cards."),
  mask:training("Choose only an available ability from the trial mask book."),
  bluff:training("Preserve origin, hidden commitment and challenge order."),
  defiance:training("Match attached cards and the pending dying window."),
  strings:training("Track deposits and the eligible receiver through equipment use."),
  slots:training("Resolve the chosen equipment slot and dependent reactions."),
  insight:training("Only the newly drawn basic card may be discarded for a hand limit increase."),
  counsel:training("Retain the observed target and current gift or reward window."),
  writ:training("Match the attached card and current conversion direction."),
  honor:training("Check the exposed field before a collection or release."),
  study:training("Preserve the first-use materials and declared deck order."),
  authority:training("Keep the seat subset and remaining payment budget."),
  stance:training("Bind the attack and its follow-up target restriction."),
  insist:training("Preserve the original payer and attack counter on resumption."),
  inquiry:training("Keep the viewed cards private through the selection and return."),
  provision:training("Use the current mark, recipient and grant conditions."),
  closeOrders:training("Close outstanding orders for the finishing seat."),
  maneuver:training("Move an eligible board card or continue the phase replacement."),
  legacy:training("Recheck the trial awakening, obtained skill or deferred turn."),
  control:training("Respect the visibility of a chosen zone before sampling."),
  invasionEnd:training("Use the in-flight damage tally and remaining processing materials."),
};

const byKind=new Map<Kind,EffectContract>();
for(const kind of Object.keys(table) as Kind[]){
  const entry=table[kind];
  for(const op of entry.operations)registeredContract(op);
  Object.freeze(entry.operations);
  if(entry.programIds)Object.freeze(entry.programIds);
  if(entry.modes)Object.freeze(entry.modes);
  byKind.set(kind,Object.freeze({kind,...entry}));
}
export const effectContracts:readonly EffectContract[]=Object.freeze([...byKind.values()]);
export function effectContract(kind:Kind):EffectContract{
  const c=byKind.get(kind);
  if(!c)throw Error("Unknown effect contract");
  return c;
}

function seat(g:Game,i:number){
  if(!Number.isSafeInteger(i)||i<0||g.players[i]?.seat!==i)throw Error("Invalid effect seat authority");
}
function card(g:Game,id:number){
  if(!Number.isSafeInteger(id)||id<0||id>=g.scenario.cards.length)throw Error("Invalid effect card authority");
}
function seats(g:Game,ids:readonly number[]){
  for(const i of ids)seat(g,i);
}
function cards(g:Game,ids:readonly number[]){
  for(const id of ids)card(g,id);
}
function natural(value:number){
  if(!Number.isSafeInteger(value)||value<0)throw Error("Invalid effect quantity");
}
function distinct(ids:readonly number[]){
  if(ids.length>1&&new Set(ids).size!==ids.length)throw Error("Repeated effect list entry violates authority");
}

function use(g:Game,u:Use){
  seat(g,u.actor);
  card(g,u.card);
  if(u.target!==null)seat(g,u.target);
  if(u.extra)seats(g,u.extra);
  if(u.chosen)seats(g,u.chosen);
  if(u.materials){cards(g,u.materials);distinct(u.materials);}
  if(u.afterUse)authorizeEffect(g,u.afterUse);
}
function hit(g:Game,h:Attack|DamageEffect){
  if(h.source!==null)seat(g,h.source);
  seat(g,h.target);
  natural(h.damage);
  if(h.kind==="damage"&&h.reserveCredit!==undefined)program(book.reservePrograms,h.reserveCredit);
  if(h.card!==undefined)card(g,h.card);
  if(h.materials){cards(g,h.materials);distinct(h.materials);}
}
function request(g:Game,q:Response|Request){
  seat(g,q.actor);
  if("target" in q)seat(g,q.target);
  if("source" in q&&q.source!==null)seat(g,q.source);
  if("card" in q&&q.card!==undefined)card(g,q.card);
  if("rest" in q)seats(g,q.rest);
  if(q.kind==="assist")request(g,q.request);
  if(q.kind==="evade")hit(g,q.attack);
  if(q.kind==="counter"){
    use(g,q.use);
    for(const u of q.chain??[])use(g,u);
  }
}
function action(g:Game,a:Action){
  seat(g,a.actor);
  if("card" in a)card(g,a.card);
  if("materials" in a&&a.materials)cards(g,a.materials);
  if(a.type==="play"){
    if(a.target!==null)seat(g,a.target);
    if(a.extra)seats(g,a.extra);
  }
}
function program(rows:Programs,id:number|undefined){
  if(!rows.some(p=>p.id===id))throw Error("Invalid effect program authority");
}
// Only these instructions emit ordered draw visits. Other instructions in
// the same books can also draw, but cannot issue a distribution receipt.
export function distributionCredit(id:number,count:number){
  return book.setPrograms.some(a=>a.id===id&&(
    a.form==="activate"&&a.body.some(op=>op[0]==="each"&&op[1]==="draw"&&op[2]===count)||
    a.form==="rankUse"&&a.body.some(op=>op[0]==="divisor"&&op[2]===count)))||
    book.offerPrograms.some(a=>a.id===id&&a.when==="ownerEnd"&&a.cases.some(row=>
      row.some(op=>typeof op!=="string"&&op[0]==="draw"&&op[1]==="each"&&op[2]===count)));
}
function eventOp(e:EventCursor,...allowed:string[]){
  const op=eventAt(e.id)?.blocks[e.block]?.[e.index];
  if(!op||!allowed.includes(op[0]))throw Error("Invalid effect program offset");
}
function context(g:Game,e:EventContext){
  seat(g,e.actor);
  if(e.source!==undefined)seat(g,e.source);
  if(e.revealed!==undefined)card(g,e.revealed);
  if(e.costs)cards(g,e.costs);
  if(e.strike)hit(g,e.strike);
  if(e.use)use(g,e.use);
}
function judgment(g:Game,j:Judge){
  seat(g,j.actor);
  if(j.source!==undefined)seat(g,j.source);
  if(j.attack)hit(g,j.attack);
  if(j.use)use(g,j.use);
  if(j.assist)request(g,j.assist);
  if(j.intercept){program(book.interceptPrograms,j.intercept.id);hit(g,j.intercept.hit);}
  if(j.cursor){context(g,j.cursor);eventOp(j.cursor,"judge");}
  if(j.reason==="reaction")program(book.reactionPrograms,j.reaction);
  if(j.reason==="paidJudgment")program(book.judgmentPrograms,j.program);
  if(j.reason==="event"&&!j.cursor||j.reason==="intercept"&&!j.intercept)
    throw Error("Missing judgment authority");
}

// Called after structural decoding, both at publication and before dispatch.
// These facts are stable during suspension. Ownership, life and expiry must
// instead be checked by the live handler (a spent claim can be a valid no-op).
export function authorizeEffect(g:Game,e:Effect):void{
  const c=effectContract(e.kind);
  if(c.scope==="contest"&&(!g.contest||!g.scenario.contest||c.modes?.length&&!c.modes.includes(g.scenario.contest))||
     c.scope==="training"&&!g.scenario.training||c.scope==="identity"&&!g.scenario.identity)
    throw Error("Invalid effect scope: "+e.kind);
  if(c.programIds){
    const id="id" in e?e.id:"program" in e?e.program:undefined;
    if(id===undefined||!c.programIds.includes(id))throw Error("Foreign effect program: "+e.kind);
  }
  if("actor" in e)seat(g,e.actor);
  if("owner" in e)seat(g,e.owner);
  if("source" in e&&e.source!=null)seat(g,e.source);
  if("target" in e&&e.target!=null){
    const unbound=e.kind==="offer"&&(e.stage==="choose"||e.stage==="select"||e.stage==="confirm");
    if(!unbound)seat(g,e.target);
    else if(e.target!==-1)throw Error("Premature offer target");
  }
  if("recipient" in e&&e.recipient!==undefined)seat(g,e.recipient);
  if("targets" in e)seats(g,e.targets);
  if("seats" in e)seats(g,e.seats);
  if("card" in e&&e.card!=null)card(g,e.card);
  if("cards" in e&&e.cards){
    if(e.kind==="offer"&&(e.stage==="select"||e.stage==="confirm"))seats(g,e.cards);
    else cards(g,e.cards);
  }
  if("use" in e&&e.use)use(g,e.use);
  if("attack" in e)hit(g,e.attack);
  if("judge" in e)judgment(g,e.judge);
  if("revealed" in e&&e.revealed!==undefined)card(g,e.revealed);
  if("request" in e)request(g,e.request);
  if("hit" in e&&e.hit&&e.kind!=="recordReply")hit(g,e.hit);
  switch(e.kind){
    case "start":seat(g,e.seat);break;
    case "next":seat(g,e.after);break;
    case "phaseBody":
      if(e.fieldDone){
        distinct(e.fieldDone);
        for(const id of e.fieldDone)program(otherPlay,id);
      }
      break;
    case "phaseHooks":natural(e.turn);natural(e.index);break;
    case "attack":case "damage":hit(g,e);break;
    case "launch":if(e.transferId!==undefined)program(lastReply,e.transferId);break;
    case "bus":{
      const f=e.frame;
      if("key" in f){
        seat(g,f.key.owner);
        program(g.rules.rules,f.key.id);
      }
      if("event" in f){
        seat(g,f.event.actor);
        if(f.event.target!==null)seat(g,f.event.target);
        if(f.event.card!==null)card(g,f.event.card);
      }
      if(f.op==="output"&&f.expected){
        const v=f.expected;
        seat(g,v.anchor);seats(g,v.extras);cards(g,v.processing);
        for(const k of v.marks)seat(g,k.owner);
      }
      break;
    }
    case "afterDamage":
      natural(e.amount);
      if(e.amount===0)throw Error("Missing health debit");
      if(e.materials)cards(g,e.materials);
      if(e.reaction!==undefined&&!regularEvents.some(a=>a.id===e.reaction&&a.point==="injured"))
        throw Error("Invalid injury subscription");
      break;
    case "applyDamage":
      if(e.accepted&&e.after!==undefined)throw Error("Ambiguous damage checkpoint");
      break;
    case "draw":
      natural(e.count);
      if(e.statusDraw){seat(g,e.statusDraw.owner);natural(e.statusDraw.seq);}
      if([e.delayDraw,e.judgmentDraw,e.distribution,e.statusDraw].filter(x=>x!==undefined).length>1)
        throw Error("Ambiguous draw receipt");
      if(e.distribution!==undefined&&(!g.scenario.identity||!distributionCredit(e.distribution,e.count)))
        throw Error("Invalid distribution draw receipt");
      if(e.delayDraw!==undefined&&(!g.scenario.identity||!book.delayPrograms.some(a=>
        a.id===e.delayDraw&&a.delayRule==="clear"&&a.after[2]===e.count)))
        throw Error("Invalid delay draw receipt");
      // lostHP is fixed by the final judgment. A later change in health
      // cannot change the pending amount checked at settlement.
      if(e.judgmentDraw!==undefined&&(!g.scenario.identity||!e.count||!book.judgmentPrograms.some(a=>
        a.id===e.judgmentDraw&&a.judgmentRule==="paid"&&(a.reward[2]==="lostHP"||a.reward[2]===e.count))))
        throw Error("Invalid judgment draw receipt");
      break;
    case "heal":case "loseHp":case "loseMaxHp":case "support":natural(e.amount);break;
    case "duel":{
      const n=e.needed??1;
      if(e.source===e.target||!Number.isSafeInteger(n)||n<1||n>4||e.invasion&&n!==1)
        throw Error("Invalid duel window");
      break;
    }
    case "gift":
      if(!e.cards.length||e.actor===e.target)throw Error("Invalid gift authority");
      distinct(e.cards);break;
    case "show":card(g,e.cause);break;
    case "payment":
      natural(e.count);distinct(e.cards);
      if(e.to!==undefined)seat(g,e.to);
      if(e.to===e.actor||e.cards.length>e.count||e.returnId!==undefined&&e.decisionId!==undefined)
        throw Error("Invalid payment authority");
      if(e.returnId!==undefined)program(exchanges,e.returnId);
      if(e.decisionId!==undefined)program(matrices,e.decisionId);
      for(const step of e.after)authorizeEffect(g,step);
      break;
    case "resolveReply":request(g,e.prompt);action(g,e.reply);break;
    case "assist":seats(g,e.rest);break;
    case "counter":for(const u of e.chain??[])use(g,u);break;
    case "rescue":distinct(e.seats);break;
    case "swapJudge":card(g,e.old);break;
    case "stars":
      cards(g,e.remaining);cards(g,e.top);cards(g,e.bottom);
      distinct([...e.remaining,...e.top,...e.bottom]);break;
    case "programStep":{
      const op=actions.find(a=>a.id===e.id)?.body[e.pc];
      if(!op||op[0]!=="chooseSuit"&&op[0]!=="sampleHand")throw Error("Invalid action offset");
      break;
    }
    case "eventStart":case "eventChoice":case "eventGifts":case "eventCondition":
      context(g,e);
      if(e.kind==="eventChoice")eventOp(e,"choose");
      if(e.kind==="eventCondition")eventOp(e,"ifHandBelow","drawTo");
      if(e.kind==="eventGifts"){
        eventOp(e,"giveUpTo");
        if(e.offer){card(g,e.offer.card);seat(g,e.offer.target);}
      }
      break;
    case "distribute":{
      const plan=eventAt(e.allocation.id)?.allocation;
      if(!plan||e.count!==plan.amount||e.others!==plan.others||
          e.allocation.point<1||e.allocation.point>255)throw Error("Invalid distribution program");
      if(e.ids){
        if(!e.ids.length||e.ids.length>=e.count)throw Error("Invalid distribution remainder");
        cards(g,e.ids);
      }
      break;
    }
    case "reaction":
      if("session" in e&&"card" in e.session)card(g,e.session.card);
      if("choice" in e&&e.choice){
        seat(g,e.choice.target);if(e.choice.card!=null)card(g,e.choice.card);
      }
      if("event" in e){
        const evt=e.event;
        if("actor" in evt)seat(g,evt.actor);
        if("target" in evt&&evt.target!=null)seat(g,evt.target);
        if("source" in evt&&evt.source!=null)seat(g,evt.source);
        if("card" in evt&&evt.card!=null)card(g,evt.card);
      }
      break;
    case "offer":{
      // Only the closing group uses the card prefix for seats. A different
      // program cannot opt into that interpretation by changing its stage.
      const a=book.offerPrograms.find(p=>p.id===e.id);
      const group=e.stage==="select"||e.stage==="confirm";
      if(!a||group!==(a.when==="ownerEnd")||e.stage==="choose"&&a.when!=="action"||
        e.stage==="open"&&a.when!=="otherEnd"||e.stage==="show"&&a.when!=="afterDamage"||
        e.stage==="inspect"&&a.response!=="inspect")throw Error("Invalid offer stage");
      distinct(e.cards);
      break;
    }
    case "recordReply":
      if(e.hit){seat(g,e.hit.actor);if(e.hit.source!==null)seat(g,e.hit.source);}
      break;
    case "handOrder":if(e.stage==="pay")cards(g,e.selected);break;
    case "collection":
      if(e.stage==="start")seat(g,e.first);
      if("remaining" in e)seats(g,e.remaining);
      if("selected" in e)cards(g,e.selected);
      break;
    case "challenge":
      if("first" in e&&e.first!==undefined)card(g,e.first);
      if(e.stage==="choose"&&e.chosen!==undefined)seat(g,e.chosen);
      break;
    case "field":
      if(e.stage==="exchange"){cards(g,e.given);cards(g,e.taken);}
      if(e.stage==="store")seat(g,e.dodger);
      if(e.stage==="grant"&&e.discard!==undefined)card(g,e.discard);
      break;
    case "reserve":
      if(e.stage==="price")cards(g,e.prefix);
      if(e.stage==="fill")seat(g,e.victim);
      if(e.stage==="retain")seat(g,e.receiver);
      break;
    case "donate":
      if(e.stage==="use"&&e.action)action(g,e.action);
      if(e.stage==="exact")seat(g,e.giver);
      break;
    case "staged":
      if(e.stage==="aim"&&e.choice){
        seat(g,e.choice.seat);
        if(e.choice.victim!==undefined)seat(g,e.choice.victim);
      }
      break;
    case "claim":if("paid" in e)cards(g,e.paid);break;
    case "decisionChoice":
      if(e.code!==undefined&&e.code!==0)card(g,e.code-1);
      break;
    case "sequence":
      if(e.stage==="commit")action(g,e.action);
      if(e.stage==="choose"){
        seat(g,e.patient);if(e.helper!==null)seat(g,e.helper);
      }
      break;
    case "replyAllocation":{
      const r=e.receipt;
      seat(g,r.actor);seat(g,r.defender);card(g,r.dodge);hit(g,r.attack);
      if(r.materials)cards(g,r.materials);
      break;
    }
    case "chooseAllocation":if(e.choice)seat(g,e.choice.recipient);break;
    case "damageResponse":
      if(e.stage==="pay"||e.stage==="extra"){
        const decoded=decodeCard(e.value);
        seat(g,decoded.target);
        if(decoded.card!==null)card(g,decoded.card);
      }
      break;
    case "march":
      if(e.cell!==undefined&&(!Number.isSafeInteger(e.cell)||e.cell<0||e.cell>=25))throw Error("Invalid grid cell");
      break;
    case "trade":if(e.returns)cards(g,e.returns);break;
    case "ability":if("other" in e&&e.other!==undefined)card(g,e.other);break;
    case "authority":
      if("lord" in e)seat(g,e.lord);
      if("used" in e)seats(g,e.used);
      if("chosen" in e)seats(g,e.chosen);
      break;
    case "bluff":
      if(e.origin.kind==="play")seat(g,e.origin.actor);
      else request(g,e.origin);
      if("choice" in e)action(g,e.choice);
      break;
    case "strategy":case "chain":if("chosen" in e)seats(g,e.chosen);break;
    case "control":if("excluded" in e)seats(g,e.excluded);break;
    case "economy":
      if("first" in e&&e.first!==undefined)seat(g,e.first);
      if("right" in e){seat(g,e.left);seat(g,e.right);}
      break;
    case "four":if("hits" in e)seats(g,e.hits);break;
    case "inquiry":if("kept" in e)cards(g,e.kept);break;
    case "insist":seat(g,e.payer);break;
    case "inspection":if("picked" in e)cards(g,e.picked);break;
    case "invasionEnd":seat(g,e.user);cards(g,e.ids);seats(g,e.victims);break;
    case "maneuver":
      if("from" in e)seat(g,e.from);
      if("first" in e&&e.first!==undefined)seat(g,e.first);
      break;
    case "matching":cards(g,e.hand);cards(g,e.fields);break;
    case "seizure":{
      const binding="grant" in e?e.grant:e.window;
      seat(g,binding.owner);seat(g,binding.target);break;
    }
    case "study":
      if("chosen" in e){cards(g,e.chosen);cards(g,e.remaining);}
      break;
  }
}
