import {tricks} from "./abilities/msgs-2161.ts";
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
import { nextVitals } from "./health.ts";
import type { Vitals } from "./health.ts";

// The projection is shared by the live transaction boundary and the JSON
// files consumed by formal/Main.lean. It contains hidden cards, so it must
// never be passed to a bot, display widget or public match log.
export function project(g: Game) {
  const q = g.prompt;
  const firstB=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
  const xstage=firstB?.kind==="xunyou"?firstB.stage:q?.kind==="pick" && q.title==="智愚 · 弃一张手牌"?"discard":"";
  const second=q?.kind==="pick"?q.options[0]?.steps[1]:undefined;
  const li=firstB?.kind==="logSkill" && firstB.origin?.versionKey==="msgs-2217-classic"?firstB.origin.branchId:
    firstB?.kind==="stars" && firstB.title==="恂恂"?"sort":"";
  const partner=li && q?.kind==="pick"?q.options[0].steps.find(e=>e.kind==="draw" && e.actor!==q.actor):undefined;
  const xiao=second?.kind==="trait" && second.name==="应战" && g.players[q!.actor].general?.versionKey==="msgs-2224-classic";
  const reply=second?.kind==="logSkill" && second.origin?.skillId==="sk-2227";
  const supply=firstB?.kind==="h4b" && firstB.stage==="supply"?firstB.card:undefined;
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
    opt.steps.some(e=>e.kind === "launch" && e.use.actor === g.turn.seat ||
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
  const result = results.findIndex(name => name === g.result);
  const count = q?.kind === "draft" ? g.draft!.pool[q.actor].length :
    q?.kind === "pick" ? q.options.length : q?.kind === "discard" ? q.count : 0;
  return {
    pilot:{
      supplySeats:supply!==undefined && q?.kind==="pick"?q.options.flatMap(o=>{
        const e=o.steps[0];
        return e?.kind==="h4b" && e.stage==="supply"?[e.target]:[];
      }):[],
      xunOptions:xstage && q?.kind==="pick"?q.options.map(o=>{
        const e=o.steps[0];
        if(e?.kind==="discard")return [e.card];
        if(e?.kind!=="xunyou")return [];
        if(e.stage==="face")return [e.index];
        if(e.stage==="zhi")return [(e.source??-1)+1];
        return [tricks.indexOf(e.use.as!),...e.use.target==null?[]:[e.use.target],...e.use.extra??[]];
      }):[],
      hongOptions:firstB?.kind==="hong" && q?.kind==="pick"?q.options.map(o=>{
        const e=o.steps[0];
        return e?.kind!=="hong"?999:e.stage==="pay"?(e.slot==="offensive"?0:1):e.stage==="split"?e.target:o.card??o.target??999;
      }):[],
      tag:xstage?"xunyou/"+xstage:li?"dian/"+li:firstB?.kind==="hong"?"hong/"+firstB.stage:xiao?"xiaoguo":reply?"xiaoguo-reply":supply!==undefined?"shenduan":q?.kind==="pick" && q.options[0]?.steps[0]?.kind==="loyalty"?"loyalty":
        q?.kind==="pick" && q.options[0]?.steps[0]?.kind==="pilot"?q.options[0].steps[0].stage:"",
      shown:(g.commandHero?.shown?.card??-1)+1,
      spent:g.players.some(p=>p.general?.versionKey==="msgs-3670-classic" && p.spent?.includes("msgs-3670-classic/sk-3676")),
      blocked:g.commandHero?.restricted===g.turn.number,
      range:partner?.kind==="draw"?partner.actor+1:firstB?.kind==="hong" && firstB.stage==="place"?firstB.card+1:supply!==undefined?supply+1:0,extra:g.loyalty?.window.quota??0,boost:g.loyalty?.window.boost??false,
      banned:g.loyalty?.ban.cards??[],...receiptCards(g),
    },
    rongBranch:g.rongResult?.branch??"",rongTarget:g.rongResult?.target??0,
    atlasRank:g.atlasRank??0,atlasWine:g.turn.atlasWine??0,borrowUse:q?.kind==="borrow",
    book:g.rules.rules, ruleMarks:g.ruleMarks, journal:g.journal,
    revision:g.revision, turn:g.turn.number, phase:phases.indexOf(g.turn.phase), owner:g.turn.seat,
    first:g.first, result, prompt:q ? promptCode[q.kind] : 0, actor:q?.actor ?? 0, count,
    aidedTarget:q?.kind==="assist" && q.request.kind==="lordAttack"?q.request.target:0,
    demand, patient:q?.kind === "rescue" ? q.target : 0, flags:g.turn.flags.concat(g.players.flatMap((p,i)=>[
      ...p.spent?.includes("hong/feiying")?["hong/fly/"+i]:[],
      ...p.spent?.includes("msgs-1983-classic/sk-15409")?["hong/used/"+i]:[],
      ...(p.disabled??[]).map(slot=>"hong/closed/"+i+"/"+slot)
    ])), callAllowed, slashReply, followUps,
    pool:g.draft?.pool.map(row=>row.map(h=>h.versionKey??h.name)) ?? [],
    keji:q?.kind === "pick" && q.keji === true,
    receipts:g.receipts??[],windows:windows(g), transfers:g.transfers, deaths:g.deaths, initialOrder:g.initialOrder, ticks:g.ticks, round:g.turn.round, anchor:g.turn.anchor,
    extra:g.turn.extra, extras:[...g.extraTurns].reverse(),
    usage:{attacks:g.turn.attacks,drank:g.turn.drank,wine:g.turn.wine,pending:g.turn.pending}, modes:g.modes, bonuses:g.bonuses,
    depth:g.stack.length, people, draw:g.drawPile, discard:g.discardPile, resolving:g.resolving, market:g.market,
  };
}

export function command(a: Action) {
  return {
    name:a.type === "activate" ? a.name : a.type === "play" || a.type === "respond" ? a.as ?? "" : "",
    stamp:a.at, actor:a.actor, kind:actionCode[a.type], choice:a.type === "choose" ? a.index : 0,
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
  const hp=Math.max(0,p?.hp??0)+(s.actor===s.owner?s.flags.filter(f=>f==="mingjian/2325").length:0)+(p?.general==="msgs-263-classic"?p.fields.length:0);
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
  return p && (["msgs-1642-classic","msgs-263-classic","msgs-3990-classic","msgs-3998-classic"].includes(p.general) ||
    p.general!=="msgs-3776-classic" && catalog[id][2]===1 && s.people.some(t=>t.general==="msgs-3776-classic"));
}
// A black basic may leave the discard pile only as the same seat's
// immediate payment for 兵粮寸断. The hand hop is not an acquisition.
function supplyB(s:Frame,c:Command,moves:Frame["transfers"]){
  const id=s.pilot.range-1,a=moves[0],b=moves[1];
  return s.pilot.tag==="shenduan" && s.prompt===2 && c.kind===0 && c.choice+1<s.count &&
    s.people[s.actor].general==="msgs-2731-classic" && s.people[s.actor].life===0 &&
    s.discard.includes(id) && catalog[id]?.[1]===0 && catalog[id][2]%2===0 &&
    s.flags.includes("supplyB/"+s.actor+"/"+id) &&
    a?.id===id && a.src===trash && a.dst===hand(s.actor) && !a.bottom &&
    b?.id===id && b.src===a.dst && b.dst===table && !b.bottom &&
    moves.slice(2).every(m=>m.src!==trash || m.dst===deck);
}
// A skill choice can launch a virtual trick. The whole previous hand must
// enter processing in order before its leading card can carry that face.
function startingUse(s:Frame,c:Command,moves:Frame["transfers"]){
  const chosen=s.pilot.xunOptions[c.choice],p=s.people[s.actor];
  if(s.pilot.tag==="xunyou/confirm" && chosen?.length){
    requireRule(s.prompt===2 && c.kind===0 && s.phase===3 && s.actor===s.owner &&
      p.general==="msgs-2161-classic" && p.hand.length>0 && !s.flags.includes("msgs-2161-classic/sk-2162") &&
      !!tricks[chosen[0]] && p.hand.every((id,i)=>moves[i]?.id===id && moves[i].src===hand(s.actor) &&
      moves[i].dst===table && !moves[i].bottom),"Qice hand payment");
    return beginUse(s.receipts,{...c,kind:2,costs:[p.hand[0]],name:tricks[chosen[0]]});
  }
  return beginUse(s.receipts,c);
}
export function activeB(s:Frame,c:Command,moves:Frame["transfers"]){
  if(supplyB(s,c,moves))return carried([...s.receipts,{id:s.pilot.range-1,kind:1}],moves.slice(1));
  return carried(startingUse(s,c,moves),moves);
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
    requireRule(before.people[actor]?.general==="msgs-2731-classic" &&
      next.discard.includes(id) && (before.turn===next.turn && before.flags.includes(f) &&
        !next.transfers.some(m=>m.id===id) || next.transfers.some(m=>m.src===hand(actor) &&
          m.dst===trash && m.id===id)),"unverified supply source");
  }
  const claims=next.transfers.filter(m=>m.src===trash && category(m.dst)===3);
  if(claims.length && !supplyB(before,c,next.transfers)){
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

// OpenSha.Closing. No extra play step is allowed once the player ends play.
// 克己 is a tagged choice so translated menu text never controls this gate.
function closePhase(s: Frame,t: Frame,c: Command) {
  if (s.turn === t.turn && (s.flags.includes("usedAttack") || (c.kind === 2 && cardTag(c) === 1))) {
    requireRule(t.flags.includes("usedAttack"),"forgotten attack before 克己");
  }
  const han=(f:Frame)=>f.people[f.owner]?.general==="msgs-2731-classic";
  const offer=(f:Frame)=>f.phase===4 && han(f) && f.prompt===2 && f.actor===f.owner && f.pilot.tag==="shenduan";
  if (c.kind !== 4 && !s.keji && s.prompt !== 4 && !offer(s)) return;
  const p = s.people[s.actor], q = t.people[t.actor];
  const past = t.turn > s.turn || (t.turn === s.turn && t.phase > 4);
  const same = s.turn === t.turn && t.actor === s.actor && q?.hp === p.hp && allowance(t) === allowance(s);
  if(offer(s)){
    const cancel=c.choice+1===s.count, target=s.pilot.supplySeats[c.choice];
    const id=s.pilot.range-1,place=t.transfers[2];
    requireRule(cancel ? t.transfers[0]?.src!==trash || t.transfers[0]?.dst!==hand(s.actor) :
      supplyB(s,c,t.transfers) && place?.src===table && place.id===id && place.dst===delay(target),
      "supply payment and chosen target");
    const due=rule("overflow",p.hand.length,allowance(s));
    if(!due)return requireRule(past,"last supply");
    return requireRule(same && han(t) && t.prompt===4 && t.count===due && sameList(q.hand,p.hand),
      "supply resume");
  }
  if (c.kind === 4) {
    const route = rule("closePlay",p.hand.length,allowance(s),+canSkip(s));
    if (route === 1) return requireRule(past,"end play");
    if (route === 2) return requireRule(same && t.keji && sameList(q.hand,p.hand),"offer 克己");
  } else if (s.keji) {
    if (c.choice === 0) return requireRule(past,"skip discard");
  } else {
    const remaining = p.hand.filter(id=>id !== c.costs[0]);
    const id=c.costs[0],marked=t.flags.includes("supplyB/"+s.actor+"/"+id);
    if(offer(t) || marked && t.turn===s.turn && han(s)){
      requireRule(same && han(s) && offer(t) && marked && t.pilot.range===id+1 && t.count>=2 &&
        t.count===t.pilot.supplySeats.length+1 && unique(t.pilot.supplySeats) &&
        t.pilot.supplySeats.every(i=>i!==s.actor && s.people[i]?.life===0 && !s.people[i].delayKinds.includes(1)) &&
        t.discard.includes(id) && catalog[id]?.[1]===0 && catalog[id][2]%2===0 &&
        sameList(q.hand,remaining),"immediate supply offer");
      return;
    }
    if (s.count === 1) return requireRule(past,"last discard");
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
  let debits:number[] = [];
  if (c.kind === 2 && k === 3 && !(before.usage.drank && atlasMultiple(before,before.people[c.actor],c.costs))) debits = [0];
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
    for (const d of q.changes) current = nextVitals(current,d);
    requireRule(current.hp === q.hp && current.cap === q.cap && current.life === q.life,"health ledger");
  }
  checkFrame(next);
  const inUse=startingUse(before,c,next.transfers);
  requireRule(sameData(activeB(before,c,next.transfers),next.receipts),"conversion receipt");
  requireRule(statusMatches(before,next,inUse),"status ledger");
  requireRule(scheduled(before,next),"phase or turn ledger");
  checkTransfers(before,next,c);
}
