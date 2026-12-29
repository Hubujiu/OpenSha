import {ruleIdentity} from "../../content/identity-pool.ts";
import { publicSkills,muted } from "../abilities/loadout.ts";
import { isInstalled } from "./pack.ts";
import { openingDraw } from "../contest/events.ts";
import { rule } from "../vm.ts";
import type { Card } from "../cards.ts";
import type { Game, Player, Trace } from "../model.ts";
import type { Binding, Guard, Key, Library, PublicSeat, Query, Rule, Signal, View, Who } from "./language.ts";

export const sameKey = (a:Key,b:Key) => a.id === b.id && a.owner === b.owner;
type SeatFacts = Parameters<typeof publicSkills>[0] & Pick<Player,"life"|"maxHp"|"equipment"|"linked"|"faceDown"|"partner">;

/** The owner can see both concealed picks. Neither binds a rule until reveal.
 * Project the same public identities from a game seat or a bot's visible seat. */
export function ruleSeat(p:SeatFacts,hand:number,cards:readonly Card[]):PublicSeat {
  return {
    alive:p.life !== "dead", hp:p.hp, cap:p.maxHp, hand, general:p.concealed?"":ruleIdentity(p.general),
    equipment:Object.values(p.equipment).map(id=>cards[id].name),
    skills:publicSkills(p),silenced:muted(p),
    linked:p.linked, faceDown:p.faceDown, partner:p.concealed?"":ruleIdentity(p.partner),
  };
}

export function snapshot(g:Game): View {
  const people = g.players.map(p=>ruleSeat(p,p.hand.length,g.scenario.cards));
  return {people,anchor:g.turn.seat,turn:g.turn.number,extra:g.turn.extra,marks:[...g.ruleMarks],stopped:g.result !== null,
    stock:g.drawPile.length+g.discardPile.length,processing:[...g.resolving],extras:[...g.extraTurns].reverse()};
}

export function signal(g:Game,t:Trace): Signal {
  const card = t.as ? g.scenario.cards.find(c=>c.name === t.as) :
    t.card == null ? null : g.scenario.cards[t.card];
  return {point:t.point, actor:t.actor, target:t.target ?? null, name:t.as ?? card?.name ?? "",
    family:card?.family ?? "", amount:t.amount ?? 0, card:t.card ?? null};
}
export function resolve(v:View,e:Signal,k:Key,w:Who): number|null {
  switch (w) {
    case "owner": return k.owner;
    case "actor": return e.actor;
    case "target": return e.target;
    case "current": return v.anchor;
    default: return w.seat.index;
  }
}
export function eligible(v:View,k:Key) { return !v.stopped && !!v.people[k.owner]?.alive; }

const knows=(p:PublicSeat,name:string)=>p.alive && !p.silenced && !!p.skills?.includes(name);

function binding(v:View,e:Signal,k:Key,w:Binding) {
  if (w === "every") return true;
  if (typeof w === "string" || "seat" in w) return k.owner === resolve(v,e,k,w);
  if ("general" in w) {
    const p=v.people[k.owner];
    return !p.silenced && (p.general===w.general.name || !!p.partner && p.partner===w.general.name);
  }
  if ("skill" in w) return knows(v.people[k.owner],w.skill.name);
  if ("equipment" in w) return v.people[k.owner].equipment.includes(w.equipment.name);
  return k.owner === e.actor && e.name === w.card.name;
}

export function testGuard(v:View,e:Signal,k:Key,g:Guard):boolean {
  if (g === "plainTurn") return !v.extra;
  if ("isCard" in g) return e.name === g.isCard.name;
  if ("family" in g) return e.family === g.family.name;
  if ("turnIs" in g) return v.turn === g.turnIs.n;
  if ("amountAtLeast" in g) return e.amount >= g.amountAtLeast.n;
  if ("unmarked" in g) return !v.marks.some(m=>m.owner === k.owner && m.id === g.unmarked.n);
  if ("marked" in g) return v.marks.some(m=>m.owner === k.owner && m.id === g.marked.n);
  const subject:{who:Who} = Object.values(g)[0];
  const s = resolve(v,e,k,subject.who);
  if (s == null) return false;
  if ("takesPart" in g) return e.actor === s || e.target === s;
  if ("isActor" in g) return e.actor === s;
  if ("isTarget" in g) return e.target === s;
  if ("isTurn" in g) return v.anchor === s;
  const p = v.people[s];
  if (!p) return false;
  if ("living" in g) return p.alive;
  if ("injured" in g) return p.alive && p.hp < p.cap;
  if ("linked" in g) return p.linked;
  if ("faceDown" in g) return p.faceDown;
  if ("hpAtMost" in g) return p.hp <= g.hpAtMost.n;
  if ("handAtLeast" in g) return p.hand >= g.handAtLeast.n;
  if ("hasSkill" in g) return knows(p,g.hasSkill.name);
  return p.equipment.includes(g.equipped.name);
}

export function enabled(r:Rule,v:View,e:Signal,k:Key,query=false) {
  return eligible(v,k) && (e.point !== "主动发动" || e.actor === k.owner && e.amount === k.id) && r.id === k.id && r.point === e.point && (r.replace !== null) === query &&
    binding(v,e,k,r.bindTo) && r.requireAll.every(g=>testGuard(v,e,k,g));
}

function raw(r:Rule,k:Key) {
  return [k.owner,k.id,r.order.layer,r.order.priority,+r.order.later];
}

type WindowOrder = { anchor:number; keys:Key[]; ordered:Key[] };
type Group = { rules:Rule[]; recent:WindowOrder[] };
type Index = { points:Map<string,Group>; ids:Map<number,Rule> };
const indexes = new WeakMap<Library,Index>();

function indexOf(book:Library) {
  let index = indexes.get(book);
  if (!index) {
    index = {points:new Map(),ids:new Map()};
    for (const r of book) {
      let group = index.points.get(r.point);
      if (!group) {
        group = {rules:[],recent:[]};
        index.points.set(r.point,group);
      }
      group.rules.push(r);
      index.ids.set(r.id,r);
    }
    // Only the decoder's deeply immutable registries may outlive this call.
    if (isInstalled(book)) indexes.set(book,index);
  }
  return index;
}
export const ruleById = (book:Library,id:number) => indexOf(book).ids.get(id)!;
export const listens = (book:Library,point:string) => indexOf(book).points.has(point);

function soleOwner(w:Binding,v:View,e:Signal):number|null|undefined {
  if (w === "actor") return e.actor;
  if (w === "target") return e.target;
  if (w === "current") return v.anchor;
  if (typeof w === "object") {
    if ("seat" in w) return w.seat.index;
    if ("card" in w) return e.actor;
  }
  return undefined;
}

/** Re-evaluate every live predicate. Only the sort can be reused, and only
 * for the same immutable book, point, anchor and exact sequence of keys.
 * No board, query answer or continuation survives in this cache. */
export function agenda(book:Library,v:View,e:Signal,blocked:readonly Key[]=[],query=false): Key[] {
  const index = indexOf(book), group = index.points.get(e.point);
  if (!group) return [];
  const keys:Key[] = [];
  for (const r of group.rules) {
    if ((r.replace !== null) !== query) continue;
    const single = soleOwner(r.bindTo,v,e);
    if (single === null) continue;
    const stop = single === undefined ? v.people.length : single+1;
    for (let owner=single ?? 0; owner<stop; owner++) {
      const k = {owner,id:r.id};
      if (blocked.length && blocked.some(a=>sameKey(k,a))) continue;
      if (enabled(r,v,e,k,query)) keys.push(k);
    }
  }
  if (keys.length < 2) return keys;
  for (const hit of group.recent) {
    if (hit.anchor === v.anchor && hit.keys.length === keys.length &&
        keys.every((k,i)=>sameKey(k,hit.keys[i]))) return hit.ordered.slice();
  }
  const found = keys.map(key=>({key:Object.freeze(key),raw:raw(index.ids.get(key.id)!,key)}));
  found.sort((x,y)=>sameKey(x.key,y.key) ? 0 : rule("ruleOrder",v.anchor,+query,...x.raw,...y.raw) ? -1 : 1);
  const ordered = found.map(a=>a.key);
  if (isInstalled(book)) {
    group.recent.unshift({anchor:v.anchor,keys,ordered});
    if (group.recent.length>8) group.recent.pop();
  }
  return ordered.slice();
}

export function modify(book:Library,v:View,e:Signal,lo:number,hi:number) {
  const keys = agenda(book,v,e,[],true);
  const ids = indexOf(book).ids;
  let base:number|undefined, add = 0;
  for (const key of keys) {
    const edit = ids.get(key.id)!.replace!;
    if ("set" in edit) base ??= edit.set.n;
    else if ("add" in edit) add += edit.add.n;
    else if ("floor" in edit) lo = rule("clamp",lo,hi,edit.floor.n);
    else if ("ceiling" in edit) hi = rule("clamp",lo,hi,edit.ceiling.n);
    else lo = hi = rule("clamp",lo,hi,edit.fix.n);
  }
  return {keys,result:rule("clamp",lo,hi,(base ?? e.amount)+add)};
}

/** A quota has a real unbounded case. Additions and floors cannot turn
 * that case into a finite sentinel; a setter, ceiling or fixed bound can.
 * Every cut uses the existing priority order and preserves earlier cuts. */
export function quota(book:Library,v:View,e:Signal,unlimited:boolean) {
  const keys=agenda(book,v,e,[],true),ids=indexOf(book).ids;
  let base:number|undefined,add=0,lo=0,hi=65535,upper=false;
  for(const key of keys){
    const edit=ids.get(key.id)!.replace!;
    if("set" in edit)base??=edit.set.n;
    else if("add" in edit)add+=edit.add.n;
    else if("floor" in edit)lo=rule("clamp",lo,hi,edit.floor.n);
    else if("ceiling" in edit){hi=rule("clamp",lo,hi,edit.ceiling.n);upper=true;}
    else {lo=hi=rule("clamp",lo,hi,edit.fix.n);upper=true;}
  }
  const result:number|null=unlimited && base===undefined ? upper?hi:null :
    rule("clamp",lo,hi,(base??e.amount)+add);
  return {keys,result};
}

export function queryEvent(point:Query,actor:number,target:number|null,amount:number):Signal {
  return {point,actor,target,name:"",family:"",amount,card:null};
}
/** Remove consumed equipment before collecting either its binding or
 * a guard about it. Do not mutate a view shared by other candidates. */
export function afterPayment(v:View,seat:number,equipment:string[]):View {
  const people=v.people.slice();
  people[seat]={...v.people[seat],equipment};
  return {...v,people};
}

export function statQuery(book:Library,view:View,point:"@reach"|"@handLimit",seat:number,base:number) {
  return modify(book,view,queryEvent(point,seat,null,base),1,65535).result;
}
export function distanceQuery(book:Library,view:View,from:number,to:number,base:number) {
  return modify(book,view,queryEvent("@distance",from,to,base),1,65535).result;
}

/** Only use at an actual resolution, never during enumeration of UI hints. */
export function resolveQuery(g:Game,event:Signal,lo:number,hi:number) {
  if (!listens(g.rules.rules,event.point)) return rule("clamp",lo,hi,event.amount);
  const view = snapshot(g);
  const result = modify(g.rules.rules,view,event,lo,hi).result;
  g.journal.push({query:{view,event,lo,hi,result}});
  return result;
}

export function drawCount(g:Game) {
  return resolveQuery(g,queryEvent("@drawCount",g.turn.seat,null,openingDraw(g)),0,g.scenario.cards.length);
}


export const activeName = (id:number) => "rule#" + id;
export function activeEvent(actor:number,id:number):Signal {
  return {point:"主动发动", actor, target:null, name:"", family:"", amount:id, card:null};
}
export function canInvoke(r:Rule,actor:number,view:View,flags:readonly string[]) {
  return r.point === "主动发动" && !flags.includes(activeName(r.id)) && actor === view.anchor &&
    enabled(r,view,activeEvent(actor,r.id),{id:r.id,owner:actor});
}
export function activeRules(g:Game,actor:number) {
  if (!listens(g.rules.rules,"主动发动")) return [];
  const v = snapshot(g);
  return g.rules.rules.filter(r=>canInvoke(r,actor,v,g.turn.flags));
}
