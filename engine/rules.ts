import {huomoForms,isHuomoActive} from "./abilities/h4c-zhong-huomo-model.ts";
import {huomoSkill} from "./abilities/h4c-zhong-binding.ts";
import {canChen} from "./abilities/h4b-chen.ts";
import {activeSunLiu} from "./abilities/h4c-sun-liu.ts";
import {blocked1532} from "./abilities/msgs-1532.ts";
import {lostB} from "./abilities/msgs-3170.ts";
import {canJun} from "./abilities/h4a.ts";
import {canJingce} from "./abilities/msgs-2846.ts";
import {louActive} from "./abilities/lou-runtime.ts";
import {h4b2Active} from "./abilities/kuai.ts";
import {benxiCount,benxiClose} from "./abilities/h110-cohort.ts";
import {zhenExempt,zhenDodge} from "./abilities/h4b-zhen.ts";
import {canChun,freeTrick} from "./abilities/h4b-chun.ts";
import {chunSkill} from "./abilities/h4b-chun-binding.ts";
import {canAid,aidKey} from "./abilities/mi-gift.ts";
import {canGive,fumanKey} from "./abilities/ma-gift.ts";
import {h4Actives} from "./abilities/h4-pilot.ts";
import {yizanForms} from "./abilities/h108c.ts";
import {liegongBlocked} from "./abilities/msgs-3525.ts";
import {huang} from "./abilities/h207-binding.ts";
import {guo,bique} from "./abilities/guo-binding.ts";
import {canMuster} from "./abilities/pilot-windows.ts";
import {musterSkill} from "./abilities/pilot-contract.ts";
import {jileiBlocked} from "./abilities/msgs-4084.ts";
import {dzCan} from "./abilities/du-zhong.ts";
import {expel} from "./abilities/h3-third.ts";
import {cao,feint,closeTo} from "./abilities/cao-binding.ts";
import {feintTargets} from "./abilities/cao-pilot.ts";
import {pangOptions} from "./abilities/pang-pilot.ts";
import {deathKey,pang} from "./abilities/msgs-2200.ts";
import {medicines,qu,sima} from "./abilities/msgs-3602.ts";
import {rongKey,zhangNi} from "./abilities/rong-binding.ts";
import {rongReady} from "./abilities/rong.ts";
import {shizhi} from "./abilities/h2/wurong.ts";
import { grantKey } from "./abilities/atlas-binding.ts";
import { atlasFree,grantReady } from "./abilities/msgs-4367.ts";
import { fleetActions } from "./abilities/msgs-4743.ts";
import { dragonForms } from "./abilities/soul.ts";
import { aliases } from "./generated.ts";
import { barred } from "./abilities/vows.ts";
import { allowed,canGift,discardPlan,hasHandRules,aliasOf,permissions,inRange,rangeModified,decide } from "./ruleset/permissions.ts";
import { learned,has,suppressedArmor } from "./abilities/loadout.ts";
import { afterPayment, statQuery, activeName, activeRules, distanceQuery, listens, snapshot } from "./ruleset/core.ts";
import type { Card, Scenario, Seat, Slot } from "./cards.ts";
import { isBlack } from "./cards.ts";
import { def } from "./zones.ts";
import { rule } from "./vm.ts";
import { attackBudget, contestActions, exhausted,gridDistance, isLord } from "./contest/events.ts";
import { draftOptions } from "./contest/opening.ts";
import { activeTalents } from "./abilities/actions.ts";
import type { Price } from "./abilities/filters.ts";
import { includes,printed,bonusRange,extendedLimit,freeSuit,heartStrike,freeThunder,forcedStrike,forbidden,longShot,rescueAllowed,sameSuit,variation } from "./abilities/filters.ts";
import { planFor } from "./contest/types.ts";
import type { Action, Game, Player, Prompt, Request } from "./model.ts";

export const handLimit = (p: Pick<Player, "hp">) => rule("handLimit", p.hp);
export function turnLimit(g:Game,p:Player) {
  const base=g.scenario.training ? extendedLimit(g,p) : handLimit(p) +
    (p.general?.versionKey==="msgs-263-classic" ? p.fields?.length??0 : p.general?.versionKey==="msgs-2762-classic"?p.maxHp:0) +
    (p.general?.versionKey==="msgs-14393-classic"&&p.seat===g.turn.seat?g.turn.flags.filter(f=>f==="guansha/14393").length:0);
  const book=g.rules.rules;
  return listens(book,"@handLimit") ? statQuery(book,snapshot(g),"@handLimit",p.seat,base) : base;
}
/** Keep per-card exemptions private. turnLimit in the perspective
 * remains the public base alone, even when the hand contains exceptions. */
export function discardOptions(g:Game,p:Player){
  const book=g.rules.rules,base=turnLimit(g,p);
  const exempt=zhenExempt(g,p);
  if(exempt.length)return {choices:p.hand.filter(id=>!exempt.includes(id)),allowance:base+exempt.length};
  if(g.turn.flags.some(f=>f.startsWith("andong/") || f.startsWith("msgs-4084-classic/sk-4086/"))){
    const andong=g.turn.flags.includes("andong/"+p.seat);
    const hearts=andong?p.hand.filter(i=>g.scenario.cards[i].suit==="♥"):[];
    const choices=p.hand.filter(i=>!hearts.includes(i) && !jileiBlocked(g,p.seat,i));
    return {choices,allowance:Math.max(base+hearts.length,p.hand.length-choices.length)};
  }
  return hasHandRules(book)?discardPlan(book,snapshot(g),p.seat,p.hand,base,id=>g.scenario.cards[id]):
    {choices:p.hand,allowance:base};
}
export const shownGeneral = (p:Player) => p.concealed ? undefined : p.general;
export const publicName = (p:Player) => shownGeneral(p)?.name ?? (p.seat+1)+" 号";
export { has };
export function canDuel(p: Player) {
  return p.life === "alive" && (p.hand.length > 0 || !has(p, "空城"));
}

export function canInstigate(g: Game, owner: Seat, attacker: Seat, target: Seat) {
  return owner !== attacker && target !== owner && attacker !== target &&
    g.players[attacker].life === "alive" && shownGeneral(g.players[attacker])?.gender === "男" &&
    shownGeneral(g.players[target])?.gender === "男" && canDuel(g.players[target]) &&
    (!g.scenario.training || !barred(g,attacker,target));
}
export function item(g: Game, p: Player, slot: Slot) {
  const id = p.equipment[slot];
  if(slot==="armor" && suppressedArmor(g,p))return;
  if(slot==="armor" && id==null && g.scenario.training && has(p,"八阵"))return "八卦阵";
  return id == null ? undefined : g.scenario.cards[id].name;
}

export function reach(s: Scenario, p: Pick<Player, "equipment">) {
  const id = p.equipment.weapon;
  const effect = id == null ? null : s.cards[id].effect;
  return effect?.kind === "equipment" ? effect.value : s.baseRange;
}

function payment(g:Game,p:Player,cost:Price){
  return Object.values(p.equipment).filter(id=>!includes(cost,id)).map(id=>g.scenario.cards[id].name);
}

export function attackRange(g:Game,p:Player,cost?:Price) {
  const base=includes(cost,p.equipment.weapon)?g.scenario.baseRange:reach(g.scenario,p);
  const book=g.rules.rules;
  if(!listens(book,"@reach"))return base;
  const v=snapshot(g);
  return statQuery(book,cost==null?v:afterPayment(v,p.seat,payment(g,p,cost)),"@reach",p.seat,base);
}

// Seat numbers increase counterclockwise. Seat 1 is to the right of 0
// on the board. Everyone, including a dying player, keeps a seat until death.
export function seatOrder(g: Game, first: Seat): Seat[] {
  const seats:Seat[]=[];
  for(let i=0;i<g.players.length;i++) {
    const seat=(first+i)%g.players.length;
    if(g.players[seat].life!=="dead") seats.push(seat);
  }
  return seats;
}

/** Scoped to ONE read-only enumeration. Never share across a cost, death,
 * equipment change, mark update or command. Paying the mount changes range. */
export function distances(g:Game) {
  const indices:number[]=[], cache:number[]=[];
  let alive=0;
  for(const p of g.players) indices.push(p.life==="dead" ? -1 : alive++);
  const book=g.rules.rules, modified=listens(book,"@distance");
  let view:ReturnType<typeof snapshot>|undefined;
  // A paid armor, weapon or treasure can change a guard independently
  // of the horse bit. Isolate only these uncommon queries from the cache.
  const paid=modified ? g.players.map(p=>Object.values(p.equipment)) : [];
  return (from:Seat,to:Seat,cost?:Price):number=>{
    const a=indices[from], b=indices[to];
    if(a==null || b==null || a<0 || b<0) return Infinity;
    if(a===b) return 0;
    if(g.players[from].general?.versionKey===cao && g.turn.flags.includes(closeTo(from,to,g.turn.number)))return 1;
    const mount=g.players[from].equipment.offensive;
    const bonus=Number(mount!=null && !includes(cost,mount));
    const index=(from*indices.length+to)*2+bonus;
    const field=cost!=null && !!g.players[from].fields?.some(id=>includes(cost,id));
    const changed=cost!=null && modified && paid[from].some(id=>includes(cost,id));
    if(!changed && !field && cache[index]!=null) return cache[index];
    const board=g.scenario.contest && planFor(g.scenario.contest).grid ? g.contest!.cells : null;
    const gap=board ? gridDistance(board[from],board[to]) : (b-a+alive)%alive;
    const base=rule("distance",gap,board?gap:alive-gap,Number(g.players[to].equipment.defensive!=null),bonus);
    const v=modified ? view??=snapshot(g) : undefined;
    let d=v ? distanceQuery(book,changed?afterPayment(v,from,payment(g,g.players[from],cost)):v,from,to,base) : base;
    if(g.scenario.training){
      const n=has(g.players[from],"屯田") ? (g.players[from].fields?.length??0)-Number(field) : 0;
      d=Math.max(1,d-bonusRange(g,from)-n);
    }
    const wounded=lostB(g,from);if(wounded)d=Math.max(1,d-wounded);
    if(g.raid?.actor===from && g.turn.phase==="play")d=Math.max(1,d-(g.raid.reduction??0));
    const benxi=benxiCount(g,from);if(benxi)d=Math.max(1,d-benxi);
    if(!changed && !field)cache[index]=d;
    return d;
  };
}

export function distance(g: Game, from: Seat, to: Seat, cost?:Price) {
  return distances(g)(from,to,cost);
}

/** Shared by menu creation and debit. An equipment source cannot pay for
 * the very use it authorizes. Normal/elemental slashes share one pool. */
export function slashBudget(g:Game,p:Player,cost?:Price) {
  const waived=atlasFree(g,p,cost) || has(p,"咆哮") || (!!g.scenario.training && (freeSuit(g,p,cost) || heartStrike(g,p,cost) || freeThunder(g,p,cost))) || (!includes(cost,p.equipment.weapon) && item(g,p,"weapon")==="诸葛连弩");
  const bonus=p.general?.versionKey==="msgs-3990-classic" && g.turn.seat===p.seat?g.turn.flags.filter(s=>s==="feng/3990").length:g.loyalty?.window.actor===p.seat?g.loyalty.window.quota??0:0;
  const book=g.rules.rules, base=attackBudget(g)+bonus;
  if(!listens(book,"@cardUsable"))return {limit:base,extended:waived || bonus>0,unlimited:waived};
  const v=snapshot(g);
  const limit=decide(book,cost==null?v:afterPayment(v,p.seat,payment(g,p,cost)),
    "@cardUsable",p.seat,null,{name:"杀",family:"基本"},waived?65535:base,0,65535);
  return {limit,extended:waived || bonus>0 || limit>base,unlimited:false};
}
export function extraSlash(g:Game,p:Player,face:Card,target:Seat,cost?:Price) {
  const book=g.rules.rules;
  if(g.scenario.training && g.turn.seat===p.seat && target===g.turn.lockedHand)return true;
  if(!listens(book,"@cardUsableTarget"))return false;
  const v=snapshot(g);
  return !!decide(book,cost==null?v:afterPayment(v,p.seat,payment(g,p,cost)),
    "@cardUsableTarget",p.seat,target,face,0,0,1);
}

/** Attack-only distance changes have no bearing on stealing and delays. */
export function attackGap(g:Game,p:Player,target:Seat,base:number,cost?:Price){
  const book=g.rules.rules;
  if(!listens(book,"@attackDistance"))return base;
  const v=snapshot(g);
  return decide(book,cost==null?v:afterPayment(v,p.seat,payment(g,p,cost)),
    "@attackDistance",p.seat,target,{name:""},base,1,65535);
}

/** A skill can ask who is in normal attack range, without assuming
 * that the owner is holding or playing a particular card. */
export function threatens(g:Game,p:Player,to:Seat,cost?:Price){
  if(p.seat===to || p.life==="dead" || g.players[to]?.life==="dead")return false;
  const normal=attackGap(g,p,to,distance(g,p.seat,to,cost),cost)<=attackRange(g,p,cost);
  const book=g.rules.rules;
  if(!listens(book,"@inRange"))return normal;
  const view=snapshot(g);
  return !!decide(book,cost==null?view:afterPayment(view,p.seat,payment(g,p,cost)),
    "@inRange",p.seat,to,{name:""},+normal,0,1);
}

function targetLimit(g:Game,p:Player,c:Card,id:Price) {
  const e=c.effect;
  if(e.kind!=="attack" || e.aim!=="other")return e.kind==="status" && e.recast?2:1;
  const halberd=p.hand.length===1 && p.hand[0]===id && item(g,p,"weapon")==="方天画戟";
  const base=halberd?3:(g.scenario.training && g.turn.flags.includes("天义胜")?2:1);
  const n=benxiClose(g,p.seat,id)?Math.min(3,base+1):base;
  if(!listens(g.rules.rules,"@selectTarget"))return n;
  return decide(g.rules.rules,afterPayment(snapshot(g),p.seat,payment(g,p,id)),
    "@selectTarget",p.seat,null,c,n,1,3);
}
function allowedRange(g:Game,p:Player,t:Player,card:Card,cost:Price|undefined,base:boolean) {
  const book=g.rules.rules;
  if(!rangeModified(book))return base;
  const v=snapshot(g);
  return inRange(book,cost==null?v:afterPayment(v,p.seat,payment(g,p,cost)),p.seat,t.seat,card,
    card.effect.kind==="attack",base);
}

function targets(g: Game, p: Player, card: Card, cost?:Price,measure=distances(g)): (Seat | null)[] {
  const e = card.effect;
  const ids=cost==null?[]:typeof cost==="number"?[cost]:cost;
  let over=false;
  if(g.scenario.training && (e.kind==="invasion" || e.kind==="massHeal" ||
      (e.kind==="attack" || e.kind==="program") && e.aim==="allOthers") &&
      !g.players.some(t=>t.life==="alive" && (e.kind==="massHeal"?t.hp<t.maxHp:t!==p)
        && !forbidden(g,p,t,card,ids)))return [];
  switch (e.kind) {
    case "counter":
    case "evade": return [];
    case "recover": return p.hp < p.maxHp ? [null] : [];
    case "wine": return g.turn.drank && !atlasFree(g,p,cost) && !(g.scenario.training && freeSuit(g,p,cost)) ? [] : [null];
    case "program":
      if (e.aim === "self" || e.aim === "allOthers") return [null];
      break;
    case "harvest":
    case "invasion":
    case "massHeal":
    case "draw": return [null];
    case "equipment":{
      if(p.disabled?.includes(e.slot))return [];
      const old=p.equipment[e.slot];
      return old==null || allowed(g,p.seat,"@canReplace",g.scenario.cards[old])?[null]:[];
    }
    case "attack":
      if(g.scenario.training && e.aim==="other" && g.turn.flags.includes("天义败"))return [];
      if(e.limited) {
        const budget=slashBudget(g,p,cost);
        over=!rule("canAttack",g.turn.attacks,budget.limit,+budget.unlimited);
        if(over && (e.aim==="allOthers" || (g.turn.lockedHand==null && !listens(g.rules.rules,"@cardUsableTarget"))))return [];
      }
      if (e.aim === "allOthers") return [null];
      break;
  }
  return g.players.filter(t => {
    if (t.life !== "alive") return false;
    if(over && !extraSlash(g,p,card,t.seat,cost))return false;
    if(g.scenario.training && forbidden(g,p,t,card,ids))return false;
    if (e.kind === "fireAttack") return t.hand.length > Number(t === p && ids.some(id=>p.hand.includes(id)));
    if (e.kind === "delay" && e.lightning) return t === p && !p.delays.some(d => def(g,d).name === card.name);
    if (t.seat === p.seat && !((e.kind === "status" || e.kind === "program") && e.aim === "any")) return false;
    if (e.kind === "remove" && !t.hand.length && !t.delays.length && !Object.keys(t.equipment).length) return false;
    if (e.kind === "borrow" && t.equipment.weapon == null) return false;
    if ((e.kind === "attack" || e.kind === "challenge") && has(t, "空城") && !t.hand.length) return false;
    if ((card.name === "顺手牵羊" || card.name === "乐不思蜀") && has(t, "谦逊")) return false;
    const limit=e.kind==="attack" && e.ranged?attackRange(g,p,cost):
      e.kind==="delay" || e.kind==="remove"?e.distance:null;
    if(limit){
      const base=measure(p.seat,t.seat,cost);
      const gap=e.kind==="attack"?attackGap(g,p,t.seat,base,cost):base;
      const normal=gap<=limit || (e.kind!=="attack" && (has(p,"奇才") || freeTrick(g,p) && (card.family==="锦囊"||card.family==="延时"))) ||
        (!!g.scenario.training && longShot(g,p,t,card,cost,gap));
      if(!allowedRange(g,p,t,card,cost,normal))return false;
    }
    if (e.kind === "delay" && t.delays.some(d => def(g, d).name === card.name)) return false;
    return true;
  }).map(t => t.seat);
}

export function canRespond(q: Prompt, card: Card): boolean {
  const e = card.effect;
  switch (q.kind) {
    case "evade": return e.kind === "evade";
    case "assist": return q.request.kind === "evade" ? e.kind === "evade" : e.kind === "attack" && e.aim === "other";
    case "borrow":
    case "duel": return e.kind === "attack" && e.aim === "other";
    case "counter": return e.kind === "counter";
    case "rescue": return (e.kind === "recover" && (!e.selfOnly || q.actor === q.target))
      || (e.kind === "wine" && q.actor === q.target);
    default: return false;
  }
}

export function assistants(g: Game, request: Request) {
  const p = g.players[request.actor];
  const defend = request.kind === "evade";
  if (!isLord(g,p) || !has(p, defend ? "护驾" : "激将") || ("called" in request && request.called)) return [];
  return seatOrder(g, g.turn.seat).filter(i => i !== p.seat && shownGeneral(g.players[i])?.faction === (defend ? "魏" : "蜀"));
}

export function lordTargets(g: Game, p: Player): Seat[] {
  const slash = g.scenario.cards.find(c => c.name === "杀");
  return slash && allowed(g,p.seat,"@canUse",slash) ? targets(g, p, slash).filter((i): i is number => i !== null) : [];
}

function conversions(g: Game, p: Player, id: number, q: Prompt, shape?:Card): string[] {
  const raw=printed(g,p,id);
  const card=shape ? {...raw,name:shape.name,effect:shape.effect,family:shape.family} : raw;
  const names: string[] = [];
  if(card.name==="桃" && exhausted(g)) names.push("杀","闪");
  if(g.scenario.training)variation(g,p,id,names);
  if (has(p, "武圣") && !isBlack(card)) names.push("杀");
  if (has(p, "龙胆")) {
    if (card.name === "闪") names.push("杀");
    if (card.effect.kind === "attack" && card.effect.aim === "other") names.push("闪");
  }
  if(zhenDodge(g,p,id))names.push("闪");
  if (has(p, "倾国") && isBlack(card) && (p.hand.includes(id) || p.storage.includes(id))) names.push("闪");
  if (has(p, "奇袭") && isBlack(card)) names.push("过河拆桥");
  if (has(p, "国色") && card.suit === "♦") names.push("乐不思蜀");
  if (has(p, "急救") && g.turn.seat !== p.seat && !isBlack(card) && q.kind === "rescue") names.push("桃");
  if (item(g, p, "weapon") === "朱雀羽扇" && card.name === "杀") names.push("火杀");
  return names.filter((name,i) => name !== card.name && names.indexOf(name)===i);
}

function materials(g: Game, p: Player, q: Prompt) {
  const list: { card: number; as?: string; materials?: number[] }[] = [];
  const ids = [...p.hand, ...p.storage];
  const forced=g.scenario.training && (has(p,"武神") || g.turn.fury && has(p,"龙怒"))?new Set<number>():null;
  const rong=g.scenario.identity && p.general?.versionKey===zhangNi;
  const plain=p.general?.versionKey===huang && p.equipment.weapon===undefined;
  const alternate=plain || rong || listens(g.rules.rules,"@cardName")?new Map<number,Card>():null;
  const v=alternate?snapshot(g):undefined;
  for (const card of ids) {
    const raw=g.scenario.cards[card];
    const strike=forced?forcedStrike(g,p,card):undefined;
    if(strike){
      forced!.add(card);
      list.push(raw.name===strike?{card}:{card,as:strike});
      continue;
    }
    const name=plain && (raw.name==="火杀" || raw.name==="雷杀")?"杀":
      rong?shizhi(zhangNi,p,raw.name):v?aliasOf(g.rules.rules,v,p.seat,raw):raw.name;
    const shape=name===raw.name?undefined:g.scenario.cards.find(c=>c.name===name);
    if(shape)alternate!.set(card,shape);
    if(!exhausted(g) || (shape??raw).name!=="桃")list.push(shape?{card,as:shape.name}:{card});
  }
  const all=[...ids,...Object.values(p.equipment)];
  if(g.scenario.training && has(p,"龙魂"))dragonForms(g,p,all,list);
  for (const card of all) {
    if(forced?.has(card))continue;
    for (const as of conversions(g, p, card, q,alternate?.get(card))) list.push({ card, as });
  }
  if (item(g, p, "weapon") === "丈八蛇矛") {
    for (let i = 0; i < ids.length; i++) {
      for (const other of ids.slice(i + 1)) list.push({ card: ids[i], as: "杀", materials: [ids[i], other] });
    }
  }
  if(g.scenario.training && q.kind==="play" && learned(p,"急袭"))
    for(const card of p.fields??[])list.push({card,as:"顺手牵羊"});
  if(g.scenario.training && q.kind==="play" && has(p,"乱击")) {
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)
      if(sameSuit(g,p,ids[i],ids[j]))list.push({card:ids[i],as:"万箭齐发",materials:[ids[i],ids[j]]});
  }
  if(g.scenario.identity && g.h108c?.owner===p.seat)list.push(...yizanForms(g,p.seat));
  return list;
}

export function responses(g: Game, q: Prompt,inputs?:readonly Material[]): Action[] {
  if(g.scenario.training && q.kind==="rescue" && (!rescueAllowed(g,q.actor,q.target) || barred(g,q.actor,q.target)))return [];
  if(g.scenario.training && q.kind==="borrow" && barred(g,q.actor,q.target))return [];
  const permit=permissions(g,q.actor);
  const ordinary:Action[]=(inputs??materials(g, g.players[q.actor], q)).filter(m => {
    if(q.kind==="evade" && g.h207?.bow && liegongBlocked(g,g.h207.bow,q.attack.h207Id??-1,q.actor,m))return false;
    if((m.materials??[m.card]).some(id=>jileiBlocked(g,q.actor,id)))return false;
    if(["evade","rescue","borrow","counter"].includes(q.kind) && (m.materials??[m.card]).some(id=>blocked1532(g,g.players[q.actor],id)))return false;
    if(g.loyalty?.ban.actor===q.actor && (q.kind==="borrow" || q.kind==="counter" || q.kind==="rescue") &&
      (m.materials??[m.card]).some(id=>g.loyalty!.ban.cards.includes(id)))return false;
    if(g.scenario.training && q.actor===g.turn.lockedHand &&
      (m.materials??[m.card]).some(id=>g.players[q.actor].hand.includes(id)))return false;
    const card=def(g,m);
    if(!canRespond(q,card) || permit && !permit(q.kind==="rescue"?"save":"respond",card,m))return false;
    if(q.kind==="assist" && q.request.kind==="lordAttack"){
      const lord=g.players[q.request.actor],budget=slashBudget(g,lord);
      if(!allowed(g,lord.seat,"@canUse",card) || !budget.unlimited && g.turn.attacks>=budget.limit &&
          !extraSlash(g,lord,card,q.request.target))return false;
    }
    return true;
  })
    .map(m => ({ actor: q.actor, at: g.revision, type: "respond", ...m }));
  // ask() calls responses before publishing a prompt; do not rely on g.prompt
  // or the public legalActions menu to keep a virtual-only opportunity alive.
  if(inputs || !(q.kind==="evade"||q.kind==="rescue"||q.kind==="borrow"))return ordinary;
  const p=g.players[q.actor];
  for(const cost of [...p.hand,...Object.values(p.equipment)])for(const as of huomoForms(g,p.seat,cost,q)){
    const face=def(g,{card:cost,as});
    if(!canRespond(q,face)||jileiBlocked(g,p.seat,cost)||blocked1532(g,p,cost)||
        g.loyalty?.ban.actor===p.seat&&q.kind!=="evade"&&g.loyalty.ban.cards.includes(cost)||
        permit&&!permit(q.kind==="rescue"?"save":"respond",face,{card:cost}))continue;
    if(q.kind==="borrow"){
      const target=g.players[q.target];
      if(!target||target===p||!canDuel(target)||
        !allowedRange(g,p,target,face,cost,attackGap(g,p,target.seat,distance(g,p.seat,target.seat,cost),cost)<=attackRange(g,p,cost)))continue;
    }
    ordinary.push({actor:q.actor,at:g.revision,type:"respond",card:cost,as,via:huomoSkill.key});
  }
  return ordinary;
}

function activeSkills(g: Game, p: Player) {
  const out: string[] = [];
  const others = g.players.filter(t => p !== t && t.life === "alive");
  const males = others.filter(t => shownGeneral(t)?.gender === "男");
  const own = p.hand.length + Object.keys(p.equipment).length;
  const ready = (name: string) => has(p, name) && !g.turn.flags.includes(name);
  if(canJingce(g,p.seat))out.push("msgs-2846-classic/sk-2847");
  if(canJun(g,p.seat))out.push("msgs-3300-classic/sk-3301");
  if(activeSunLiu(g,p))out.push("msgs-1532-classic/sk-1550");
  if(canChen(g,p))out.push("msgs-3338-classic/sk-3339");
  if(dzCan(g,p))out.push(expel);
  if(p.general?.versionKey)out.push(...h4b2Active(g,p));
  if(canAid(g,p))out.push(aidKey);
  if(canGive(g,p))out.push(fumanKey);
  if(p.general?.versionKey)out.push(...h4Actives(g,p));
  if(canChun(g,p))out.push(chunSkill.key);
  out.push(...louActive(g,p));
  if(canMuster(g,p))out.push(musterSkill.key);
  if(p.general?.versionKey===pang && pangOptions(g,p).length)out.push(deathKey);
  if(g.scenario.identity && p.general?.versionKey===guo && ready(bique) && others.length)out.push(bique);
  if(p.general?.versionKey===sima && medicines(g,p).length)out.push(qu.key);
  if(p.general?.versionKey===cao && feintTargets(g,p).length)out.push(feint.key);
  if(rongReady(g,p))out.push(rongKey);
  if(grantReady(g,p))out.push(grantKey);
  if (p.general?.versionKey)out.push(...fleetActions(g,p));
  if (ready("苦肉")) out.push("苦肉");
  if (g.scenario.training && ready("机捷") && g.drawPile.length+g.discardPile.length)out.push("机捷");
  if(g.scenario.training)activeTalents(g,p,out);
  if (own && ready("制衡")) out.push("制衡");
  if (others.length && ready("仁德") && p.hand.some(id=>canGift(g,p.seat,id))) out.push("仁德");
  if (p.hand.length && others.length && ready("反间")) out.push("反间");
  if (p.hand.length && ready("青囊") && g.players.some(t => t.life === "alive" && t.hp < t.maxHp)) out.push("青囊");
  if (p.hand.length >= 2 && ready("结姻") && males.some(t => t.hp < t.maxHp)) out.push("结姻");
  if (own && ready("离间") && males.some(a => males.some(t => canInstigate(g, p.seat, a.seat, t.seat)))) out.push("离间");
  if (p.hand.length && item(g, p, "treasure") === "木牛流马" && !g.turn.flags.includes("木牛流马")) out.push("木牛流马");
  if (isLord(g,p) && has(p, "激将") && lordTargets(g,p).length &&
    assistants(g,{ kind: "lordAttack", actor: p.seat, target: p.seat }).length) out.push("激将");
  return out;
}

/** A concrete witness to Kernel.progress. It is never selected automatically. */
export function fallback(g: Game): Action | null {
  const q = g.prompt;
  if (!q || g.result !== null) return null;
  const stamp = { actor:q.actor, at:g.revision };
  switch (q.kind) {
    case "draft":
    case "pick": return { ...stamp, type:"choose", index:0 };
    case "play": return { ...stamp, type:"end" };
    case "discard": return { ...stamp, type:"discard", card:discardOptions(g,g.players[q.actor]).choices[0] };
    default: return { ...stamp, type:"pass" };
  }
}

type Material={card:number;as?:string;materials?:number[]};

export function playChoices(g:Game,p:Player,inputs:readonly Material[],list:Action[],recast:boolean) {
  const stamp={actor:p.seat,at:g.revision},measure=distances(g),permit=permissions(g,p.seat);
  for (const material of inputs) {
    const { card } = material;
    const definition = def(g, material);
    const e = definition.effect;
    const play = { ...stamp, type: "play" as const, ...material };
    if (recast && e.kind === "status" && e.recast && (!permit || permit("recast",definition,material)))
      list.push({ ...stamp, type: "recast", card });
    if((material.materials??[card]).some(id=>jileiBlocked(g,p.seat,id)))continue;
    if((material.materials??[card]).some(id=>blocked1532(g,p,id)))continue;
    if(g.loyalty?.ban.actor===p.seat && (material.materials??[card]).some(id=>g.loyalty!.ban.cards.includes(id)))continue;
    if(permit && !permit("use",definition,material))continue;
    const price=material.materials??card;
    const valid = targets(g, p, definition, price, measure);
    const count=targetLimit(g,p,definition,price);
    for (const target of valid) {
      if (e.kind === "borrow" && target !== null) {
        for (const other of g.players) {
          if (other.seat === target || !canDuel(other) ||
            (g.scenario.training && barred(g,target,other.seat)) ||
            (other === p && has(p,"空城") && p.hand.length === 1 && p.hand.includes(card))) continue;
          const strike=g.scenario.cards.find(c=>c.name==="杀");
          if (strike && allowedRange(g,g.players[target],other,strike,undefined,
              attackGap(g,g.players[target],other.seat,measure(target,other.seat)) <= attackRange(g,g.players[target]))) {
            list.push({ ...play, target, extra: [other.seat] });
          }
        }
        continue;
      }
      list.push({ ...play, target });
      if(target!==null && count>=2) {
        for (const b of valid) {
          if (b === null || b <= target) continue;
          list.push({ ...play, target, extra: [b] });
          if (count>=3) for (const c of valid) {
            if (c !== null && c > b) list.push({ ...play, target, extra: [b, c] });
          }
        }
      }
    }
  }
}

/** Declarations and printed cards share the same quota, target,
 * post-payment reach and response gates. A declaration cannot recast. */
export function declarations(g:Game,q:Prompt,card:number) {
  const p=g.players[q.actor];
  const candidates=aliases.map(as=>({card,as})).filter(m=>{
    const face=def(g,m);
    return (face.family==="基本" || face.family==="锦囊") && (q.kind==="play" || canRespond(q,face));
  });
  if(q.kind!=="play")return responses(g,q,candidates);
  const list:Action[]=[];
  playChoices(g,p,candidates,list,false);
  return list;
}

export function canDeclare(g:Game,q:Prompt) {
  const p=g.players[q.actor];
  return !!g.scenario.training && has(p,"蛊惑") && g.oath?.turn!==g.turn.number &&
    p.life!=="dead" && p.seat!==g.turn.lockedHand && p.hand.some(id=>declarations(g,q,id).length>0);
}

/** Sole source of legal choices for all callers, including replays. */
export function legalActions(g: Game): Action[] {
  const q = g.prompt;
  if (!q || g.result !== null) return [];
  const p = g.players[q.actor];
  const stamp = { actor: q.actor, at: g.revision };
  const list: Action[] = [];
  if (q.kind === "draft") {
    draftOptions(g,q.actor).forEach((_, index) => list.push({ ...stamp, type: "choose", index }));
  } else if (q.kind === "pick") {
    q.options.forEach((_, index) => list.push({ ...stamp, type: "choose", index }));
  } else if (q.kind === "play") {
    const permit=permissions(g,p.seat);
    if(g.scenario.training && learned(p,"怀柔")){
      for(const card of [...p.hand,...Object.values(p.equipment)]){
        const face=g.scenario.cards[card];
        if(face.family==="装备" && (!permit || permit("recast",face,{card})))
          list.push({...stamp,type:"recast",card});
      }
    }
    playChoices(g,p,materials(g,p,q),list,true);
    for(const cost of [...p.hand,...Object.values(p.equipment)])for(const name of huomoForms(g,p.seat,cost))if(isHuomoActive(name)){
      const face=def(g,{card:cost,as:name});
      for(const target of targets(g,p,face,cost))list.push({...stamp,type:"play",card:cost,as:name,target,via:huomoSkill.key});
    }
    if(g.commandHero?.restricted===g.turn.number)for(let i=list.length-1;i>=0;i--){
      const a=list[i];
      if(a.type==="play" && (a.target!==null && a.target!==q.actor || a.extra?.some(t=>t!==q.actor) ||
         ["万箭齐发","南蛮入侵","桃园结义","五谷丰登"].includes(def(g,a).name)))list.splice(i,1);
    }
    if(canDeclare(g,q))list.push({...stamp,type:"activate",name:"蛊惑"});
    for (const r of activeRules(g,p.seat)) list.push({...stamp,type:"activate",name:activeName(r.id)});
    for (const name of activeSkills(g, p)) list.push({ ...stamp, type: "activate", name });
    if(g.contest) for(const name of contestActions(g,p)) list.push({...stamp,type:"activate",name});
    list.push({ ...stamp, type: "end" });
  } else if (q.kind === "discard") {
    for(const card of discardOptions(g,p).choices) list.push({ ...stamp, type: "discard", card });
  } else {
    list.push(...responses(g, q));
    if(canDeclare(g,q))list.push({...stamp,type:"activate",name:"蛊惑"});
    if ((q.kind === "duel" || q.kind === "evade" || q.kind === "borrow") && assistants(g, q).length) {
      list.push({ ...stamp, type: "activate", name: q.kind === "evade" ? "护驾" : "激将" });
    }
    list.push({ ...stamp, type: "pass" });
  }
  return list;
}

function sameIds(a?:number[],b?:number[]) {
  return a===b || Array.isArray(a) && Array.isArray(b) && a.length===b.length && a.every((n,i)=>n===b[i]);
}
export function sameAction(a: Action, b: Action): boolean {
  if (a.at !== b.at || a.actor !== b.actor || a.type !== b.type) return false;
  if (a.type === "choose" && b.type === "choose") return a.index === b.index;
  if (a.type === "activate" && b.type === "activate") return a.name === b.name;
  if ((a.type === "play" || a.type === "respond") && (b.type === "play" || b.type === "respond") &&
    (a.via !== b.via || a.as !== b.as || !sameIds(a.materials,b.materials))) return false;
  if (a.type === "play" && b.type === "play" && !sameIds(a.extra,b.extra)) return false;
  if (("card" in a) !== ("card" in b) || ("target" in a) !== ("target" in b)) return false;
  return (!("card" in a) || ("card" in b && a.card === b.card)) &&
    (a.type !== "play" || (b.type === "play" && a.target === b.target));
}
