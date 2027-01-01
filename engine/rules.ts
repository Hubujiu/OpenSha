import {replyUse} from "./reply-use.ts";
import {exceptionFlag,suitExempt,suitIndex} from "./skill-dsl/reserve-book.ts";
import {giftLimit} from "./skill-dsl/gift-book.ts";
import {activeGift} from "./atomic/gifts.ts";
import {fieldLimit,fieldBonus} from "./skill-dsl/field-book.ts";
import {activeField} from "./atomic/fields.ts";
import {activeOffers} from "./atomic/offers.ts";
import {temporaryRange,rangeFlag} from "./skill-dsl/offer-book.ts";
import {rankFree,activeSets} from "./atomic/sets.ts";
import {challengeActions} from "./atomic/challenges.ts";
import {availableActions} from "./atomic/actions.ts";
import {materialsAllowed,distanceCredit} from "./atomic/intercepts.ts";
import {activeTrial} from "./atomic/judgments.ts";
import {suitForbidden,activePayment} from "./atomic/suits.ts";
import {stockActions} from "./atomic/stocks.ts";
import {stockLimit} from "./skill-dsl/stock-book.ts";
import {alternateActive} from "./atomic/reserves.ts";
import {distanceReduction,nearbyTargets,closingActions} from "./atomic/history.ts";
import {availableDiscount,distanceRelief} from "./atomic/collections.ts";
import {conversionForms} from "./atomic/progress.ts";
import {denySuit} from "./atomic/strikes.ts";
import {normalizeStrike,weaponlessKey} from "./skill-dsl/strike-book.ts";
import {activeInstall,mayTarget} from "./atomic/staged.ts";
import {contracted} from "./skill-dsl/staged-book.ts";
import {blockedMaterial} from "./atomic/reactions.ts";
import {restrictionFlag} from "./skill-dsl/reaction-book.ts";
import {faceFor} from "./skill-dsl/decision-book.ts";
import {matrixReady,convertFace} from "./atomic/decisions.ts";
import { dragonForms } from "./abilities/soul.ts";
import { aliases } from "./generated.ts";
import { barred } from "./abilities/vows.ts";
import { allowed,discardPlan,hasHandRules,aliasOf,permissions,inRange,rangeModified,decide,cardAllowance } from "./ruleset/permissions.ts";
import { learned,has,suppressedArmor } from "./abilities/loadout.ts";
import { afterPayment, statQuery, activeName, activeRules, distanceQuery, listens, snapshot } from "./ruleset/core.ts";
import type { Card, Scenario, Seat, Slot } from "./cards.ts";
import {prohibits,recruitment,unboundedRange,viewAs} from "./atomic/queries.ts";
import {convertedFaces,ConversionIndex,type Conversion} from "./card-forms.ts";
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
    (giftLimit(p.general?.versionKey)?p.maxHp:fieldLimit(p.general?.versionKey,p.fields?.length??0)) +
    (p.seat===g.turn.seat?stockLimit(p.general?.versionKey,g.turn.flags):0);
  const book=g.rules.rules;
  return listens(book,"@handLimit") ? statQuery(book,snapshot(g),"@handLimit",p.seat,base) : base;
}
/** Keep per-card exemptions private. turnLimit in the perspective
 * remains the public base alone, even when the hand contains exceptions. */
export function discardOptions(g:Game,p:Player){
  const book=g.rules.rules,base=turnLimit(g,p);
  const exempt=new Set(g.turn.seat===p.seat?p.heldExempt??[]:[]);
  if(exempt.size || g.turn.flags.some(f=>exceptionFlag(f) || restrictionFlag(f))){
    for(const id of p.hand)if(suitExempt(g.turn.flags,p.seat,suitIndex(g.scenario.cards[id].suit)))exempt.add(id);
    return discardPlan(book,snapshot(g),p.seat,p.hand,base,id=>g.scenario.cards[id],
      id=>exempt.has(id),id=>blockedMaterial(g,p.seat,id));
  }
  return hasHandRules(book)?discardPlan(book,snapshot(g),p.seat,p.hand,base,id=>g.scenario.cards[id]):
    {choices:p.hand,allowance:base};
}
export const shownGeneral = (p:Player) => p.concealed ? undefined : p.general;
export const publicName = (p:Player) => shownGeneral(p)?.name ?? (p.seat+1)+" 号";
export { has };
export function canDuel(p: Player) {
  return p.life === "alive" && !prohibits(p,"决斗","challenge",p.hand.length);
}

// Four-argument callers retain the historical male-only selection. A DSL
// action supplies the same gender constraint it used for the seat menu.
export function canInstigate(g: Game, owner: Seat, attacker: Seat, target: Seat, gender:"男"|"女"|"any"="男") {
  return owner !== attacker && target !== owner && attacker !== target &&
    g.players[attacker].life === "alive" &&
    (gender==="any" || shownGeneral(g.players[attacker])?.gender===gender &&
      shownGeneral(g.players[target])?.gender===gender) &&
    canDuel(g.players[target]) && (!g.scenario.training || !barred(g,attacker,target));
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
    if(temporaryRange(g.players[from].general?.versionKey) && g.turn.flags.includes(rangeFlag(from,to,g.turn.number)))return 1;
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
    const credit=distanceCredit(g,from);if(credit)d=Math.max(1,d-credit);
    if(g.expansion?.actor===from&&g.turn.phase==="play")d=contracted(d,g.expansion.reduction??0);
    const reduction=distanceReduction(g,from);if(reduction)d=Math.max(1,d-reduction);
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
  const native=rankFree(g,p,cost) || (!!g.scenario.training && (freeSuit(g,p,cost) || heartStrike(g,p,cost) || freeThunder(g,p,cost))) || (!includes(cost,p.equipment.weapon) && item(g,p,"weapon")==="诸葛连弩");
  const extra=g.turn.seat===p.seat?fieldBonus(p.general?.versionKey,g.turn.flags):undefined;
  const bonus=extra??(g.useRecord?.window.actor===p.seat?g.useRecord.window.quota??0:0);
  const book=g.rules.rules, base=attackBudget(g)+bonus;
  const v=snapshot(g);
  const {limit,granted}=cardAllowance(book,cost==null?v:afterPayment(v,p.seat,payment(g,p,cost)),
    p.seat,{name:"杀",family:"基本"},base,native);
  return {limit:limit??base,extended:granted || bonus>0 || limit!==null && limit>base,unlimited:limit===null};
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
  // A tagged conversion always carries an array, even when its whole
  // payment is the same single card as an ordinary last-hand attack.
  const paid=typeof id==="number"?[id]:id;
  const halberd=p.hand.length===1 && paid.length===1 && p.hand[0]===paid[0] && item(g,p,"weapon")==="方天画戟";
  const base=halberd?3:(g.scenario.training && g.turn.flags.includes("天义胜")?2:1);
  const n=Math.min(3,base+nearbyTargets(g,p.seat,id));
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

function targets(g: Game, p: Player, card: Card, cost?:Price,measure=distances(g),outOfRange?:Seat[]): (Seat | null)[] {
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
    case "wine": return g.turn.drank && !rankFree(g,p,cost) && !(g.scenario.training && freeSuit(g,p,cost)) ? [] : [null];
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
    // Fire Attack checks the target before payment. If the user's last
    // card is the attack itself, its effect simply finds nothing to show.
    if (e.kind === "fireAttack") return t.hand.length >
      Number(!g.scenario.identity?.reviewed && t === p && ids.some(id=>p.hand.includes(id)));
    if (e.kind === "delay" && e.lightning) return t === p && !p.delays.some(d => def(g,d).name === card.name);
    if (t.seat === p.seat && !((e.kind === "status" || e.kind === "program") && e.aim === "any")) return false;
    if (e.kind === "remove" && !t.hand.length && !t.delays.length && !Object.keys(t.equipment).length) return false;
    if (e.kind === "borrow" && t.equipment.weapon == null) return false;
    if (prohibits(t,card.name,e.kind==="attack"?"attack":e.kind==="challenge"?"challenge":"other",t.hand.length))return false;
    const limit=e.kind==="attack" && e.ranged?attackRange(g,p,cost):
      e.kind==="delay" || e.kind==="remove"?e.distance:null;
    if(limit){
      const base=measure(p.seat,t.seat,cost);
      const gap=e.kind==="attack"?attackGap(g,p,t.seat,base,cost):base;
      const normal=gap<=limit || distanceRelief(g,p,card.family??"") ||
        (e.kind!=="attack"&&unboundedRange(p,card.name,card.family==="锦囊"||card.family==="延时")) ||
        (!!g.scenario.training && longShot(g,p,t,card,cost,gap));
      if(!allowedRange(g,p,t,card,cost,normal)){
        if(!normal)outOfRange?.push(t.seat);
        return false;
      }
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

export function recruitRule(g:Game,request:Request) {
  if("called" in request && request.called)return undefined;
  const p=g.players[request.actor];
  const need=request.kind==="evade"?"evade":request.kind==="lordAttack"?"playSlash":"slash";
  return recruitment(p,isLord(g,p),need);
}

export function assistants(g: Game, request: Request) {
  const rule=recruitRule(g,request);
  if(!rule)return [];
  return seatOrder(g,g.turn.seat).filter(i=>i!==request.actor && shownGeneral(g.players[i])?.faction===rule.value);
}

export function lordTargets(g: Game, p: Player): Seat[] {
  const slash = g.scenario.cards.find(c => c.name === "杀");
  return slash && allowed(g,p.seat,"@canUse",slash) ? targets(g, p, slash).filter((i): i is number => i !== null) : [];
}

function conversions(g: Game, p: Player, id: number, q: Prompt, shape?:Card, sources?:ConversionIndex): string[] {
  const raw=printed(g,p,id);
  const card=shape ? {...raw,name:shape.name,effect:shape.effect,family:shape.family} : raw;
  const names: string[] = [];
  if(card.name==="桃" && exhausted(g)) names.push("杀","闪");
  if(g.scenario.training)variation(g,p,id,names);
  const rows=viewAs(p,id,card,g.scenario.cards[id],g.turn.seat===p.seat,q.kind==="rescue");
  return convertedFaces(id,card.name,rows,item(g,p,"weapon"),{
    reviewed:g.scenario.identity?.reviewed,using:q.kind==="play"||q.kind==="borrow",
    spent:p.equipment.weapon===id,
  },names,sources);
}

function materials(g: Game, p: Player, q: Prompt, sources?:ConversionIndex) {
  const list: { card: number; as?: string; materials?: number[] }[] = [];
  const ids = [...p.hand, ...p.storage];
  const forced=g.scenario.training && (has(p,"武神") || g.turn.fury && has(p,"龙怒"))?new Set<number>():null;
  const filter=g.scenario.identity&&faceFor(p.general?.versionKey);
  const key=weaponlessKey(p.general?.versionKey);
  const plain=!!key&&has(p,key)&&p.equipment.weapon===undefined;
  const alternate=plain || filter || listens(g.rules.rules,"@cardName")?new Map<number,Card>():null;
  const v=alternate?snapshot(g):undefined;
  for (const card of ids) {
    const raw=g.scenario.cards[card];
    const strike=forced?forcedStrike(g,p,card):undefined;
    if(strike){
      forced!.add(card);
      list.push(raw.name===strike?{card}:{card,as:strike});
      continue;
    }
    const normalized=normalizeStrike(plain,false,raw.name);
    const name=normalized!==raw.name?normalized:
      filter?convertFace(p,raw.name):v?aliasOf(g.rules.rules,v,p.seat,raw):raw.name;
    const shape=name===raw.name?undefined:g.scenario.cards.find(c=>c.name===name);
    if(shape)alternate!.set(card,shape);
    if(!exhausted(g) || (shape??raw).name!=="桃")list.push(shape?{card,as:shape.name}:{card});
  }
  const all=[...ids,...Object.values(p.equipment)];
  if(g.scenario.training && has(p,"龙魂"))dragonForms(g,p,all,list);
  for (const card of all) {
    if(forced?.has(card))continue;
    for (const as of conversions(g, p, card, q,alternate?.get(card),sources)) list.push({ card, as });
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
  if(g.paymentTracks)list.push(...conversionForms(g,p));
  return list;
}

export function responses(g: Game, q: Prompt,inputs?:readonly Material[],sources?:ConversionIndex): Action[] {
  if(g.scenario.training && q.kind==="rescue" && (!rescueAllowed(g,q.actor,q.target) || barred(g,q.actor,q.target)))return [];
  if(g.scenario.training && q.kind==="borrow" && barred(g,q.actor,q.target))return [];
  const p=g.players[q.actor],permit=permissions(g,q.actor);
  const use=replyUse(q.kind),ban=g.useRecord?.ban;
  const locked=g.scenario.training&&q.actor===g.turn.lockedHand;
  return (inputs??materials(g,p,q,sources)).filter(m => {
    if(q.kind==="evade"&&g.strikes&&denySuit(g,q.attack.strikeId,q.actor,m))return false;
    const ids=m.materials??[m.card];
    if(ids.some(id=>blockedMaterial(g,q.actor,id)))return false;
    if(use&&ids.some(id=>suitForbidden(g,p,id)||ban?.actor===q.actor&&ban.cards.includes(id)))return false;
    if(locked&&ids.some(id=>p.hand.includes(id)))return false;
    const card=def(g,m);
    if(!canRespond(q,card) || permit && !permit(q.kind==="rescue"?"save":"respond",card,m))return false;
    if(q.kind==="assist" && q.request.kind==="lordAttack"){
      const lord=g.players[q.request.actor],budget=slashBudget(g,lord);
      if(!allowed(g,lord.seat,"@canUse",card) || !budget.unlimited && g.turn.attacks>=budget.limit &&
          !extraSlash(g,lord,card,q.request.target))return false;
    }
    return true;
  })
    .map(m => ({ actor: q.actor, at: g.revision, type: "respond" as const, ...m }))
    .filter(a=>materialsAllowed(g,a));
}

function activeSkills(g: Game, p: Player) {
  const out: string[] = [];
  const ready = (name: string) => has(p, name) && !g.turn.flags.includes(name);
  out.push(...closingActions(g,p),...activeSets(g,p));
  out.push(...activeOffers(g,p));
  const payment=activePayment(g,p);if(payment)out.push(payment.key);
  const trial=activeTrial(g,p);if(trial)out.push(trial.key);
  const field=activeField(g,p);if(field)out.push(field);
  if(p.general?.versionKey)out.push(...alternateActive(g,p));
  const gift=activeGift(g,p);if(gift)out.push(gift);
  if(p.general?.versionKey)out.push(...challengeActions(g,p));
  const discounted=availableDiscount(g,p);if(discounted)out.push(discounted.key);
  out.push(...stockActions(g,p));
  const install=activeInstall(g,p);if(install)out.push(install.key);
  const matrix=matrixReady(g,p);if(matrix)out.push(matrix.key);
  out.push(...availableActions(g,p,"early"));
  if (g.scenario.training && ready("机捷") && g.drawPile.length+g.discardPile.length)out.push("机捷");
  if(g.scenario.training)activeTalents(g,p,out);
  out.push(...availableActions(g,p,"normal"),...availableActions(g,p,"equipment"));
  const request={kind:"lordAttack" as const,actor:p.seat,target:p.seat};
  const provider=recruitRule(g,request);
  if(provider && lordTargets(g,p).length && assistants(g,request).length)out.push(provider.key);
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

export function playChoices(g:Game,p:Player,inputs:readonly Material[],list:Action[],recast:boolean,sources?:ConversionIndex) {
  const stamp={actor:p.seat,at:g.revision},measure=distances(g),permit=permissions(g,p.seat);
  for (const material of inputs) {
    const { card } = material;
    const definition = def(g, material);
    const e = definition.effect;
    const play = { ...stamp, type: "play" as const, ...material };
    if (recast && e.kind === "status" && e.recast && (!permit || permit("recast",definition,material)))
      list.push({ ...stamp, type: "recast", card });
    if((material.materials??[card]).some(id=>blockedMaterial(g,p.seat,id)))continue;
    if((material.materials??[card]).some(id=>suitForbidden(g,p,id)))continue;
    if(g.useRecord?.ban.actor===p.seat && (material.materials??[card]).some(id=>g.useRecord!.ban.cards.includes(id)))continue;
    if(permit && !permit("use",definition,material))continue;
    const price=material.materials??card;
    const form=sources?.get({...play,target:null});
    const valid = targets(g, p, definition, price, measure,form?.outOfRange);
    const count=targetLimit(g,p,definition,price);
    for (const target of valid) {
      if (e.kind === "borrow" && target !== null) {
        for (const other of g.players) {
          if (other.seat === target || other.life !== "alive") continue;
          // The added target is chosen before paying for the trick. The
          // actual Slash is checked again when the armed player responds.
          if (g.scenario.identity?.reviewed) {
            if (prohibits(other,"杀","attack",other.hand.length)) continue;
          } else if (!canDuel(other) || (g.scenario.training && barred(g,target,other.seat)) ||
            (other === p && prohibits(p,"杀","attack",p.hand.length-Number(p.hand.includes(card))))) continue;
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
function enumerate(g: Game, sources?:ConversionIndex): Action[] {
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
    playChoices(g,p,materials(g,p,q,sources),list,true,sources);
    if(g.bookmark?.restricted===g.turn.number)for(let i=list.length-1;i>=0;i--){
      const a=list[i];
      if(a.type==="play" && (a.target!==null && !mayTarget(g,g.bookmark,a.target) || a.extra?.some(t=>!mayTarget(g,g.bookmark!,t)) ||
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
    list.push(...responses(g,q,undefined,sources));
    if(canDeclare(g,q))list.push({...stamp,type:"activate",name:"蛊惑"});
    if ((q.kind === "duel" || q.kind === "evade" || q.kind === "borrow") && assistants(g, q).length) {
      list.push({ ...stamp, type: "activate", name: recruitRule(g,q)!.key });
    }
    list.push({ ...stamp, type: "pass" });
  }
  return list.filter(a=>materialsAllowed(g,a));
}

export function legalActions(g:Game):Action[] {
  return enumerate(g);
}

/** Only expose forms surviving every gate, including payment, target,
 * quota and response checks. Never publish the candidate material list. */
export function legalMenu(g:Game):{actions:Action[]; conversions?:readonly Conversion[]} {
  if(!g.scenario.identity?.reviewed)return {actions:legalActions(g)};
  const sources=new ConversionIndex();
  const actions=enumerate(g,sources);
  const conversions=sources.legal(actions);
  return conversions.length?{actions,conversions}:{actions};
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
