import {seriesView,sequenceMatches} from "./atomic/sequence-check.ts";
import {loadout} from "./intent.ts";
import {decisionView,decisionResult,decisionMatches} from "./atomic/decision-check.ts";
import {strikeMatches,strikeView} from "./atomic/strike-check.ts";
import {rewardState,rewardMatches} from "./atomic/progress-check.ts";
import {conversionKey,earned,promotionFor,growthFor,tagged,recoveryFor} from "./skill-dsl/progress-book.ts";
import {reserveState,reserveView,reserveMatches} from "./atomic/reserve-check.ts";
import {reserveFor,exceptionFlag,suitExempt,postSuit} from "./skill-dsl/reserve-book.ts";
import {reactionCue,reactionView,reactionMatches,trackView} from "./atomic/reaction-check.ts";
import {restricted,restrictionFlag} from "./skill-dsl/reaction-book.ts";
import {giftChoice,giftMatches,requestMatches} from "./atomic/gift-check.ts";
import {discardRequest,giftLimit,giftClose} from "./skill-dsl/gift-book.ts";
import {collection,fieldLimit,thresholdFor} from "./skill-dsl/field-book.ts";
import {queuedDraws} from "./atomic/distribution.ts";
import {offerMatches,offerView} from "./atomic/offer-check.ts";
import {setReceipt,setMatches,rankMatches} from "./atomic/set-check.ts";
import {transferTicket,transferMatches} from "./atomic/transfer-check.ts";
import {transferAt,allocations,allocationMoves} from "./skill-dsl/transfer-book.ts";
import {recordFor,evidenceOf} from "./skill-dsl/record-book.ts";
import {challengeChannel} from "./atomic/challenges.ts";
import {skipPhase} from "./atomic/queries.ts";
import {visible} from "./intent.ts";
import {ruleIdentity} from "../content/identity-pool.ts";
import {equipmentMatches} from "./atomic/equipment-reply.ts";
import {offerById} from "./skill-dsl/offer-book.ts";
import {attachedGate,fieldMatches,fieldView} from "./atomic/field-check.ts";
import {qianMatches} from "./abilities/qian-shixia-check.ts";
import {gateMatches} from "./atomic/gate-check.ts";
import {yangBorrowMatches} from "./abilities/yang-borrow-check.ts";
import {compareMatches} from "./abilities/private-compare-check.ts";
import {suspended} from "./impact.ts";
import {chenMatches} from "./abilities/chen-judge-check.ts";
import {sunLiuMatches} from "./abilities/h4c-sun-liu-check.ts";
import {closingReceipt,closingTag,closingWindow,closingSettlement} from "./skill-dsl/closing.ts";
import {historyPrograms} from "./skill-dsl/installed.ts";
import {qingView} from "./abilities/qing-closing.ts";
import {mouCaoMatches} from "./abilities/h4b-mou-cao-check.ts";
import {zhenMatches} from "./abilities/h4b-zhen-check.ts";
import {chunMatches} from "./abilities/h4b-chun-check.ts";
import {haoMatches} from "./abilities/h4b-hao-check.ts";
import {xiaMatches} from "./abilities/h4b-xia-check.ts";
import {louMatches} from "./abilities/lou-check.ts";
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
  const demand = !q ? 0 : q.kind === "assist" ? q.request.kind === "evade" ? 1 : 2 :
    q.kind === "evade" ? 1 : q.kind === "duel" || q.kind === "borrow" ? 2 :
    q.kind === "counter" ? 3 : q.kind === "rescue" ? 4 : 0;
  const callAllowed = q?.kind === "play" ?
    assistants(g,{kind:"lordAttack",actor:q.actor,target:q.actor}).length > 0 :
    (q?.kind === "evade" || q?.kind === "duel" || q?.kind === "borrow") && assistants(g,q).length > 0;
  const slashReply = q?.kind === "assist" && q.request.kind === "lordAttack" ? 1 :
    (q?.kind === "assist" && q.request.kind === "borrow" && q.request.actor === g.turn.seat ||
     q?.kind === "borrow" && q.actor === g.turn.seat) ? 2 : 0;
  const followUps = q?.kind === "pick" ? q.options.flatMap((opt,i) =>
    opt.steps.some(e=>e.kind==="donate" && e.stage==="use" && e.action?.type==="play" &&
      cardTag(command(e.action))===1 || e.kind === "launch" && e.use.actor === g.turn.seat || e.kind==="chun"&&e.stage==="slash"&&e.actor===g.turn.seat || e.kind==="xia"&&e.stage==="slash"&&e.actor===g.turn.seat ||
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
  const count = q?.kind === "draft" ? g.draft!.pool[q.actor].length :
    q?.kind === "pick" ? q.options.length : q?.kind === "discard" ? q.count : 0;
  const first=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
  const offer=first?.kind==="offer"?offerById(first.id):undefined;
  const endOffer=offer?.response==="equipment"&&first?.kind==="offer"?first:undefined;
  const forced=offer?.response==="forceOwned"&&first?.kind==="offer"?first:undefined;
  const evidence=first?.kind==="recordReply"?evidenceOf(first.id):undefined;
  const hit=first?.kind==="recordReply"?first.hit:undefined;
  const recordTargets=evidence&&q?.kind==="pick"?q.options.map(o=>{
    const reply=o.steps[0];return reply?.kind==="recordReply"?(reply.target??-1)+1:0;
  }):[];
  const comparison=first?.kind==="challenge"&&challengeChannel(first.id)===1?first.stage:"";
  const qianComparison=first?.kind==="challenge"&&challengeChannel(first.id)===2?first.stage:"";
  const memory=first?.kind==="sequence"?g.series?.find(s=>s.id===first.id&&s.owner===first.owner)?.memory:undefined;
  const declaration=first?.kind==="sequence"&&first.stage==="commit"&&q?.kind==="pick"&&memory&&first.action.type==="play"
    ? {name:first.action.as??"",prior:memory.names,position:memory.next,cards:q.options.flatMap(o=>{
      const step=o.steps[0];
      return step?.kind==="sequence"&&step.stage==="commit"&&step.action.type==="play"&&step.action.as===memory.names[memory.next]?[step.action.card]:[];
    })}:undefined;
  const waiting=queuedDraws(g);
  const reserve=reserveView(g,first),reward=rewardState(g);
  const reaction=reactionView(g,first),suitTrack=trackView(g);
  const request=giftChoice(g,first);
  const group=setReceipt(first),offerTicket=offerView(g,first),field=fieldView(g,first);
  const transfer=q?.kind==="pick"?transferTicket(first,q.options):undefined;
  const held=suspended(first);
  const zhenNext=g.stack.find(e=>e.kind==="zhen"&&e.stage==="next");
  const yueDraw=g.stack.find(e=>e.kind==="offer"&&e.stage==="paid"&&offerById(e.id).response==="equipment");
  const interruptions=held?[...g.absorbed??[],held]:g.absorbed;
  const chenPay=first?.kind==="chen"&&first.stage==="pay";
  const chenTarget=first?.kind==="chen"&&first.stage==="ding";
  const chenRetrial=first?.kind==="swapJudge"&&g.chenDing?.card===first.old+1;
  const supply=first?.kind==="han"&&first.stage==="supply"?first.card:undefined;
  const sunLiuTarget=first?.kind==="sunLiu"&&first.stage==="discard"&&first.id===undefined;
  const sunLiuPay=first?.kind==="sunLiu"&&first.stage==="discard"&&first.id!==undefined;
  const sunLiuGui=first?.kind==="sunLiu"&&first.stage==="gui";
  const returns=first?.kind==="donate" && first.stage==="return" && q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.card!):[];
  return {
    qing:qingView(g),
    pilot:{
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
      ...(g.giftMarks?.length?{gifts:g.giftMarks.map(({program,owner,target,id,turn})=>({program,owner,target,id,turn}))}:{}),
      ...(g.giftRewards?.length?{giftRewards:g.giftRewards}:{}),
      ...(field?{field}:{}),
      ...(offerTicket?{offer:offerTicket}:{}),
      ...(g.inspection?{inspection:g.inspection}:{}),
      ...(silenceTarget!=null?{silenceTarget}:{}),
      ...(g.players.some(p=>p.mountedSilence)?{silenced:g.players.flatMap(p=>p.mountedSilence?[p.seat]:[])}:{}),
      ...(g.stack.some(e=>e.kind==="phaseBody"&&e.phase==="prepare")?{awaitingPrepare:true}:{}),
      ...(zhenNext?.kind==="zhen"&&zhenNext.stage==="next"&&zhenNext.remaining.length?{zhenQueue:zhenNext.remaining}:{}),
      ...(yueDraw?.kind==="offer"&&yueDraw.stage==="paid"?{yueGear:yueDraw.card!+1}:{}),
      ...(g.awakeningProof?{awakeningProof:g.awakeningProof}:{}),
      ...(interruptions?.length?{interruptions}:{}),
      yuePending:g.offerCost?[g.offerCost]:[],yueReceipt:g.offerProof?[g.offerProof]:[],
      yueMenu:endOffer&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.card!):[],
      daiTurn:g.materialGate?.turn??0,daiPaid:(g.materialGate?.paid??-1)+1,
      daiBan:g.materialGate?.ban?[g.materialGate.ban.target,g.materialGate.ban.black?0:1]:[],
      daiMenu:first?.kind==="gateReply"&&q?.kind==="pick"?q.options.flatMap(o=>{const e=o.steps[0];return e?.kind==="gateReply"&&e.stage==="pay"?[e.card]:e?.kind==="gateReply"&&e.stage==="target"?[e.target]:[]}):[],
      mouReady:g.players.some(p=>p.general?.versionKey==="msgs-4647-classic"&&p.mouMarks!==undefined),
      mouMarks:g.players.find(p=>p.general?.versionKey==="msgs-4647-classic")?.mouMarks??0,
      mouGuardRound:g.players.find(p=>p.general?.versionKey==="msgs-4647-classic")?.mouGuardRound??0,
      mouTickets:g.mouTickets??[],mouCreated:g.mouCreated??[],mouConsumed:g.mouConsumed??[],mouDamage:people.some(p=>p.general==="msgs-4647-classic")?g.applied??[]:[],
      mouCards:first?.kind==="mouCao"&&first.stage==="recover"?first.cards:[],
      mouTicket:first?.kind==="mouCao"&&first.stage==="recover"?first.ticket+1:0,
      mouPaid:first?.kind==="mouCao"&&(first.stage==="qingLook"||first.stage==="qingSuit")?first.paid:[],
      mouTarget:first?.kind==="mouCao"&&first.stage==="qingSuit"?first.target+1:0,
      mouHit:first?.kind==="mouCao"&&first.stage==="guard"?{source:first.hit.source,target:first.hit.target,amount:first.hit.damage}:null,
      mouMenus:first?.kind==="mouCao"&&q?.kind==="pick"?q.options.flatMap(o=>{const e=o.steps[0];if(e?.kind!=="mouCao")return [];
        switch(e.stage){case "init":return [e.marks];case "recover":return [e.draw];case "qingPay":return [e.mask];
        case "qingLook":return [e.target];case "qingSuit":return [e.suit];case "guard":return [e.target===null?0:e.target+1];default:return [];}
      }):[],
      zhenExempt:g.players.find(p=>p.general?.versionKey==="msgs-12405-classic")?.zhenExempt??[],
      zhenRemaining:first?.kind==="zhen"&&first.stage==="show"?first.remaining:[],
      chunLost:g.players.find(p=>p.general?.versionKey==="msgs-2475-classic")?.chunLost??0,
      chunCost:first?.kind==="chun"&&first.stage==="pay"?first.cost:0,
      chunPicked:first?.kind==="chun"&&first.stage==="pay"?first.selected.slice(0,-1):[],
      chunTargets:first?.kind==="chun"&&first.stage==="slash"&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
      haoOrders:g.players.find(p=>p.general?.versionKey===recordFor("closing")?.versionKey)?.haoOrders??[],
      haoReceipts:g.haoReceipts??[],
      haoCost:first?.kind==="handOrder"&&first.stage==="pay"?first.count:0,
      haoPicked:first?.kind==="handOrder"&&first.stage==="pay"?first.selected.slice(0,-1):[],
      louSpent:g.players.some(p=>p.general?.versionKey==="msgs-14393-classic"&&p.spent?.includes("msgs-14393-classic/sk-14394")),
      louPending:g.lou14393??[],louMenu:first?.kind==="lou"&&q?.kind==="pick"?q.options.flatMap(o=>{const e=o.steps[0];return e?.kind==="lou"?[e.id]:[]}):[],
      louResponse:g.players.some(p=>p.general?.versionKey==="msgs-14393-classic")&&(q?.kind==="evade"||q?.kind==="counter"||q?.kind==="borrow"||q?.kind==="rescue"),
      xiaMask:g.xia?.mask??0,xiaNext:g.xia?.next??0,xiaPrev:(g.xia?.previous??-1)+1,
      xiaHarm:g.turn.xiaHarm??0,xiaHits:people.some(p=>p.general==="msgs-14396-classic")?g.applied??[]:[],
      xiaSkips:g.xia?g.turn.skipped.map(p=>phases.indexOf(p)):[],
      xiaMenus:first?.kind==="xia"&&q?.kind==="pick"?q.options.flatMap(o=>{const e=o.steps[0];return e?.kind==="xia"&&e.stage==="plan"?[e.mask]:e?.kind==="xia"&&e.stage==="slash"?[e.target*3+e.face]:[]}):[],
      yizan:g.conversion?.uses??0,longyuan:g.conversion?.awake??false,
      returns:first?.kind==="donate"&&first.stage==="use"?[first.card]:returns,
      pangCost:forced&&forced.stage!=="choose"?forced.cards[0]+1:0,
      supplyCard:supply===undefined?0:supply+1,
      supplyTargets:supply!==undefined&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
      hanSupplies:g.hanSupplies??[],
      sunLiuScraps:g.players[g.turn.seat]?.general?.versionKey==="msgs-1532-classic"?g.turn.scraps??[]:[],
      sunLiuTargets:sunLiuTarget&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
      sunLiuCards:sunLiuPay&&q?.kind==="pick"?q.options.map(o=>o.card!):[],
      chenCards:chenPay&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.card!):[],
      chenTargets:chenTarget&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
      chenPaid:chenTarget?first.card+1:0,
      chenRetrials:chenRetrial&&q?.kind==="pick"?q.options.map(o=>{const e=o.steps[0];return e?.kind==="swapJudge"?e.card+1:0;}):[],
      chenPending:g.chenDing?[g.chenDing]:[],chenRewards:g.chenReward?[g.chenReward]:[],chenJournal:g.chenJournal??[],
      qianShieldTargets:evidence==="discardLoss"?recordTargets:[],
      qianAskedTurn:g.qianAskedTurn??0,qianDoneTurn:g.qianDoneTurn??0,qianShieldReceipt:g.qianShieldReceipt?[g.qianShieldReceipt]:[],
      qianTargets:qianComparison==="target"&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
      qianCards:(qianComparison==="owner"||qianComparison==="peer")&&q?.kind==="pick"?q.options.map(o=>o.card!):[],
      qianPending:g.qianCompare?[{owner:g.qianCompare.owner,target:g.qianCompare.target,first:(g.qianCompare.first??-1)+1}]:[],
      qianResults:g.qianOutcome?[{owner:g.qianOutcome.owner,target:g.qianOutcome.target,cards:g.qianOutcome.cards,ranks:g.qianOutcome.ranks,winner:(g.qianOutcome.winner??-1)+1,loser:(g.qianOutcome.loser??-1)+1}]:[],
      qianWards:g.qianWards??[],qianPrevented:g.qianPrevented??[],qianExpired:g.qianExpired??[],qianLoss:g.qianLoss??[],qianDiscard:g.qianDiscard?[g.qianDiscard]:[],
      qianRng:qianComparison==="peer"?g.rng:0,
      yangDamage:g.yangDamage??[],yangClosed:g.yangBorrowClosed??[],yangReceipt:g.yangReceipt?[g.yangReceipt]:[],
      yangEquipment:g.yangEquipment??[],
      yangOpen:[...g.stack.flatMap(e=>e.kind==="afterDamage"&&!e.reaction&&e.hitSeq!==undefined?[e.hitSeq]:[]),...(hit?[hit.seq]:[])].sort((a,b)=>a-b),
      yangMenuHit:hit?.seq??0,
      yangTargets:evidence==="actualDamage"?recordTargets:[],
      yangRng:hit?g.rng:0,
      compareTargets:comparison==="target"&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
      compareCards:(comparison==="owner"||comparison==="peer")&&q?.kind==="pick"?q.options.map(o=>o.card!):[],
      comparePending:g.privateCompare?[{owner:g.privateCompare.owner,target:g.privateCompare.target,first:(g.privateCompare.first??-1)+1}]:[],
      compareResults:g.compareOutcome?[{owner:g.compareOutcome.owner,target:g.compareOutcome.target,cards:g.compareOutcome.cards,ranks:g.compareOutcome.ranks,winner:(g.compareOutcome.winner??-1)+1,loser:(g.compareOutcome.loser??-1)+1}]:[],
      tag:endOffer?(endOffer.stage==="pay"?"xiaoguo":"xiaoguo-reply"):first?.kind==="gateReply"?(first.stage==="offer"?"daiOffer":first.stage==="pay"?"daiPay":"daiTarget"):evidence==="discardLoss"?"qianShield":qianComparison==="target"?"qianTarget":qianComparison==="owner"?"qianOwner":qianComparison==="peer"?"qianPeer":evidence==="actualDamage"?"yangBorrow":comparison==="target"?"compareTarget":comparison==="owner"?"compareOwner":comparison==="peer"?"comparePeer":chenPay?"chenPay":chenTarget?"chenTarget":chenRetrial?"chenRetrial":sunLiuTarget?"sunLiuTarget":sunLiuPay?"sunLiuPay":sunLiuGui?"sunLiuGui":supply!==undefined?"shenduan":first?.kind==="offer" && first.stage==="reply" && offer?.spend==="handSet"?"manJunReply":
        first?.kind==="xia"?(first.stage==="plan"?"xiaPlan":first.stage==="slash"?"xiaSlash":"xiaRecover"):
        first?.kind==="mouCao"?"mou-"+first.stage:
        first?.kind==="zhen"?(first.stage==="choose"?"zhenChoose":"zhenShow"):
        first?.kind==="chun"?(first.stage==="pay"?"chunPay":"chunSlash"):
        evidence==="closing"?"haoChoose":first?.kind==="handOrder"?"haoPay":
        first?.kind==="donate" && first.stage==="reveal"?"dengOffer":
        first?.kind==="donate" && first.stage==="exact" && first.giver!==first.owner?"dengGive":stage?stage:forced?(forced.stage==="reply"?"pangReply":forced.stage==="choose"?"pangPay":"pangAim"):
        first?.kind==="donate" && first.stage==="view"?"guoView":
        first?.kind==="donate" && (first.stage==="gift"||first.stage==="send")?"guoGift":
        first?.kind==="donate" && first.stage==="refill"?"guoRefill":
        first?.kind==="donate"&&first.stage==="use"?"guoUse":returns.length?"guoReturn":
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
    ...seriesView(g,first),
    ...decisionResult(g),
    atlasRank:g.atlasRank??0,atlasWine:g.turn.atlasWine??0,borrowUse:q?.kind==="borrow",
    book:g.rules.rules, ruleMarks:g.ruleMarks, journal:g.journal,
    revision:g.revision, turn:g.turn.number, phase:phases.indexOf(g.turn.phase), owner:g.turn.seat,
    first:g.first, result, prompt:q ? promptCode[q.kind] : 0, actor:q?.actor ?? 0, count,
    aidedTarget:q?.kind==="assist" && q.request.kind==="lordAttack"?q.request.target:0,
    demand, patient:q?.kind === "rescue" ? q.target : 0, flags:[...g.turn.flags,...(g.players[g.turn.seat].general?.versionKey==="msgs-14393-classic"?(g.players[g.turn.seat].spent??[]).filter(f=>f==="msgs-14393-classic/sk-14394"):[])], callAllowed, slashReply, followUps,
    pool:g.draft?.pool.map(row=>row.map(h=>ruleIdentity(h))) ?? [],
    keji:q?.kind === "pick" && q.keji === true,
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
const canSkip = (s:Frame) => !!s.people[s.actor] && !!skipPhase(visible(s,s.people[s.actor],s.actor),s.flags,"discard");
export function checkOpening(s: Frame) {
  requireRule(!s.series&&!s.pilot.declaration,"initial sequence ledger");
  requireRule(!s.pilot.decision&&!s.pilot.issued&&!s.decisionBranch&&s.decisionTarget===0&&!s.pilot.claims&&!s.pilot.consumed,"initial sealed ledger");
  requireRule(!s.pilot.strike,"initial strike ledger");
  requireRule(!s.pilot.reward,"initial reward ledger");
  requireRule(!s.pilot.reserve&&!s.pilot.reserveCue&&!s.pilot.namedCards&&!s.pilot.pledges&&!s.pilot.polarity,"initial reserve ledger");
  requireRule(!s.pilot.reactionCue&&!s.pilot.reaction&&!s.pilot.relations&&!s.pilot.suitTrack,"initial reaction ledger");
  requireRule(!s.pilot.giftChoice&&!s.pilot.gifts&&!s.pilot.giftRewards,"initial gift ledger");
  requireRule(!s.pilot.blocked,"initial turn restriction");
  requireRule(!s.pilot.mouReady&&!s.pilot.mouMarks&&!s.pilot.mouTickets.length,"initial Mou Cao ledger");
  requireRule(!s.pilot.xiaMask&&!s.pilot.xiaHarm&&!s.pilot.xiaHits.length,"initial Xia ledger");
  requireRule(!s.pilot.zhenExempt.length&&!s.pilot.zhenRemaining.length,"initial Zhen Ji ledger");
  requireRule(s.pilot.chunLost===0&&s.pilot.chunCost===0&&!s.pilot.chunPicked.length&&!s.pilot.chunTargets.length,"initial Cao Chun ledger");
  requireRule(!s.pilot.haoOrders.length&&!s.pilot.haoReceipts.length&&!s.pilot.haoPicked.length&&s.pilot.haoCost===0,"initial Hao Zhao ledger");
  checkFrame(s);
  requireRule(s.revision === 0 && s.prompt === 1 && s.actor === s.first && s.depth === 0 &&
    s.draw.length === 162 && s.draw.every((id,i)=>id===i) && s.phase === 0 && s.turn === 0 && s.result === 0 &&
    !s.usage.attacks && !s.usage.wine && !s.usage.pending && !s.usage.drank && !s.modes.length && s.bonuses === 0 && !s.transfers.length,"opening");
}
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
const unique = (ids: number[] | string[]) => new Set<string | number>(ids).size === ids.length;

// Mirrors Cards.histogram, with an early rejection on duplicate ids.
// The public harvest row aliases resolving cards; it never owns them.
function allowance(s:Frame) {
  const p=s.people[s.actor];
  const hp=Math.max(0,p?.hp??0)+(p && giftLimit(p.general)?p.cap:fieldLimit(p?.general,p?.fields.length??0))+(p?.general==="msgs-14393-classic"&&s.actor===s.owner?s.flags.filter(f=>f==="guansha/14393").length:0);
  const limit=listens(s.book,"@handLimit") ? statQuery(s.book,rulesView(s),"@handLimit",s.actor,hp) : hp;
  return (p?.general==="msgs-12405-classic"&&s.actor===s.owner) || hasHandRules(s.book) || s.flags.some(f=>exceptionFlag(f) || restrictionFlag(f))?paymentSet(s,limit).allowance:limit;
}
function paymentSet(s:Frame,limit:number){
  const family=["基本","锦囊","延时","装备"] as const;
  const hand=s.people[s.actor]?.hand??[];
  const zhen=s.people[s.actor]?.general==="msgs-12405-classic"&&s.actor===s.owner;
  return discardPlan(s.book,rulesView(s),s.actor,hand,limit,
    id=>({name:catalog[id][0],family:family[catalog[id][1]]}),
    i=>suitExempt(s.flags,s.actor,catalog[i][2]) || zhen && s.pilot.zhenExempt.includes(i),
    i=>restricted(s.flags,s.turn,s.actor,catalog[i][1]));
}
export function checkFrame(s: Frame) {
  if(s.receipts.length)requireRule(s.revision>0 && unique(s.receipts.map(r=>r.id)) &&
    s.receipts.every(r=>natural(r.id) && natural(r.kind) && r.kind<=6 && (s.resolving.includes(r.id) ||
      s.people.some(p=>p.delays.some((id,i)=>id===r.id && p.delayKinds[i]===r.kind)))),"inactive conversion");
  requireRule(s.ruleMarks.every(k=>natural(k.owner) && k.owner < s.people.length && natural(k.id)) &&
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
    (s.slashReply===1 ? natural(s.aidedTarget) && s.aidedTarget<s.people.length && s.aidedTarget!==s.owner : s.aidedTarget===0) &&
    s.followUps.every(i=>natural(i) && i < s.count && s.prompt === 2),"usage context");
  if (s.keji) {
    const owner = s.people[s.owner];
    requireRule(s.prompt === 2 && s.phase === 3 && s.actor === s.owner && s.count === 2 && canSkip(s) &&
      !s.followUps.length && !s.resolving.length && owner.life === 0 && rule("overflow",owner.hand.length,allowance(s)) > 0,
      "克己 choice");
  }
  if (s.prompt === 1) {
    const pool = s.pool.flat();
    requireRule(s.pool.length === s.people.length && s.pool.every(row => row.length === s.count) &&
      unique(pool) && pool.every(n => n && heroes.has(n)) && s.revision < s.people.length &&
      s.count >= 1 && s.count <= 3 && s.actor === (s.first+s.revision)%s.people.length &&
      s.people[s.actor]?.general === "" && s.people.filter(p=>p.general === "").length + s.revision === s.people.length &&
      s.people.every(p=>p.hp === 4 && p.cap === 4 && !p.changes.length && !p.edits.length &&
        !p.status.linked && !p.status.faceDown && !p.status.shield) &&
      s.draw.length === 162 && s.phase === 0 && s.depth === 0 && !s.usage.attacks && !s.usage.drank &&
      !s.usage.wine && !s.usage.pending && !s.modes.length && !s.bonuses,"draft");
  } else requireRule(!s.pool.length,"post-draft pool");
  requireRule(validWindows(s),"response priority or counter chain");
  const freq = new Uint8Array(162);
  function add(ids:number[]) {
    for (const id of ids) {
      requireRule(natural(id) && id < 162 && freq[id] === 0,"physical card " + id);
      freq[id] = 1;
    }
  }
  add(s.draw); add(s.discard); add(s.resolving);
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

function sameList<T>(a: T[], b: T[]) {
  return a.length === b.length && a.every((x,i)=>x === b[i]);
}

function locations(s: Frame) {
  const board = new Uint8Array(162);
  const mark = (ids: number[], at: number) => { for (const id of ids) board[id] = at; };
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
// A single physical black basic discarded from this seat's hand is returned
// only through the synchronous payment hop for the exact chosen delay target.
export function supplyUse(s:Frame,c:Command,moves:Frame["transfers"]){
  const id=(s.pilot.supplyCard??0)-1,a=moves[0],b=moves[1],targets=s.pilot.supplyTargets??[],target=targets[c.choice];
  return s.pilot.tag==="shenduan" && s.prompt===2 && c.kind===0 && c.choice+1<s.count &&
    targets.length+1===s.count && unique(targets) && targets.every(t=>natural(t) && t!==s.actor && s.people[t]?.life===0 && !s.people[t].delayKinds.includes(1)) && target!==undefined && target!==s.actor &&
    s.people[target]?.life===0 && !s.people[target].delayKinds.includes(1) &&
    s.people[s.actor]?.general==="msgs-2731-classic" && s.people[s.actor].life===0 &&
    s.discard.includes(id) && catalog[id]?.[1]===0 && catalog[id][2]%2===0 &&
    s.flags.includes("supplyB/"+s.actor+"/"+id) &&
    a?.id===id && a.src===trash && a.dst===hand(s.actor) && !a.bottom &&
    b?.id===id && b.src===a.dst && b.dst===table && !b.bottom &&
    moves.slice(2).every(m=>(m.src!==trash || m.dst===deck) &&
      (m.id!==id || m.src!==table || category(m.dst)!==5 || m.dst===delay(target)));
}
export function supplyTargetsMatch(s:Frame,t:Frame,c:Command){
  const old=s.pilot.hanSupplies??[];
  const added=supplyUse(s,c,t.transfers)?[{card:(s.pilot.supplyCard??0)-1,target:s.pilot.supplyTargets![c.choice]}]:[];
  const active=[...old,...added];
  const next=active.filter(r=>t.resolving.includes(r.card) &&
    !t.transfers.some(m=>m.id===r.card && m.src===table && m.dst!==table));
  return unique(active.map(r=>r.card)) && active.every(r=>t.transfers.every(m=>
    m.id!==r.card || m.src!==table || category(m.dst)!==5 || m.dst===delay(r.target))) &&
    sameData(next,t.pilot.hanSupplies??[]);
}
export function receiptsAfter(s:Frame,c:Command,moves:Frame["transfers"]){
  if(supplyUse(s,c,moves))return carried([...s.receipts,{id:(s.pilot.supplyCard??0)-1,kind:1}],moves.slice(1));
  return carried(frameUse(s,c),moves);
}
function checkTransfers(before: Frame, next: Frame, c: Command) {
  const n = before.people.length;
  const deal = before.prompt === 1 && next.prompt !== 1;
  const initial = next.initialOrder;
  requireRule(deal ? initial.length === 162 && unique(initial) && initial.every(i=>natural(i) && i < 162)
    : !initial.length,"initial shuffle");
  const stock = [...(deal ? initial : before.draw)], waste = [...before.discard];
  let sweeping = false;
  const board = locations(before);
  for(const f of next.flags)if(f.startsWith("supplyB/")){
    const [,a,i]=f.split("/"),id=Number(i),actor=Number(a);
    requireRule(natural(actor) && natural(id) && f==="supplyB/"+actor+"/"+id && before.people[actor]?.general==="msgs-2731-classic" && next.discard.includes(id) &&
      catalog[id]?.[1]===0 && catalog[id][2]%2===0 &&
      (before.turn===next.turn && before.flags.includes(f) && !next.transfers.some(m=>m.id===id) ||
        next.transfers.some(m=>m.src===hand(actor) && m.dst===trash && m.id===id)),"unverified supply source");
  }
  const claims=next.transfers.filter(m=>m.src===trash && category(m.dst)===3);
  const supply=supplyUse(before,c,next.transfers);
  if(claims.length && supply){
    requireRule(claims.length===1,"extra supply payment hop");
  }else if(claims.length && before.qing.card){
    requireRule(claims.length===1 && before.qing.eligible && before.people[before.actor]?.general==="msgs-13676-classic" &&
      before.prompt===2 && before.phase===4 && c.kind===0 && c.choice===0 && claims[0].id===before.qing.card-1 &&
      claims[0].dst===hand(before.owner),"Qingjian exact return");
  }else if(claims.length && before.pilot.tag==="guoReturn"){
    requireRule(!!giftClose(before.people[before.actor].general) && before.phase===5 &&
      before.prompt===2 && c.kind===0 && before.count===before.pilot.returns.length+1 &&
      next.transfers.length===1 && claims[0].id===before.pilot.returns[c.choice] &&
      claims[0].dst===hand(before.owner),"invalid Zhongchun receipt");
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
    requireRule(natural(m.id) && natural(m.dst) && board[m.id] === m.src &&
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

// A two-decision discard-entry window. Once it closes the normal
// countdown is mandatory, including a newly received card.
function requestClose(s:Frame,t:Frame,c:Command){
  const p=s.people[s.owner],q=t.people[s.owner];
  const seats=s.people.flatMap((r,i)=>i!==s.owner && r.life===0 && (r.hand.length || r.equipment.length)?[i]:[]);
  const eligible=discardRequest(p?.general,p?.hand.length??0) && seats.length>0;
  const tag=s.pilot.tag,next=t.pilot.tag;
  const step=t.turn===s.turn && t.owner===s.owner && t.phase===4 && t.prompt===2 && !t.keji &&
    !t.transfers.length && s.people.every((r,i)=>r.hp===t.people[i].hp && sameList(r.hand,t.people[i].hand) &&
      sameList(r.equipment,t.people[i].equipment));
  if(c.kind===4 && eligible && s.prompt===3){
    requireRule(step && t.actor===s.owner && next==="dengOffer" && t.count===seats.length+1,"Deng offer");
    return;
  }

  requireRule(eligible && s.phase===4 && s.prompt===2 && !s.keji && c.kind===0,"Deng phase");
  const cards=p.hand.slice();
  if(tag==="dengOffer"){
    requireRule(s.actor===s.owner && s.count===seats.length+1,"Deng targets");
    if(c.choice<seats.length){
      const r=s.people[seats[c.choice]];
      requireRule(step && next==="dengGive" && t.actor===seats[c.choice] &&
        t.count===r.hand.length+r.equipment.length,"Deng giver");
      return;
    }
  }else{
    const r=s.people[s.actor],ids=[...r.hand,...r.equipment],id=ids[c.choice];
    requireRule(seats.includes(s.actor) && s.count===ids.length && t.transfers.some(m=>m.id===id &&
      m.src===(r.hand.includes(id)?hand(s.actor):gear(s.actor)) && m.dst===hand(s.owner)),"Deng payment");
    cards.push(id);
  }
  const receiving={...s,actor:s.owner,people:s.people.map((who,i)=>i===s.owner?{...p,hand:cards}:who)};
  const owed=Math.max(0,cards.length-allowance(receiving));
  requireRule((next!=="dengOffer" || t.turn>s.turn) && next!=="dengGive" && (owed?
    t.turn===s.turn && t.actor===s.owner && t.phase===4 && t.prompt===4 && t.count===owed &&
    q.hp===p.hp && sameList(q.hand,cards):t.turn>s.turn || t.turn===s.turn && t.phase>4),"Deng mandatory discard");
}

// OpenSha.Closing. No extra play step is allowed once the player ends play.
// 克己 is a tagged choice so translated menu text never controls this gate.
function qFields(s:Frame){
  const q=s.qing,owner=s.people.findIndex((p,i)=>p.general==="msgs-13676-classic"&&p.life===0&&!s.pilot.silenced?.includes(i));
  requireRule(q.eligible===(s.turn!==0&&owner!==-1&&!q.used.includes(s.owner))&&natural(q.initial)&&natural(q.card)&&
    (s.round!==0||!q.used.length)&&s.people.filter(p=>p.general==="msgs-13676-classic").length<=1&&unique(q.used)&&q.used.every(i=>natural(i)&&i<s.people.length)&&
    (!q.card || natural(q.card)&&s.prompt===2&&s.phase===4&&!s.keji&&s.count===2&&q.initial===1&&q.eligible&&owner===s.actor&&s.discard.includes(q.card-1)),"Qingjian frame");
}
function qClose(s:Frame,t:Frame,c:Command){
  qFields(s);qFields(t);
  const q=s.qing,r=t.qing,past=t.turn>s.turn||t.turn===s.turn&&t.phase>4;
  requireRule(sameList(r.used,s.round===t.round?(q.card&&c.choice===0?[...q.used,s.owner]:q.used):[]),"Qingjian round ledger");
  if(r.eligible&&t.prompt===4)requireRule(r.initial===(s.prompt===4&&s.turn===t.turn?q.initial:t.count),"Qingjian initial batch");
  if(q.card){
    requireRule(q.eligible&&s.prompt===2&&s.phase===4&&c.kind===0&&!r.card,"Qingjian response");
    if(c.choice===1){requireRule(past,"Qingjian decline");return true;}
    const id=q.card-1,draws=t.transfers.filter(m=>m.src===deck&&m.dst===hand(s.actor)),available=s.draw.length>0||s.discard.some(i=>i!==id),first=t.transfers[0];
    requireRule(c.choice===0&&t.turn===s.turn&&t.owner===s.owner&&t.actor===s.owner&&t.phase===4&&t.prompt===4&&!r.eligible&&
      t.count===1+(s.owner===s.actor&&available?1:0)&&first?.id===id&&first.src===trash&&first.dst===hand(s.owner)&&!first.bottom&&
      draws.length===+available&&t.transfers.slice(1).every(m=>!m.bottom&&(m.src===trash&&m.dst===deck||m.src===deck&&m.dst===hand(s.actor)))&&
      sameList(t.people[t.actor].hand,[...s.people[s.owner].hand,id,...(s.owner===s.actor?draws.map(m=>m.id):[])]),"Qingjian exact answer");return true;
  }
  if(r.card){
    const id=c.costs[0],m=t.transfers[0];
    requireRule(s.prompt===4&&c.kind===5&&s.count===1&&q.initial===1&&q.eligible&&t.turn===s.turn&&t.owner===s.owner&&r.eligible&&r.initial===1&&r.card===id+1&&
      t.prompt===2&&t.phase===4&&t.transfers.length===1&&m.id===id&&m.src===hand(s.owner)&&m.dst===trash&&!m.bottom&&
      sameList(t.people[s.owner].hand,s.people[s.actor].hand.filter(i=>i!==id)),"Qingjian exact single batch");return true;
  }
  requireRule(!(s.prompt===4&&s.count===1&&q.initial===1&&q.eligible),"Missing Qingjian single-batch offer");
  if((c.kind===4||s.keji||s.prompt===4||s.phase===4&&s.prompt===2&&!s.keji&&["dengOffer","dengGive"].includes(s.pilot.tag))&&!past)
    requireRule(q.eligible===r.eligible,"Qingjian unchanged entitlement");
  return false;
}
function closePhase(s: Frame,t: Frame,c: Command) {
  if (s.turn === t.turn && (s.flags.includes("usedAttack") || (c.kind === 2 && cardTag(c) === 1))) {
    requireRule(t.flags.includes("usedAttack"),"forgotten attack before 克己");
  }
  if(qClose(s,t,c))return;
  const owner=s.people[s.owner];
  if(s.pilot.tag==="dengOffer" || s.pilot.tag==="dengGive" ||
     c.kind===4 && discardRequest(owner.general,owner.hand.length) &&
     s.people.some((p,i)=>i!==s.owner && p.life===0 && (p.hand.length || p.equipment.length))){
    return requestClose(s,t,c);
  }
  // A skipped play phase has no end command. It still enters discard,
  // without bypassing the preceding seat's own mandatory countdown.
  if(t.pilot.tag==="dengOffer"){
    const p=t.people[t.owner];
    requireRule((s.turn<t.turn || s.phase<3) && t.phase===4 && t.prompt===2 && t.actor===t.owner &&
      discardRequest(p.general,p.hand.length) && t.count>1,"Deng skipped play");
  }
  requireRule(t.pilot.tag!=="dengGive","unsolicited Deng gift");
  if (c.kind !== 4 && !s.keji && s.prompt !== 4) return;
  const p = s.people[s.actor], q = t.people[t.actor];
  const past = t.turn > s.turn || (t.turn === s.turn && t.phase > 4);
  const same = s.turn === t.turn && t.actor === s.actor && q?.hp === p.hp && allowance(t) === allowance(s);
  if (c.kind === 4) {
    const route = rule("closePlay",p.hand.length,allowance(s),+canSkip(s));
    if (route === 1) return requireRule(past,"end play");
    if (route === 2) return requireRule(same && t.keji && sameList(q.hand,p.hand),"offer 克己");
  } else if (s.keji) {
    if (c.choice === 0) return requireRule(past,"skip discard");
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
function sameData(a:unknown,b:unknown):boolean {
  if(a===b)return true;
  if(!a || !b || typeof a!=="object" || typeof b!=="object")return false;
  if(Array.isArray(a))return Array.isArray(b) && a.length===b.length && a.every((v,i)=>sameData(v,b[i]));
  if(Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) &&
    sameData((a as Record<string,unknown>)[k],(b as Record<string,unknown>)[k]));
}

function useLedger(before:Frame,next:Frame,c:Command){
  const counters=historyPrograms.filter(a=>a.listen==="use");
  const used=c.actor===before.owner && (c.kind===2 || c.kind===6 && (before.demand===4||before.demand===3||before.borrowUse) ||
    c.kind===0 && before.followUps.includes(c.choice));
  return counters.every(a=>{
    const flag=a.key+"/use";
    const old=before.flags.filter(f=>f===flag).length,now=next.flags.filter(f=>f===flag).length;
    if(before.turn!==next.turn||next.people[next.owner]?.general!==a.versionKey)return now===0;
    return now===old+Number(used);
  });
}
function prepared(s:Frame,t:Frame,seat:number){
  let owner=s.owner;
  for(const tick of t.ticks){
    if(tick.kind<=1)owner=tick.value;
    if(owner===seat && tick.kind===2 && tick.value===0 && !t.people[seat].edits.some(d=>d.kind===2))return true;
  }
  return false;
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
// Public rule observations can precede the end of a turn within the
// same submission. Check the complete ordered loadout even if this pack
// never queries a particular skill and never suspends at that point.
function journalLoadouts(s:Frame,t:Frame){
  return t.journal.every(obs=>{
    if(obs==="finish"||"step" in obs)return true;
    const v="begin" in obs?obs.begin.initial:"query" in obs?obs.query.view:obs.output.view;
    const phase=v.turn===s.turn&&s.turn!==t.turn?s:t;
    return v.turn>=s.turn&&v.turn<=t.turn&&v.people.length===t.people.length&&v.people.every((p,i)=>{
      const state=phase.people[i];
      return !!state&&!p.silenced&&!p.partner&&p.general===t.people[i].general&&
        sameData(p.skills??[],loadout(p.general,state.awakened||state.returned,!!phase.pilot.silenced?.includes(i)));
    });
  });
}
export function certify(before: Frame, next: Frame, c: Command) {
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
  requireRule(sameData(before.book,next.book),"changed rule pack");
  requireRule(journalLoadouts(before,next),"public skill journal loadout");
  const paid=(c.kind===2 || c.kind===6) && !!tagged(c.choice);
  const uses=before.pilot.yizan+Number(paid);
  const wake=next.people.some((p,i)=>{
    const promotion=promotionFor(p.general);
    return promotion&&earned(uses,promotion.require[1],prepared(before,next,i));
  });
  requireRule(next.pilot.yizan===uses && next.pilot.longyuan===(before.pilot.longyuan || wake),"Tagged payment progression");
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
  const usingReturn=before.pilot.tag==="guoUse" && c.kind===0 && c.choice+1<before.count;
  const returned=before.pilot.returns[0];
  if(usingReturn)requireRule(before.phase===5 && before.owner===before.actor &&
    next.transfers.some(m=>m.id===returned && m.src===hand(before.owner) && m.dst===2),"return payment");
  let debits:number[] = [];
  if(usingReturn && catalog[returned][6]===3)debits=[0];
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
    requireRule(chosen,"draft choice");
    names[before.actor] = chosen;
    if (before.revision + 1 < before.people.length) {
      requireRule(next.prompt === 1 && sameList(before.draw,next.draw) &&
        next.pool.length === before.pool.length && next.pool.every((row,i)=>sameList(row,before.pool[i])),"draft order");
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
  requireRule(supplyTargetsMatch(before,next,c),"Han supply exact pending target");
  requireRule(equipmentMatches(before,next,c),"exact Yue end window, physical cost and exclusive source outcome");
  requireRule(offerMatches(before,next,c),"Paid selection, response and settlement authority");
  requireRule(rewardMatches(before,next,c),"Recovery and equipment rewards");
  requireRule(reserveMatches(before,next,c),"Reserve choice or history");
  requireRule(reactionMatches(before,next,c),"Reaction choice or history");
  requireRule(requestMatches(before,next,c),"Gift request or exact payment");
  requireRule(giftMatches(before,next,c),"Gift history or draw recipient");
  requireRule(fieldMatches(before,next,c),"Attached card choice and settlement authority");
  requireRule(setMatches(before,next,c),"Ordered selection, price or equal return");
  requireRule(rankMatches(before,next,c),"Single-use rank history");
  requireRule(transferMatches(before,next,c),"Physical response allocation, charged gift and follow-up");
  requireRule(gateMatches(before,next,c),"Phase draw, physical payment, post-payment distance and colour restriction");
  requireRule(sunLiuMatches(before,next,c),"Sun Liu exact menu, discard, loss and Gui ledger");
  requireRule(chenMatches(before,next,c),"Chen exact paid judgment, retrial, result and reward ledger");
  requireRule(compareMatches(before,next,c),"Private comparison exact choice, physical cards and ranks");
  requireRule(qianMatches(before,next,c),"Qian private compare, ward source/window and real discard journal");
  requireRule(yangBorrowMatches(before,next,c),"Yang borrow wound ticket, menu, random acquisition and physical route");
  requireRule(declarationOK(before,c,next),"menu declaration material");
  const inUse=frameUse(before,c);
  if(inUse.length || next.receipts.length || supplyUse(before,c,next.transfers))requireRule(sameData(receiptsAfter(before,c,next.transfers),next.receipts),"conversion receipt");
  requireRule(statusMatches(before,next,inUse,c),"status ledger");
  const receipt=closingReceipt(before.pilot.tag);
  if(receipt){
    const draws=next.transfers.filter(t=>t.src===deck&&t.dst===hand(before.owner));
    const [count,flip]=closingSettlement(receipt.tag,c.choice===0,before.draw.length+before.discard.length);
    requireRule(closingWindow(before)===receipt&&c.kind===0&&
      draws.length===count&&
      next.people[before.owner].edits.filter(d=>d.kind===4).length===Number(flip)&&
      (next.turn>before.turn||next.result!==0||next.phase===5&&next.owner===before.owner&&
        next.prompt===2&&next.pilot.tag!==receipt.tag),"end-phase draw or close");
  }
  if(closingReceipt(next.pilot.tag))requireRule(!!closingWindow(next),"end-phase offer");
  requireRule(mouCaoMatches(before,next,c),"Mou Cao Cao marks, payment and damage tickets");
  requireRule(zhenMatches(before,next,c),"Mou Zhen Ji reveal/exempt ledger");
  requireRule(chunMatches(before,next,c),"classic Cao Chun ledger");
  requireRule(haoMatches(before,next,c),"classic Hao Zhao order ledger");
  requireRule(xiaMatches(before,next,c),"Mou Xiahou Yuan phase/damage ledger");
  requireRule(louMatches(before,next,c),"Lou Gui replacement, physical costs and one repeat ledger");
  requireRule(scheduled(before,next),"phase or turn ledger");
  checkTransfers(before,next,c);
}
