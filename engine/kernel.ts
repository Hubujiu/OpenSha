import {spCombinedIdentity} from "./abilities/yongdi-binding.ts";
import {zhenlueProjection} from "./abilities/zhenlue-native.ts";
import {zhenFields,zhenlueMatches,zhenOpening} from "./abilities/zhenlue-check.ts";
import {jianshuProjection} from "./abilities/jianshu-native.ts";
import {jianshuFields,jianshuMatches,jianshuOpening} from "./abilities/jianshu-check.ts";
import {yongdiProjection} from "./abilities/yongdi-native.ts";
import {baiyiProjection,baiyiKey} from "./abilities/baiyi.ts";
import {seatAt,seating,validSeatRing,sameSeatRing,staticSeatRing,swapRing} from "./seat-ring.ts";
import {jinglueProjection} from "./abilities/jinglue.ts";
import {wuYi,benxiFlag} from "./abilities/h110-cohort-binding.ts";
import {qingView} from "./abilities/qing-closing.ts";
import {mouCaoMatches} from "./abilities/h4b-mou-cao-check.ts";
import {zhenMatches} from "./abilities/h4b-zhen-check.ts";
import {chunMatches} from "./abilities/h4b-chun-check.ts";
import {haoMatches} from "./abilities/h4b-hao-check.ts";
import {xiaMatches} from "./abilities/h4b-xia-check.ts";
import {louMatches} from "./abilities/lou-check.ts";
import {encodeAim} from "./abilities/raid-window.ts";
import {receiptCards} from "./abilities/loyalty-window.ts";
import { beginUse, carried, legalDelay, recognized } from "./conversions.ts";
import { discardPlan,hasHandRules } from "./ruleset/permissions.ts";
import { statQuery, listens, activeEvent, activeName, canInvoke } from "./ruleset/core.ts";
import { statusMatches } from "./status.ts";
import { actionCode, lifeCode, promptCode, results, roleCode } from "./codes.ts";
import { catalog, phases, pilotRoster, trialRoster, roster, basePack } from "./generated.ts";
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
      cardTag(command(e.action))===1 || e.kind === "launch" && e.use.actor === g.turn.seat || e.kind==="chun"&&e.stage==="slash"&&e.actor===g.turn.seat || e.kind==="xia"&&e.stage==="slash"&&e.actor===g.turn.seat ||
      e.kind==="cao" && e.stage==="slash" && e.actor===g.turn.seat ||
      e.kind==="cai" && e.stage==="commit" && e.action.type==="play" &&
        e.action.actor===g.turn.seat && ["杀","火杀","雷杀"].includes(e.action.as??"")) ? [i] : []) : [];
  const people = g.players.map((p,i) => {
    requireRule(p.seat === i && p.role != null, "seat index or identity");
    const pending = (q?.kind === "rescue" && q.target === i) ||
      g.stack.some(e => e.kind === "rescue" && e.target === i);
    return {
      general:p.general?.versionKey ?? p.general?.name ?? "", slots:Object.keys(p.equipment),
      role:roleCode[p.role], hp:p.hp, cap:p.maxHp, life:lifeCode[p.life],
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
  const supply=first?.kind==="han"&&first.stage==="supply"?first.card:undefined;
  const returns=first?.kind==="guo" && first.stage==="return" && q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.card!):[];
  return {
    ...(g.seatRing?{seatRing:[...g.seatRing]}:{}),
    qing:qingView(g),
    pilot:{
      ...jinglueProjection(g),
      ...baiyiProjection(g),
      ...yongdiProjection(g),
      ...jianshuProjection(g),
      ...zhenlueProjection(g),
      ...(g.scenario.id===spCombinedIdentity?{spCombined:true}:{}),
      mouReady:g.players.some(p=>p.general?.versionKey==="msgs-4647-classic"&&p.mouMarks!==undefined),
      mouMarks:g.players.find(p=>p.general?.versionKey==="msgs-4647-classic")?.mouMarks??0,
      mouGuardRound:g.players.find(p=>p.general?.versionKey==="msgs-4647-classic")?.mouGuardRound??0,
      mouTickets:g.mouTickets??[],mouCreated:g.mouCreated??[],mouConsumed:g.mouConsumed??[],mouDamage:g.mouDamage??[],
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
      haoOrders:g.players.find(p=>p.general?.versionKey==="msgs-2611-classic")?.haoOrders??[],
      haoReceipts:g.haoReceipts??[],
      haoCost:first?.kind==="hao"&&first.stage==="pay"?first.count:0,
      haoPicked:first?.kind==="hao"&&first.stage==="pay"?first.selected.slice(0,-1):[],
      louSpent:g.players.some(p=>p.general?.versionKey==="msgs-14393-classic"&&p.spent?.includes("msgs-14393-classic/sk-14394")),
      louPending:g.lou14393??[],louMenu:first?.kind==="lou"&&q?.kind==="pick"?q.options.flatMap(o=>{const e=o.steps[0];return e?.kind==="lou"?[e.id]:[]}):[],
      louResponse:g.players.some(p=>p.general?.versionKey==="msgs-14393-classic")&&(q?.kind==="evade"||q?.kind==="counter"||q?.kind==="borrow"||q?.kind==="rescue"),
      xiaMask:g.xia?.mask??0,xiaNext:g.xia?.next??0,xiaPrev:(g.xia?.previous??-1)+1,
      xiaHarm:g.turn.xiaHarm??0,xiaHits:g.xiaHits??[],
      xiaSkips:g.xia?g.turn.skipped.map(p=>phases.indexOf(p)):[],
      xiaMenus:first?.kind==="xia"&&q?.kind==="pick"?q.options.flatMap(o=>{const e=o.steps[0];return e?.kind==="xia"&&e.stage==="plan"?[e.mask]:e?.kind==="xia"&&e.stage==="slash"?[e.target*3+e.face]:[]}):[],
      yizan:g.h108c?.uses??0,longyuan:g.h108c?.awake??false,
      returns:g.guo?.use?[g.guo.use.card]:returns,
      pangCost:death?.target==null?0:death.cost+1,
      supplyCard:supply===undefined?0:supply+1,
      supplyTargets:supply!==undefined&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
      hanSupplies:g.hanSupplies??[],
      tag:supply!==undefined?"shenduan":first?.kind==="h4a" && first.stage==="reply" && g.manDecision?.skill==="msgs-3300-classic/sk-3301"?"manJunReply":
        first?.kind==="xia"?(first.stage==="plan"?"xiaPlan":first.stage==="slash"?"xiaSlash":"xiaRecover"):
        first?.kind==="mouCao"?"mou-"+first.stage:
        first?.kind==="zhen"?(first.stage==="choose"?"zhenChoose":"zhenShow"):
        first?.kind==="chun"?(first.stage==="pay"?"chunPay":"chunSlash"):
        first?.kind==="hao"?(first.stage==="choose"?"haoChoose":"haoPay"):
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
    },
    rongBranch:g.rongResult?.branch??"",rongTarget:g.rongResult?.target??0,
    atlasRank:g.atlasRank??0,atlasWine:g.turn.atlasWine??0,borrowUse:q?.kind==="borrow",
    book:g.rules.rules, ruleMarks:g.ruleMarks, journal:g.journal,
    revision:g.revision, turn:g.turn.number, phase:phases.indexOf(g.turn.phase), owner:g.turn.seat,
    first:g.first, result, prompt:q ? promptCode[q.kind] : 0, actor:q?.actor ?? 0, count,
    aidedTarget:q?.kind==="assist" && q.request.kind==="lordAttack"?q.request.target:0,
    demand, patient:q?.kind === "rescue" ? q.target : 0, flags:[...g.turn.flags,...(g.players[g.turn.seat].general?.versionKey==="msgs-14393-classic"?(g.players[g.turn.seat].spent??[]).filter(f=>f==="msgs-14393-classic/sk-14394"):[])], callAllowed, slashReply, followUps,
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
const heroes = new Map<string,number>([...roster,...pilotRoster,...trialRoster].map(h=>[h.name,h.hp]));
heroes.set("",0);
const kejiOwners = new Set<string>(roster.filter(h=>h.skills.some(name=>name === "克己")).map(h=>h.name));
const canSkip = (s:Frame) => kejiOwners.has(s.people[s.actor]?.general) && !s.flags.includes("usedAttack");
export function checkOpening(s: Frame) {
  requireRule(zhenOpening(s),"invalid isolated ZhenLue opening");
  requireRule(jianshuOpening(s),"invalid isolated Jianshu opening");
  if(s.pilot.yongdi)requireRule(s.people.length===5&&!s.seatRing&&!s.pilot.jinglue&&sameData(s.book,basePack.rules)&&s.pool.flat().every(n=>n==="msgs-1190-classic"||roster.some(h=>h.name===n))&&!s.pilot.yongdi.grant.length&&!s.pilot.yongdi.menu.length,"invalid isolated Yongdi opening");
  if(s.pilot.baiyi)requireRule(s.people.length===5&&!!s.seatRing&&sameSeatRing(s.seatRing,seating(5))&&s.pilot.jinglue?.selfTrial===true&&s.pool.flat().every(n=>n==="msgs-2211-classic"||roster.some(h=>h.name===n))&&sameData(s.book,basePack.rules),"invalid isolated Baiyi opening");
  if(s.seatRing&&!sameSeatRing(s.seatRing,seating(s.people.length)))requireRule(s.people.length===5&&sameSeatRing(s.seatRing,staticSeatRing)&&s.pool.flat().every(n=>roster.some(h=>h.name===n))&&sameData(s.book,basePack.rules)&&!s.pilot.jinglue?.selfTrial,"invalid static seat-ring trial scope");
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
  const hp=Math.max(0,p?.hp??0)+(p?.general==="msgs-263-classic"?p.fields.length:p?.general==="msgs-2762-classic"?p.cap:0)+(p?.general==="msgs-14393-classic"&&s.actor===s.owner?s.flags.filter(f=>f==="guansha/14393").length:0);
  const limit=listens(s.book,"@handLimit") ? statQuery(s.book,rulesView(s),"@handLimit",s.actor,hp) : hp;
  return (p?.general==="msgs-12405-classic"&&s.actor===s.owner) || hasHandRules(s.book) || s.flags.some(f=>f.startsWith("andong/") || f.startsWith("msgs-4084-classic/sk-4086/"))?paymentSet(s,limit).allowance:limit;
}
function paymentSet(s:Frame,limit:number){
  const family=["基本","锦囊","延时","装备"] as const;
  const hand=s.people[s.actor]?.hand??[];
  if(s.people[s.actor]?.general==="msgs-12405-classic"&&s.actor===s.owner){
    const exempt=hand.filter(id=>s.pilot.zhenExempt.includes(id));
    return {choices:hand.filter(id=>!exempt.includes(id)),allowance:limit+exempt.length};
  }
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
const emptyJinglue={selfTrial:false,mark:[] as number[],visited:[] as number[],stage:"",target:0,menu:[] as number[]};
const jinglueName="msgs-2211-classic",jinglueSkill=jinglueName+"/sk-2245";
const jinglueView=(s:Frame)=>s.pilot.jinglue??emptyJinglue;
function jinglueTargets(s:Frame){return s.people.flatMap((p,i)=>(i!==s.actor||jinglueView(s).selfTrial===true)&&p.life===0&&p.hand.length?[i]:[]);}
function jinglueLive(s:Frame,i:number){return s.people[i]?.general===jinglueName&&s.people[i].life===0;}
function jinglueFields(s:Frame){
 const j=jinglueView(s);
 if(!s.pilot.jinglue)return true;
 if(!Array.isArray(j.mark)||!Array.isArray(j.visited)||!Array.isArray(j.menu)||!j.visited.every(i=>natural(i)&&i<s.people.length)||!unique(j.visited))return false;
 const o=s.people.findIndex(p=>p.general===jinglueName);
 if(o<0&&(j.visited.length||j.mark.length||j.stage))return false;
 if(j.mark.length){
  const [a,b,id,at]=j.mark,p=s.people[b];
  if(j.mark.length!==4||!j.mark.every(natural)||a===b&&j.selfTrial!==true||!jinglueLive(s,a)||!p||p.life===2||at>s.revision||
     !j.visited.includes(b)||![...p.hand,...p.equipment,...p.delays,...s.resolving].includes(id))return false;
 }
 if(j.stage==="")return !j.target&&!j.menu.length;
 if(j.mark.length||s.prompt!==2||s.phase!==3||s.owner!==s.actor||!jinglueLive(s,s.actor)||s.flags.includes(jinglueSkill)||s.count!==j.menu.length+1)return false;
 if(j.stage==="target")return !j.target&&j.menu.length>0&&sameList(j.menu,jinglueTargets(s));
 if(j.stage==="card")return natural(j.target)&&j.target>0&&jinglueTargets(s).includes(j.target-1)&&sameList(j.menu,s.people[j.target-1].hand);
 return false;
}
function jinglueClaim(s:Frame,t:Frame){const [o,b,id]=jinglueView(s).mark;
 const xs=t.transfers.filter(m=>m.src===trash&&category(m.dst)===3);
 return jinglueView(s).mark.length===4&&jinglueLive(s,o)&&(o!==b||jinglueView(s).selfTrial===true)&&xs.length===1&&xs[0].id===id&&xs[0].dst===hand(o)&&!xs[0].bottom&&
 !jinglueView(t).mark.length&&t.transfers.some(m=>m.id===id&&m.dst===trash);
}
function jinglueMatches(s:Frame,t:Frame,c:Command){
 const a=jinglueView(s),b=jinglueView(t);
 if(!jinglueFields(s)||!jinglueFields(t))return false;
 if(!s.pilot.jinglue&&!t.pilot.jinglue)return true;
 if(!s.pilot.jinglue||!t.pilot.jinglue||!!a.selfTrial!==!!b.selfTrial)return false;
 if(s.turn===t.turn&&s.flags.includes(jinglueSkill)&&!t.flags.includes(jinglueSkill))return false;
 const open=c.kind===1&&c.name===jinglueSkill;
 if(open)return !a.stage&&!a.mark.length&&b.stage==="target"&&sameList(a.visited,b.visited)&&!t.transfers.length;
 if(a.stage==="target"&&c.kind===0&&c.choice<a.menu.length)return b.stage==="card"&&b.target===a.menu[c.choice]+1&&sameList(a.visited,b.visited)&&!t.transfers.length;
 if(a.stage==="card"&&c.kind===0&&c.choice<a.menu.length){
  const holder=a.target-1,id=a.menu[c.choice],visited=a.visited.includes(holder)?a.visited:[...a.visited,holder];
  return !b.stage&&sameList(b.mark,[s.actor,holder,id,t.revision])&&sameList(b.visited,visited)&&t.flags.includes(jinglueSkill)&&!t.transfers.length;
 }
 if(b.stage||!sameList(a.visited,b.visited))return false;
 if(!a.mark.length)return !b.mark.length;
 const [owner,holder,id]=a.mark, moves=t.transfers.filter(m=>m.id===id);
 const disposed=moves.some(m=>m.dst===trash||![table,hand(holder),gear(holder),delay(holder)].includes(m.dst));
 const trueDirectUse=c.actor===holder&&c.costs.includes(id)&&(c.kind===2||c.kind===6&&(s.demand===3||s.demand===4||s.borrowUse));
 if(b.mark.length)return sameList(a.mark,b.mark)&&!disposed&&!trueDirectUse;
 if(t.result||!jinglueLive(t,owner))return true;
 if(!moves.length)return a.selfTrial===true&&owner===holder&&s.owner===holder&&t.turn>s.turn&&s.people[owner].hand.includes(id)&&t.people[owner].hand.includes(id);
 if(trueDirectUse&&jinglueClaim(s,t))return false;
 return true;
}

function baiyiTargets(s:Frame,first?:number){return s.people.flatMap((p,i)=>p.life===0&&i!==s.actor&&i!==s.first&&i!==first?[i]:[]);}
function baiyiFields(s:Frame){
 const b=s.pilot.baiyi,ring=s.seatRing;
 if(!b)return ring===undefined||Array.isArray(ring)&&validSeatRing(s.people.length,ring)&&(sameSeatRing(ring,staticSeatRing)||sameSeatRing(ring,seating(s.people.length)));
 if(!ring||!Array.isArray(ring)||s.people.length!==5||!validSeatRing(5,ring)||ring[s.first]!==s.first||s.pilot.jinglue?.selfTrial!==true)return false;
 if(typeof b.spent!=="boolean"||!Array.isArray(b.menu))return false;
 if(ring.filter((i,j)=>i!==j).length!==(b.spent?2:0))return false;
 if(b.spent&&!s.people.some(p=>p.general===jinglueName))return false;
 if(b.stage==="")return b.first===0&&!b.menu.length;
 const p=s.people[s.actor];
 if(b.spent||s.prompt!==2||s.phase!==3||s.actor!==s.owner||!jinglueLive(s,s.actor)||!(p.hp<p.cap)||s.count!==b.menu.length+1)return false;
 if(b.stage==="first")return b.first===0&&b.menu.length>=2&&sameList(b.menu,baiyiTargets(s));
 if(b.stage==="second")return b.first>0&&baiyiTargets(s).includes(b.first-1)&&b.menu.length>0&&sameList(b.menu,baiyiTargets(s,b.first-1));
 return false;
}
function baiyiMatches(s:Frame,t:Frame,c:Command){
 const a=s.pilot.baiyi,b=t.pilot.baiyi;
 const stable=s.seatRing===undefined?t.seatRing===undefined:t.seatRing!==undefined&&sameSeatRing(s.seatRing,t.seatRing);
 if(!a&&!b)return stable&&!t.ticks.some(x=>x.kind===5);
 if(!a||!b||!baiyiFields(s)||!baiyiFields(t))return false;
 if(stable?a.spent!==b.spent:a.spent||!b.spent)return false;
 const quiet=t.turn===s.turn&&t.owner===s.owner&&t.actor===s.actor&&t.phase===s.phase&&t.round===s.round&&t.anchor===s.anchor&&
    !t.transfers.length&&sameData(t.people,s.people.map(p=>({...p,changes:[],edits:[]})));
 const menu=quiet&&!t.ticks.length&&stable&&a.spent===b.spent;
 if(c.kind===1&&c.name===baiyiKey)return menu&&!a.spent&&!a.stage&&b.stage==="first";
 if(a.stage==="first"&&c.kind===0)return menu&&(c.choice===a.menu.length?!b.stage&&t.prompt===3:b.stage==="second"&&b.first===a.menu[c.choice]+1);
 if(a.stage==="second"&&c.kind===0){
  if(c.choice===a.menu.length)return menu&&!b.stage&&t.prompt===3;
  return quiet&&!a.spent&&b.spent&&!b.stage&&t.prompt===3&&!!s.seatRing&&!!t.seatRing&&
    sameSeatRing(t.seatRing,swapRing(s.seatRing,a.first-1,a.menu[c.choice]))&&
    sameData(t.ticks,[{kind:5,value:(a.first-1)*16+a.menu[c.choice]}]);
 }
 return stable&&!t.ticks.some(x=>x.kind===5)&&!b.stage&&a.spent===b.spent;
}
const yongdiSource="msgs-1190-classic";
function yongdiFields(s:Frame){
 const y=s.pilot.yongdi,hasSource=s.people.some(p=>p.general===yongdiSource)||s.pool.flat().includes(yongdiSource);
 if(!y)return !hasSource||!!s.pilot.jianshu||!!s.pilot.zhenlue;
 if(s.people.length!==5||s.seatRing||s.pilot.jinglue||!Array.isArray(y.grant)||!Array.isArray(y.menu))return false;
 if(y.grant.length){
  const [issuer,recipient,at]=y.grant,a=s.people[issuer],b=s.people[recipient];
  return y.grant.length===3&&y.grant.every(natural)&&issuer!==recipient&&at>0&&at<=s.revision&&
   a?.general===yongdiSource&&b?.general==="曹操"&&b.role!==0&&!y.menu.length;
 }
 if(!y.menu.length)return true;
 const p=s.people[s.actor],t=s.people[y.menu[0]];
 return s.prompt===2&&s.count===2&&y.menu.length===1&&natural(y.menu[0])&&y.menu[0]!==s.actor&&
   p?.general===yongdiSource&&p.life===0&&p.changes.some(d=>d.kind===0&&d.amount>0)&&t?.general==="曹操"&&t.life===0&&t.role!==0;
}
function yongdiMatches(s:Frame,t:Frame,c:Command){
 const a=s.pilot.yongdi,b=t.pilot.yongdi;
 if(!a&&!b)return true;
 if(!a||!b||!yongdiFields(s)||!yongdiFields(t))return false;
 if(a.grant.length)return sameList(a.grant,b.grant);
 if(!b.grant.length)return !(a.menu.length&&c.kind===0&&c.choice===0);
 return a.menu.length===1&&c.kind===0&&c.choice===0&&sameList(b.grant,[s.actor,a.menu[0],t.revision])&&
   t.people[a.menu[0]].changes.filter(d=>d.kind===5&&d.amount===1).length===1;
}
export function checkFrame(s: Frame) {
  requireRule(zhenFields(s),"ZhenLue exact physical origin and counter window sources");
  requireRule(jianshuFields(s),"Jianshu isolated physical receipt");
  requireRule(yongdiFields(s),"Yongdi exact isolated grant projection");
  requireRule(baiyiFields(s),"isolated physical seat ring and Baiyi scope");
  requireRule(jinglueFields(s),"Jinglue private projection shape and ownership");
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
      s.count === 3 && s.actor === seatAt(s.people.length,s.first,s.revision,s.seatRing) &&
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
  return p && (["msgs-1642-classic","msgs-263-classic","msgs-3990-classic","msgs-3998-classic"].includes(p.general) ||
    p.general!=="msgs-3776-classic" && catalog[id][2]===1 && s.people.some(t=>t.general==="msgs-3776-classic"));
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
  return carried(beginUse(s.receipts,c),moves);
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
  }else if(claims.length && before.pilot.jinglue?.mark.length===4){
    requireRule(jinglueClaim(before,next),"unverified Jinglue physical discard recovery");
  }else if(claims.length && before.qing.card){
    requireRule(claims.length===1 && before.qing.eligible && before.people[before.actor]?.general==="msgs-13676-classic" &&
      before.prompt===2 && before.phase===4 && c.kind===0 && c.choice===0 && claims[0].id===before.qing.card-1 &&
      claims[0].dst===hand(before.owner),"Qingjian exact return");
  }else if(claims.length && before.pilot.tag==="guoReturn"){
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
    requireRule(m?.src === deck && m.dst === hand(seatAt(n,before.first,Math.floor(i/4),before.seatRing)),"initial deal");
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
function qFields(s:Frame){
  const q=s.qing,owner=s.people.findIndex(p=>p.general==="msgs-13676-classic"&&p.life===0);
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
function jinglueSelfDiscard(s:Frame,t:Frame,c:Command){
 const j=jinglueView(s),[o,h,id]=j.mark;
 if(j.selfTrial!==true||j.mark.length!==4||o!==h||o!==s.actor||s.prompt!==4||c.kind!==5||c.costs[0]!==id)return false;
 const p=s.people[o],q=t.people[o],moves=t.transfers;
 requireRule(s.owner===o&&s.phase===4&&jinglueLive(s,o)&&!s.qing.eligible&&
 t.turn===s.turn&&t.owner===o&&t.actor===o&&t.phase===4&&t.prompt===4&&t.count===s.count&&p.hp===q.hp&&allowance(s)===allowance(t)&&
 !jinglueView(t).mark.length&&moves.length===2&&sameData(moves,[{id,src:hand(o),dst:trash,bottom:false},{id,src:trash,dst:hand(o),bottom:false}])&&
 sameList(q.hand,[...p.hand.filter(i=>i!==id),id]),"Jinglue self-return spends single physical marked card, then ordinary countdown");
 return true;
}
function closePhase(s: Frame,t: Frame,c: Command) {
  if (s.turn === t.turn && (s.flags.includes("usedAttack") || (c.kind === 2 && cardTag(c) === 1))) {
    requireRule(t.flags.includes("usedAttack"),"forgotten attack before 克己");
  }
  if(qClose(s,t,c))return;
  if(jinglueSelfDiscard(s,t,c))return;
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

function benxiLedger(before:Frame,next:Frame,c:Command){
  const old=before.flags.filter(f=>f===benxiFlag).length,now=next.flags.filter(f=>f===benxiFlag).length;
  if(before.turn!==next.turn || next.people[next.owner]?.general!==wuYi)return now===0;
  const used=c.actor===before.owner && (c.kind===2 || c.kind===6 && (before.demand===4||before.demand===3||before.borrowUse) ||
    c.kind===0 && before.followUps.includes(c.choice));
  return now===old+Number(used);
}
export function certify(before: Frame, next: Frame, c: Command) {
  requireRule(zhenlueMatches(before,next,c),"ZhenLue actual played or responded card provenance");
  requireRule(jianshuMatches(before,next,c),"Jianshu exact gift, private comparison and physical penalties");
  requireRule(yongdiMatches(before,next,c),"Yongdi actual damaged-source menu and append-only lord-skill grant");
  requireRule(baiyiMatches(before,next,c),"Baiyi exact menu, one permitted physical swap or unchanged seat ring");
  requireRule(jinglueMatches(before,next,c),"Jinglue exact menu and physical marker lifecycle");
  requireRule(benxiLedger(before,next,c),"H110 Benxi use ledger");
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
    const grownByYongdi=before.pilot.yongdi?.grant.length===0&&next.pilot.yongdi?.grant[1]===i;
    requireRule(!grant||!grownByYongdi,"multiple growth sources");
    grant ||= grownByYongdi;
    for (const d of q.changes){current=trialVitals(current,d,grant);if(d.kind===5)grant=false;}
    requireRule(!grant,"missing growth");
    requireRule(current.hp === q.hp && current.cap === q.cap && current.life === q.life,"health ledger");
  }
  checkFrame(next);
  requireRule(supplyTargetsMatch(before,next,c),"Han supply exact pending target");
  const inUse=beginUse(before.receipts,c);
  if(inUse.length || next.receipts.length || supplyUse(before,c,next.transfers))requireRule(sameData(receiptsAfter(before,c,next.transfers),next.receipts),"conversion receipt");
  requireRule(statusMatches(before,next,inUse,c),"status ledger");
  if(before.pilot.tag==="jushou"){
    const eligible=before.prompt===2&&before.phase===5&&before.owner===before.actor&&
      before.count===2&&before.people[before.owner]?.general==="msgs-1990-classic"&&
      before.people[before.owner]?.life===0&&c.kind===0;
    const draws=next.transfers.filter(t=>t.src===deck&&t.dst===hand(before.owner));
    requireRule(eligible&&draws.length===(c.choice===0?Math.min(3,before.draw.length+before.discard.length):0)
      &&(next.turn>before.turn||next.result!==0),"classic Jushou draw or close");
  }
  if(next.pilot.tag==="jushou")requireRule(next.prompt===2&&next.phase===5&&
    next.owner===next.actor&&next.count===2&&next.people[next.owner]?.general==="msgs-1990-classic"&&
    next.people[next.owner]?.life===0,"classic Jushou offer");
  requireRule(mouCaoMatches(before,next,c),"Mou Cao Cao marks, payment and damage tickets");
  requireRule(zhenMatches(before,next,c),"Mou Zhen Ji reveal/exempt ledger");
  requireRule(chunMatches(before,next,c),"classic Cao Chun ledger");
  requireRule(haoMatches(before,next,c),"classic Hao Zhao order ledger");
  requireRule(xiaMatches(before,next,c),"Mou Xiahou Yuan phase/damage ledger");
  requireRule(louMatches(before,next,c),"Lou Gui replacement, physical costs and one repeat ledger");
  requireRule(scheduled(before,next),"phase or turn ledger");
  checkTransfers(before,next,c);
}
