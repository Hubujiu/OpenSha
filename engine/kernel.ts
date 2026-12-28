import {encodeAim} from "./abilities/raid-window.ts";
import {receiptCards} from "./abilities/loyalty-window.ts";
import { beginUse, carried, legalDelay, recognized } from "./conversions.ts";
import { discardPlan,hasHandRules } from "./ruleset/permissions.ts";
import { statQuery, listens, activeEvent, activeName, canInvoke } from "./ruleset/core.ts";
import { statusMatches } from "./status.ts";
import { actionCode, lifeCode, promptCode, results, roleCode } from "./codes.ts";
import { catalog, phases, pilotRoster, roster } from "./generated.ts";
import type { Action, Game } from "./model.ts";
import { rule } from "./vm.ts";
import { attached, hand, stored, delay, gear, trash, table, deck } from "./movement.ts";
import { atlasMultiple,validIntent, cardTag, extended, rulesView } from "./intent.ts";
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
  return privateFrame(g,false);
}

// Private offline evidence only. Team games have no identity role. Do not
// feed this frame to the identity validator or publish it to a player.
export function rankedFrame(g:Game){
  requireRule(!!g.scenario.ranked && g.scenario.contest==="pairs" && !!g.contest,"ranked pairs");
  return privateFrame(g,true);
}
function privateFrame(g:Game,ranked:boolean){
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
    opt.steps.some(e=>e.kind==="guo" && e.stage==="use" && e.action?.type==="play" &&
      cardTag(command(e.action))===1 || e.kind === "launch" && e.use.actor === g.turn.seat ||
      e.kind==="cao" && e.stage==="slash" && e.actor===g.turn.seat ||
      e.kind==="cai" && e.stage==="commit" && e.action.type==="play" &&
        e.action.actor===g.turn.seat && ["杀","火杀","雷杀"].includes(e.action.as??"")) ? [i] : []) : [];
  const people = g.players.map((p,i) => {
    requireRule(p.seat === i && (ranked?p.role==null:p.role!=null), "seat index or identity");
    const pending = (q?.kind === "rescue" && q.target === i) ||
      g.stack.some(e => e.kind === "rescue" && e.target === i);
    return {
      general:p.general?.versionKey ?? p.general?.name ?? "", slots:Object.keys(p.equipment),
      role:ranked?4:roleCode[p.role!], hp:p.hp, cap:p.maxHp, life:lifeCode[p.life],
      returned:p.spent?.includes("msgs-3004-classic/sk-3642")??false,
      patients:g.h108a?.owner===i?g.h108a.patients:[],aiding:g.h108a?.owner===i && g.h108a.offer==="aid",
      fields:[...p.fields??[]], awakened:p.spent?.includes('msgs-263-classic/sk-265')??false,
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
  const mounted=pick?.kind!=="h207"?"":pick.stage==="offer"?(g.h207?.bow?"bowOffer":"tieOffer"):
    pick.stage==="plan"?(pick.actor===g.h207?.rider?.actor?"tiePlan":"tieDefend"):"tieLoot";
  const death=q?.kind==="pick"?q.options[0]?.steps.find(e=>e.kind==="deathChoice"):undefined;
  const result = results.findIndex(name => name === g.result);
  const count = q?.kind === "draft" ? g.draft!.pool[q.actor].length :
    q?.kind === "pick" ? q.options.length : q?.kind === "discard" ? q.count : 0;
  const first=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
  const xun=ranked && g.scenario.ranked?.versionKey==="msgs-2153-classic" && first?.kind==="h4"?first:undefined;
  const xunTag=xun?.stage==="duel"?(q?.kind==="pick"&&q.title==="驱虎"?"h4XunTarget":xun.other===undefined?"h4XunFirst":"h4XunSecond"):
    xun?.stage==="victim"?"h4XunVictim":xun?.stage==="jiemingDraw"?"h4XunDraw":"";
  const xunTarget=xun?.stage==="duel" && xunTag!=="h4XunTarget" || xun?.stage==="victim"?xun.target:undefined;
  const mao=ranked && g.scenario.ranked?.versionKey==="msgs-2828-classic" &&
    g.mao?.turn===g.turn.number && g.turn.phase==="play"?g.mao:undefined;
  const maoTag=mao&&first?.kind==="bingqing"?["","","maoDraw","maoDiscard","maoDamage"][mao.suits.length]:"";
  const dengRanked=ranked && g.scenario.ranked?.versionKey==="msgs-2797-classic";
  const dengReturn=dengRanked && first?.kind==="deng" && first.stage==="return" && g.h108b?.pending?.kind==="return"?g.h108b.pending:undefined;
  const dengTag=dengRanked && first?.kind==="deng" && first.stage==="pact"?"dengPact":dengReturn?"dengReturn":"";
  const zhongRanked=ranked && g.scenario.ranked?.versionKey==="msgs-263-classic" && first?.kind==="dz"?first:undefined;
  const zhongTag=zhongRanked?.stage==="drawOne"?"zhongOffer":zhongRanked?.stage==="store"?"zhongStore":
    zhongRanked?.stage==="draw"?"zhongWake":zhongRanked?.stage==="expel"?"zhongExpel":"";
  const zhongHit=zhongRanked?.stage==="drawOne"?zhongRanked.seq:zhongRanked?.stage==="store"?
    Number(g.turn.flags.findLast(f=>f.startsWith("msgs-263-classic/sk-264/"))?.split("/")[2]):undefined;
  const zhongDamage=g.events.find(e=>e.seq===zhongHit && e.type==="damage");
  const duRanked=ranked && g.scenario.ranked?.versionKey==="msgs-3776-classic";
  const duStage=duRanked && first?.kind==="dz"?first:undefined;
  const duTag=duStage?.stage==="answer"?"duOffer":duStage?.stage==="inspect"?"duAnswer":
    duStage?.stage==="take"?"duInspect":duStage?.stage==="post"?"duPost":duStage?.stage==="reward"?"duClaim":"";
  const duHit=duStage && "hit" in duStage?duStage.hit:undefined;
  const chenRanked=ranked && !g.draft && g.scenario.ranked?.versionKey==="msgs-3338-classic";
  const chenPay=chenRanked&&first?.kind==="chen"&&first.stage==="pay";
  const chenTarget=chenRanked&&first?.kind==="chen"&&first.stage==="ding";
  const chenRetrial=chenRanked&&first?.kind==="swapJudge"&&g.chenDing?.card===first.old+1;
  const chenFaen=chenRanked&&first?.kind==="chen"&&first.stage==="draw"?first.event:undefined;
  const faTicket=(e:import("./model.ts").GameEvent)=>e.type==="flip"||e.type==="link"&&e.active?
    [{seq:e.seq,turn:e.turn,target:e.actor,kind:e.type,active:e.active}]:[];
  const caoXiuRanked=ranked && !g.draft && g.scenario.ranked?.versionKey==="msgs-3170-classic";
  const caoXiuStage=caoXiuRanked && first?.kind==="caoXiu"?first:undefined;
  const caoXiuTag=caoXiuStage?(q?.kind==="pick"&&q.title==="倾袭 · 令目标选择"?"qingxiOffer":"qingxiPay"):"";
  const caoXiuHit=caoXiuStage?.hit;
  const caoXiuWeapon=caoXiuHit?.source==null?undefined:g.players[caoXiuHit.source].equipment.weapon;
  const sunLiuRanked=ranked && !g.draft && g.scenario.ranked?.versionKey==="msgs-1532-classic";
  const sunLiuStage=sunLiuRanked && first?.kind==="sunLiu"?first:undefined;
  const sunLiuTag=sunLiuStage?.stage==="gui"?"sunLiuGui":sunLiuStage?.stage==="discard"?sunLiuStage.id===undefined?"sunLiuTarget":"sunLiuPay":"";
  const xiRanked=ranked && !g.draft && g.scenario.ranked?.versionKey==="msgs-3956-classic";
  const xiStage=xiRanked && first?.kind==="xy"?first:undefined;
  const xiTag=xiStage?.stage==="choose"?"xiChoose":xiStage?.stage==="judge"?"xiJudge":
    xiStage?.stage==="envy"?"xiEnvy":xiStage?.stage==="finish"?g.xi3956?.plan==="red"?"xiRed":"xiBlack":"";
  const returns=first?.kind==="guo" && first.stage==="return" && q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.card!):[];
  return {
    pilot:{
      yizan:g.h108c?.uses??0,longyuan:g.h108c?.awake??false,
      returns:g.guo?.use?[g.guo.use.card]:returns,
      pangCost:death?.target==null?0:death.cost+1,
      ...(chenRanked?{chenAudit:{
        cards:chenPay&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.card!):[],
        targets:chenTarget&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
        paid:chenTarget&&first?.kind==="chen"&&first.stage==="ding"?first.card+1:0,
        retrials:chenRetrial&&q?.kind==="pick"?q.options.map(o=>{const e=o.steps[0];return e?.kind==="swapJudge"?e.card+1:0;}):[],
        pending:g.chenDing?[g.chenDing]:[],rewards:g.chenReward?[g.chenReward]:[],journal:g.chenJournal??[],
        seq:g.sequence,faEvents:g.events.flatMap(faTicket),
        faOffers:[...g.stack.flatMap(e=>e.kind==="chen"&&e.stage==="aid"?faTicket(e.event):[]),...chenFaen?faTicket(chenFaen):[]],
        ...(chenFaen?{faMenu:chenFaen.seq}:{})
      }}:{}),
      ...(caoXiuRanked?{caoXiuAudit:{
        plays:(g.caoXiuPlays??[]).filter(x=>x.materials.some(id=>g.resolving.includes(id))),
        ...(q?.kind==="borrow"&&g.players[q.actor].general?.versionKey==="msgs-3170-classic"?{borrowTarget:q.target}:{}),
        borrows:(g.caoXiuBorrows??[]).filter(x=>g.resolving.includes(x.card)),
        ...(caoXiuHit?.source!=null&&caoXiuWeapon!==undefined&&caoXiuStage?{bill:{
          source:caoXiuHit.source,target:caoXiuHit.target,card:caoXiuHit.card!,weapon:caoXiuWeapon,
          materials:[...caoXiuHit.materials??[caoXiuHit.card!]],damage:caoXiuHit.damage,nature:caoXiuHit.nature,ignoreArmor:!!caoXiuHit.ignoreArmor,
          selected:caoXiuStage.stage==="collect"?caoXiuStage.cards.slice(0,-1):caoXiuStage.cards??[],
          candidates:caoXiuTag==="qingxiPay"&&q?.kind==="pick"?q.options.slice(0,-1).flatMap(o=>o.card===undefined?[]:[o.card]):[]
        }}:{})
      }}:{}),
      ...(sunLiuRanked?{sunLiuAudit:{
        scraps:g.players[g.turn.seat]?.general?.versionKey==="msgs-1532-classic"?g.turn.scraps??[]:[],
        targets:sunLiuTag==="sunLiuTarget"&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
        cards:sunLiuTag==="sunLiuPay"&&q?.kind==="pick"?q.options.map(o=>o.card!):[],
        pending:g.stack.some(e=>e.kind==="sunLiu"&&e.stage==="budget")
      }}:{}),
      tag:ranked && g.scenario.ranked?.versionKey==="msgs-1990-classic" && first?.kind==="pilot" && first.stage==="jushou"?"jushou":
          ranked && g.scenario.ranked?.versionKey==="msgs-3004-classic" && first?.kind==="sun" ?
        (first.choice==="patient"?"spSunAid":"spSunLoss"):chenPay?"chenPay":chenTarget?"chenTarget":chenRetrial?"chenRetrial":chenFaen?"chenFaen":caoXiuTag?caoXiuTag:sunLiuTag?sunLiuTag:ranked && g.scenario.ranked?.versionKey==="msgs-2846-classic" && first?.kind==="jingce"?"jingce2846":xiTag?xiTag:duTag?duTag:zhongTag?zhongTag:dengTag?dengTag:maoTag?maoTag:xunTag?xunTag:ranked && g.scenario.ranked?.versionKey==="msgs-1065-classic" && first?.kind==="h4" && first.stage==="assault"?"h4Assault":
        ranked && g.scenario.ranked?.versionKey==="msgs-2048-classic" && first?.kind==="h4"?
        first.stage==="envy"?"h4Envy":first.stage==="giftMenu"&&first.given===-1?"h4Draw":first.stage==="gift"?"h4Gift"+first.given:"":
        first?.kind==="deng" && first.stage==="reveal"?"dengOffer":
        first?.kind==="deng" && first.stage==="give"?"dengGive":mounted?mounted:death?(death.paid?"pangReply":death.target==null?"pangPay":"pangAim"):
        q?.kind==="pick" && q.options[0]?.steps[0]?.kind==="raidPay"?"raidPay":
        q?.kind==="pick" && q.options[0]?.steps[0]?.kind==="raidAim"?"raidAim":
        first?.kind==="guo" && first.stage==="view"?"guoView":
        g.guo?.bique?(g.guo.bique.names===undefined?"guoGift":"guoRefill"):
        g.guo?.use?"guoUse":returns.length?"guoReturn":
        q?.kind==="pick" && q.options[0]?.steps[0]?.kind==="loyalty"?"loyalty":
        q?.kind==="pick" && q.options[0]?.steps[0]?.kind==="pilot"?q.options[0].steps[0].stage:"",
      shown:(g.commandHero?.shown?.card??-1)+1,
      spent:g.players.some(p=>p.general?.versionKey==="msgs-3670-classic" && p.spent?.includes("msgs-3670-classic/sk-3676")),
      blocked:g.commandHero?.restricted===g.turn.number,
      range:g.raid?.reduction??0,cost:g.raid?.cost??[],raidCard:(g.raid?.card??-1)+1,
      hit:g.raid?.hit??0,settled:g.raid?.settled??false,
      added:g.raid?.added.map(encodeAim)??[],candidates:g.raid?.choices.map(encodeAim)??[],
      extra:g.loyalty?.window.quota??0,boost:g.loyalty?.window.boost??false,
      banned:g.loyalty?.ban.cards??[],...receiptCards(g),
      ...(xiRanked?{xiAudit:{
        xiSeq:g.sequence,
        xiHealth:g.events.flatMap(e=>e.type==="damage"||e.type==="heal"?[{seq:e.seq,turn:e.turn,actor:e.actor,
          kind:e.type==="damage"?0:2,amount:e.amount,...(e.type==="damage"?{source:e.source,nature:e.nature}:{nature:""})}]:[]),
        xiJudged:g.events.flatMap(e=>e.type==="judge"&&g.players[e.actor].general?.versionKey==="msgs-3956-classic"?[{seq:e.seq,card:e.card}]:e.type==="judgement"&&e.revealed!==null&&g.players[e.actor].general?.versionKey==="msgs-3956-classic"?[{seq:e.seq,card:e.revealed}]:[]),
        xiPending:g.stack.flatMap(e=>e.kind==="xy"&&e.stage==="mirror"?[e.event.seq]:[]),
        xiOffers:[...g.stack.flatMap(e=>e.kind==="xy"&&e.stage==="askPlan"?[e.event.seq]:[]),
          ...(xiStage?.stage==="judge"?[xiStage.event.seq]:[])],
        xiMirrored:g.xiMirrorReceipts??[],
        ...(g.xi3956?{xiTarget:g.xi3956.target,...(g.xi3956.plan?{xiPlan:g.xi3956.plan}:{})}:{}),
        ...(xiStage?.stage==="judge"?{xiJudgeSeq:xiStage.event.seq}:{}),
        ...(xiStage?.stage==="envy"?{xiJudgeCard:xiStage.card}:{})}}:{}),
      ...(duRanked && g.duReward?{duOwner:g.duReward.owner,duHolder:g.duReward.holder,duCards:g.duReward.cards.slice()}:{}),
      ...(duHit && duHit.source!=null?{duSource:duHit.source,duTarget:duHit.target,duAmount:duHit.damage,
        duSlash:!!duHit.slash,...(duHit.card===undefined?{}:{duCard:duHit.card})}:{}),
      ...(zhongDamage?.type==="damage" && zhongRanked && (zhongRanked.stage==="drawOne" || zhongRanked.stage==="store")?{
        zhongHit:zhongHit!,zhongPoint:zhongRanked.point,zhongAmount:zhongDamage.amount}:{}),
      ...(mao?{maoSuits:mao.suits.map(s=>["♠","♥","♣","♦"].indexOf(s))}:{}),
      ...(dengReturn && first?.kind==="deng" && first.stage==="return"?{
        dengTarget:dengReturn.target,dengSelected:first.ids.slice(0,-1),dengCount:dengReturn.count}:{}),
      ...(xunTarget===undefined?{}:{xunTarget:[xunTarget]}),
      ...(xunTag==="h4XunSecond"&&xun?.stage==="duel"&&xun.card!==undefined?{xunCard:[xun.card]}:{}),
    },
    rongBranch:g.rongResult?.branch??"",rongTarget:g.rongResult?.target??0,
    atlasRank:g.atlasRank??0,atlasWine:g.turn.atlasWine??0,borrowUse:q?.kind==="borrow",
    book:g.rules.rules, ruleMarks:g.ruleMarks, journal:g.journal,
    revision:g.revision, turn:g.turn.number, phase:phases.indexOf(g.turn.phase), owner:g.turn.seat,
    first:g.first, result:ranked?(g.result===null?0:g.result==="draw"?1:2+Number(g.result)):result, prompt:q ? promptCode[q.kind] : 0, actor:q?.actor ?? (ranked?people.length:0), count,
    aidedTarget:q?.kind==="assist" && q.request.kind==="lordAttack"?q.request.target:0,
    demand, patient:q?.kind === "rescue" ? q.target : 0, flags:g.turn.flags, callAllowed, slashReply, followUps,
    pool:g.draft?.pool.map(row=>row.map(h=>h.versionKey??h.name)) ?? [],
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
  if(via!==undefined && via!=="msgs-2468-classic/sk-2469")throw Error("Unknown conversion source");
  return {
    name:a.type === "activate" ? a.name : a.type === "play" || a.type === "respond" ? a.as ?? "" : "",
    stamp:a.at, actor:a.actor, kind:actionCode[a.type], choice:a.type === "choose" ? a.index : via ? 2469 : 0,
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
const kejiOwners = new Set<string>(roster.filter(h=>h.skills.some(name=>name === "克己")).map(h=>h.name));
const canSkip = (s:Frame) => kejiOwners.has(s.people[s.actor]?.general) && !s.flags.includes("usedAttack");
export function checkOpening(s: Frame) {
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
  const hp=Math.max(0,p?.hp??0)+(p?.general==="msgs-263-classic"?p.fields.length:p?.general==="msgs-2762-classic"?p.cap:0);
  const limit=listens(s.book,"@handLimit") ? statQuery(s.book,rulesView(s),"@handLimit",s.actor,hp) : hp;
  return hasHandRules(s.book) || s.flags.some(f=>f.startsWith("andong/") || f.startsWith("msgs-4084-classic/sk-4086/"))?paymentSet(s,limit).allowance:limit;
}
function paymentSet(s:Frame,limit:number){
  const family=["基本","锦囊","延时","装备"] as const;
  const hand=s.people[s.actor]?.hand??[];
  if(s.flags.some(f=>f.startsWith("andong/") || f.startsWith("msgs-4084-classic/sk-4086/"))){
    const andong=s.flags.includes("andong/"+s.actor);
    const count=andong?hand.filter(i=>catalog[i][2]===1).length:0;
    const choices=hand.filter(i=>!(andong && catalog[i][2]===1) &&
      !s.flags.includes("msgs-4084-classic/sk-4086/"+s.turn+"/"+s.actor+"/"+["basic","trick","trick","equipment"][catalog[i][1]]));
    return {choices,allowance:Math.max(limit+count,hand.length-choices.length)};
  }
  return discardPlan(s.book,rulesView(s),s.actor,hand,limit,
    id=>({name:catalog[id][0],family:family[catalog[id][1]]}));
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
    requireRule(s.pool.length === s.people.length && s.pool.every(row => row.length === 3) &&
      unique(pool) && pool.every(n => n && heroes.has(n)) && s.revision < s.people.length &&
      s.count === 3 && s.actor === (s.first+s.revision)%s.people.length &&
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
    add(p.hand); add(p.fields); add(p.equipment); add(p.storage); add(p.delays);
    requireRule(p.delays.length === p.delayKinds.length && p.delayKinds.every(natural) && unique(p.delayKinds),"delays");
    requireRule(p.slots.length === p.equipment.length && unique(p.slots) && p.slots.every((slot,i) =>
      slot && slot === catalog[p.equipment[i]][4]) && p.treasure === p.slots.includes("treasure"),"equipment slots");
    requireRule(p.delays.every((id,i)=>legalDelay(s.receipts,id,p.delayKinds[i],catalog[id][0],catalog[id][2]===3)),"delay type");
    requireRule(heroes.get(p.general) === p.base,"unknown general or base HP");
    const owned = p.hand.length + p.equipment.length + p.storage.length + p.delays.length + p.fields.length;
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
    mark(p.fields,attached(i)); mark(p.hand,hand(i)); mark(p.equipment,gear(i)); mark(p.storage,stored(i)); mark(p.delays,delay(i));
  });
  return board;
}

const category = (z: number) => z < 3 ? z : z>=43 ? 7 : 3 + (z-3)%4;
function permitsPile(s:Frame,z:number,id:number) {
  const p=s.people[z-43];
  return p && (["msgs-263-classic","msgs-3990-classic","msgs-3998-classic"].includes(p.general) ||
    p.general!=="msgs-3776-classic" && catalog[id][2]===1 && s.people.some(t=>t.general==="msgs-3776-classic"));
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
  const claims=next.transfers.filter(m=>m.src===trash && category(m.dst)===3);
  if(claims.length && before.pilot.tag==="guoReturn"){
    requireRule(before.people[before.actor].general==="msgs-17464-classic" && before.phase===5 &&
      before.prompt===2 && c.kind===0 && before.count===before.pilot.returns.length+1 &&
      next.transfers.length===1 && claims[0].id===before.pilot.returns[c.choice] &&
      claims[0].dst===hand(before.owner),"invalid Zhongchun receipt");
  }else if(claims.length){
    const others=before.people.map((_,i)=>i).filter(i=>i!==before.owner &&
      before.people[i].life===0 && !before.pilot.aims.includes(i));
    const recipient=c.choice && c.choice%2===0?others[c.choice/2-1]:before.owner;
    requireRule(recipient!=null && c.choice+1<before.count && claims.every(m=>m.dst===hand(recipient)) &&
    before.pilot.tag==="loyalty" && before.people[before.actor].general==="msgs-2973-classic" &&
    before.actor===before.owner && before.phase===3 && before.prompt===2 && c.kind===0 &&
    sameList(claims.map(m=>m.id),before.pilot.dodges) &&
    next.transfers.every(m=>m.src!==deck && m.dst!==deck),"move "+claims[0].id+" from "+claims[0].src+" to "+claims[0].dst+" (unverified response recovery)");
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
function dengClose(s:Frame,t:Frame,c:Command){
  const p=s.people[s.owner],q=t.people[s.owner];
  const seats=s.people.flatMap((r,i)=>i!==s.owner && r.life===0 && (r.hand.length || r.equipment.length)?[i]:[]);
  const eligible=p?.general==="msgs-2797-classic" && p.hand.length>=2 && seats.length>0;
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
  const owed=Math.max(0,cards.length-p.hp);
  requireRule((next!=="dengOffer" || t.turn>s.turn) && next!=="dengGive" && (owed?
    t.turn===s.turn && t.actor===s.owner && t.phase===4 && t.prompt===4 && t.count===owed &&
    q.hp===p.hp && sameList(q.hand,cards):t.turn>s.turn || t.turn===s.turn && t.phase>4),"Deng mandatory discard");
}

// OpenSha.Closing. No extra play step is allowed once the player ends play.
// 克己 is a tagged choice so translated menu text never controls this gate.
function closePhase(s: Frame,t: Frame,c: Command) {
  if (s.turn === t.turn && (s.flags.includes("usedAttack") || (c.kind === 2 && cardTag(c) === 1))) {
    requireRule(t.flags.includes("usedAttack"),"forgotten attack before 克己");
  }
  const owner=s.people[s.owner];
  if(s.pilot.tag==="dengOffer" || s.pilot.tag==="dengGive" ||
     c.kind===4 && owner.general==="msgs-2797-classic" && owner.hand.length>=2 &&
     s.people.some((p,i)=>i!==s.owner && p.life===0 && (p.hand.length || p.equipment.length))){
    return dengClose(s,t,c);
  }
  // A skipped play phase has no end command. It still enters discard,
  // without bypassing the preceding seat's own mandatory countdown.
  if(t.pilot.tag==="dengOffer"){
    const p=t.people[t.owner];
    requireRule((s.turn<t.turn || s.phase<3) && t.phase===4 && t.prompt===2 && t.actor===t.owner &&
      p.general==="msgs-2797-classic" && p.hand.length>=2 && t.count>1,"Deng skipped play");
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

export function certify(before: Frame, next: Frame, c: Command) {
  requireRule(sameData(before.book,next.book),"changed rule pack");
  const paid=(c.kind===2 || c.kind===6) && c.choice===2469;
  const uses=before.pilot.yizan+Number(paid);
  const wake=uses>=3 && next.people[next.owner]?.general==="msgs-2468-classic" &&
    next.ticks.some(t=>t.kind===2 && t.value===0);
  requireRule(next.pilot.yizan===uses && next.pilot.longyuan===(before.pilot.longyuan || wake),"翊赞/龙渊 ledger");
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
  else if (c.kind === 2 && k === 3 && !(before.usage.drank && atlasMultiple(before,before.people[c.actor],c.costs))) debits = [0];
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
    requireRule(p.awakened ? q.awakened && q.general==="msgs-263-classic" :
      !q.awakened || (q.general==="msgs-263-classic" && p.general===q.general &&
        p.fields.length>=3 && q.changes.some(d=>d.kind===3 && d.amount===1)),"awakening");
    let current: Vitals = p;
    if (dealing) {
      requireRule(p.life === 0 && (q.base === 3 || q.base === 4),"draft health");
      const cap = q.base + rule("lordBonus",q.role,before.people.length);
      current = {cap,hp:cap,life:0};
    }
    const add=p.aiding && c.kind===0 && c.choice===0 && !p.patients.includes(before.owner) &&
      next.transfers.some(m=>m.src===deck && m.dst===hand(before.owner));
    requireRule(sameList(q.patients,add?[...p.patients,before.owner]:p.patients) &&
      [p,q].every(r=>r.general==="msgs-3004-classic" || (!r.returned && !r.aiding && !r.patients.length)) &&
      (!p.returned || q.returned),"Sun beneficiaries");
    if(q.aiding)requireRule(!q.returned && next.prompt===2 && next.actor===i && next.phase===3 &&
      next.people[next.owner].changes.some(d=>d.kind===2),"Sun recovery");
    let grant=!p.returned && q.returned;
    if(grant)requireRule(p.general===q.general && p.life===0 && next.owner===i &&
      next.ticks.some(t=>t.kind===2 && t.value===0) && q.changes.some(d=>d.kind===2 && d.amount===1) &&
      p.patients.some(j=>before.people[j].life===0 && before.people[j].hp<before.people[j].cap),"Sun awakening");
    for (const d of q.changes){current=trialVitals(current,d,grant);if(d.kind===5)grant=false;}
    requireRule(!grant,"missing growth");
    requireRule(current.hp === q.hp && current.cap === q.cap && current.life === q.life,"health ledger");
  }
  checkFrame(next);
  const inUse=beginUse(before.receipts,c);
  if(inUse.length || next.receipts.length)requireRule(sameData(carried(inUse,next.transfers),next.receipts),"conversion receipt");
  requireRule(statusMatches(before,next,inUse),"status ledger");
  requireRule(scheduled(before,next),"phase or turn ledger");
  checkTransfers(before,next,c);
}
