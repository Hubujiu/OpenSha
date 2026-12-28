import type { Card, Scenario, Suit } from "../cards.ts";
import { aliases, basePack, roster, ruleGates, ruleQueries, ruleTimings } from "../generated.ts";
import { planFor } from "../contest/types.ts";
import type { Binding, Caption, Edit, Guard, Operation, Pack, Program, Rule } from "./language.ts";

type Fields = Record<string, unknown>;
const maxId = 2147483647;
const layers = ["general","equipment","card","base"] as const;
function fail(where:string): never { throw new Error("Invalid rule pack · " + where); }
function fields(x:unknown, keys:string): Fields {
  if (!x || typeof x !== "object" || Array.isArray(x) ||
      Object.keys(x).sort().join(" ") !== keys || Object.keys(x).some(k => k.includes(" "))) fail(keys);
  return x as Fields;
}
function tag(x:unknown): [string, unknown] {
  if (!x || typeof x !== "object" || Array.isArray(x) || Object.keys(x).length !== 1) fail("variant");
  const key = Object.keys(x)[0];
  return [key,(x as Fields)[key]];
}
function list(x:unknown, max:number): unknown[] {
  if (!Array.isArray(x) || x.length > max) fail("list");
  return x;
}
function integer(n:unknown, lo=0, hi=maxId): number {
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < lo || n > hi) fail("number");
  return n;
}
function text(x:unknown, min=1, max=80): string {
  if (typeof x !== "string") fail("string");
  const n = [...x].length;
  if (n < min || n > max) fail("text length");
  return x;
}
function who(w:unknown, layer?:number) {
  if (typeof w === "string") {
    if (!["actor","target","current",layer == null ? "owner" : "every"].includes(w)) fail("subject");
    return;
  }
  const [op,d] = tag(w);
  if (op === "seat") { integer(fields(d,"index").index,0,65535); return; }
  if (layer == null || layer > 2 || (op !== layers[layer] && !(layer===0 && op==="skill"))) fail("binding layer");
  text(fields(d,"name").name);
}
function guard(x:unknown) {
  if (x === "plainTurn") return;
  const [g,data] = tag(x);
  if (["living","injured","linked","faceDown","takesPart","isActor","isTurn","isTarget"].includes(g)) {
    who(fields(data,"who").who);
  } else if (g === "hpAtMost" || g === "handAtLeast") {
    const d = fields(data,"n who");
    who(d.who); integer(d.n,g === "hpAtMost" ? -65535 : 0,65535);
  } else if (g === "equipped" || g === "hasSkill") {
    const d = fields(data,"name who");
    who(d.who); text(d.name);
  } else if (g === "isCard" || g === "family") text(fields(data,"name").name);
  else if (["turnIs","amountAtLeast","marked","unmarked"].includes(g)) integer(fields(data,"n").n);
  else fail("predicate " + g);
}
function operation(x:unknown, point:string, id:number) {
  if (x === "announce") return;
  const [op,data] = tag(x);
  if (op === "mark") { if (integer(fields(data,"n").n) !== id) fail("foreign marker"); return; }
  // The mandatory discard boundary must not yield or change the hand/HP.
  if (point === "discard" || point === "出牌阶段结束时") fail("discard effect");
  if (["draw","heal","loseHp","loseMaxHp","damage"].includes(op)) {
    const d = fields(data,op === "damage" ? "element n who" : "n who");
    who(d.who); integer(d.n,1,255);
    if (op === "damage" && !["normal","fire","thunder"].includes(text(d.element))) fail("damage type");
  } else if (op === "extraTurn" || op === "takeJudgement" && point === "判定牌生效后") {
    who(fields(data,"who").who);
  } else if (op === "activationStage") {
    const d=fields(data,"skill stage who");
    if (!["log","enter","finish"].includes(text(d.stage)) || !["actor","owner"].includes(text(d.who))) fail("activation stage");
    text(d.skill);
  } else if (op === "signal") text(fields(data,"name").name);
  else fail("operation " + op);
}
function body(x:unknown, point:string, id:number, depth=1): number {
  if (depth > 48) fail("program depth");
  if (x === "skip") return 1;
  const [op,data] = tag(x);
  if (op === "act") { operation(fields(data,"effect").effect,point,id); return 1; }
  if (op === "seq") {
    const d = fields(data,"first rest");
    return 1 + body(d.first,point,id,depth+1) + body(d.rest,point,id,depth+1);
  }
  if (op === "branch" || op === "ask" && point !== "discard" && point !== "出牌阶段结束时") {
    const d = fields(data,op === "branch" ? "no test yes" : "no yes");
    if (op === "branch") guard(d.test);
    return 1 + body(d.yes,point,id,depth+1) + body(d.no,point,id,depth+1);
  }
  return fail("program " + op);
}
function hasActivation(p:Program):boolean {
  if(p==="skip")return false;
  if("act" in p)return typeof p.act.effect==="object" && "activationStage" in p.act.effect;
  if("seq" in p)return hasActivation(p.seq.first)||hasActivation(p.seq.rest);
  if("branch" in p)return hasActivation(p.branch.yes)||hasActivation(p.branch.no);
  return hasActivation(p.ask.yes)||hasActivation(p.ask.no);
}
function activationForm(r:Rule) {
  if(!hasActivation(r.body))return;
  const p=r.body;
  if(typeof p!=="object"||!("ask" in p)||p.ask.no!=="skip"||
      typeof r.bindTo!=="object"||!("skill" in r.bindTo)||
      ["主动发动","登场","回合开始时","轮次开始时","回合结束时"].includes(r.point)||
      !r.requireAll.some(g=>typeof g==="object"&&"unmarked" in g&&g.unmarked.n===r.id))fail("activation domain");
  const split=(t:Program)=>{
    if(typeof t!=="object"||!("seq" in t))fail("activation sequence");
    return t.seq;
  };
  const stage=(t:Program,want:string)=>{
    if(typeof t!=="object"||!("act" in t)||typeof t.act.effect!=="object"||!("activationStage" in t.act.effect)||
      t.act.effect.activationStage.stage!==want)fail("activation stage sequence");
    return t.act.effect.activationStage;
  };
  const a=split(p.ask.yes),log=stage(a.first,"log"),b=split(a.rest),c=split(b.rest),enter=stage(c.first,"enter"),d=split(c.rest),finish=stage(d.rest,"finish");
  if(typeof b.first!=="object"||!("act" in b.first)||typeof b.first.act.effect!=="object"||
     !("mark" in b.first.act.effect)||b.first.act.effect.mark.n!==r.id||
     log.skill!==r.bindTo.skill.name||enter.skill!==log.skill||finish.skill!==log.skill||
     enter.who!==log.who||finish.who!==log.who||hasActivation(d.first))fail("activation binding");
}
function checkRule(x:unknown): number {
  const r = fields(x,"bindTo body id order point replace requireAll");
  const p = fields(r.order,"later layer priority");
  who(r.bindTo,integer(p.layer,0,3));
  integer(p.priority,-65535,65535);
  if (typeof p.later !== "boolean") fail("later");
  for (const g of list(r.requireAll,32)) {
    guard(g);
    if(["@handLimit","@ignoredHand","@discardable"].includes(String(r.point)) && g!=="plainTurn" &&
        ["handAtLeast","marked","unmarked"].includes(tag(g)[0]))fail("unstable discard limit");
  }
  const point = text(r.point,1,87);
  if (r.replace !== null) {
    if (!ruleQueries.some(q=>q === point) || p.later || r.body !== "skip") fail("modifier context");
    const [op,data] = tag(r.replace);
    const n = integer(fields(data,"n").n,-65535,65535);
    if (!["set","add","fix","floor","ceiling"].includes(op) ||
        point==="@cardName" && (!["set","fix"].includes(op) || n<0 || n>aliases.length) ||
        ruleGates.some(g=>g===point) && (!["set","fix"].includes(op) || (n !== 0 && n !== 1))) fail("modifier");
  } else {
    if (point.startsWith("signal/")) text(point.slice(7));
    else if (!ruleTimings.some(t=>t === point)) fail("timing " + point);
    if (body(r.body,point,integer(r.id,1)) > 256) fail("program size");
    activationForm(r as unknown as Rule);
  }
  return integer(r.id,1);
}
function lock(x:unknown) {
  if (x && typeof x === "object" && !Object.isFrozen(x)) {
    for (const v of Object.values(x)) lock(v);
    Object.freeze(x);
  }
}
const installed = new WeakSet<object>();
export const isInstalled = (rules:object) => installed.has(rules);
const immutable = new WeakSet<Scenario>();
/** Opt in only for data created here or by a built-in scenario factory.
 * A shallow Object.freeze on caller-owned options is not enough. */
export function sealScenario<T extends Scenario>(s:T):T {
  const visit=(value:unknown)=>{
    if (!value || typeof value !== "object" || sealed.has(value)) return;
    for(const child of Object.values(value)) visit(child);
    Object.freeze(value);
    sealed.add(value);
  };
  visit(s);
  immutable.add(s);
  return s;
}
const sealed = new WeakSet<object>();
function validate(x:unknown): Pack {
  const p = fields(x,"labels rules version");
  if (p.version !== 1) fail("schema");
  const ids = new Set<number>(), titles = new Set<number>();
  for (const r of list(p.rules,1024)) {
    const id = checkRule(r);
    if (ids.has(id)) fail("duplicate id " + id);
    ids.add(id);
  }
  for (const label of list(p.labels,1024)) {
    const c = fields(label,"description id title");
    const id = integer(c.id,1);
    if (!ids.has(id) || titles.has(id)) fail("label " + id);
    text(c.title); text(c.description,0,4096);
    titles.add(id);
  }
  const pack = x as Pack;
  const ordered = {version:pack.version, rules:[...pack.rules].sort((a,b)=>a.id-b.id),
    labels:[...pack.labels].sort((a,b)=>a.id-b.id)};
  lock(ordered);
  installed.add(ordered.rules);
  return ordered;
}
const empty = validate({version:1, rules:[], labels:[]});
const standard = validate(basePack);

/** Only a local JSON string crosses the content boundary. No live object
 * supplied by an extension ever receives the engine or a callback. */
export function readPack(source:string): Pack {
  if (typeof source !== "string" || source.length > 2_000_000) fail("source");
  return validate(JSON.parse(source));
}
export function loadPack(identity:boolean, source?:string): Pack {
  if (source === undefined) return identity ? standard : empty;
  const added = readPack(source);
  if (!identity) return added;
  return validate({version:1, rules:[...standard.rules,...added.rules], labels:[...standard.labels,...added.labels]});
}

/** Full executable identity. A hash is unnecessary. Text, JSON key order
 * and the order of rule declarations have no influence on saved choices. */
function canonical(x:unknown): string {
  if (Array.isArray(x)) return "[" + x.map(canonical).join(",") + "]";
  if (!x || typeof x !== "object") return JSON.stringify(x);
  return "{" + Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical((x as Fields)[k])).join(",") + "}";
}
export const programId = (pack:Pack) => canonical(pack.rules);

export const actOn = (effect:Operation):Program => ({act:{effect}});
export const askOwner = (yes:Program,no:Program="skip"):Program => ({ask:{yes,no}});
export const when = (test:Guard,yes:Program,no:Program="skip"):Program => ({branch:{test,yes,no}});
export function sequence(...steps:Program[]): Program {
  if (!steps.length) return "skip";
  return steps.reduceRight<Program>((rest,first)=>rest === "skip" ? first : {seq:{first,rest}},"skip");
}

/** Card-name edits use checked indices, never executable strings. */
export function asFace(name:typeof aliases[number]){
  return {fix:{n:aliases.indexOf(name)+1}};
}
export type Definition = {
  id:number; title:string; description?:string; point:Rule["point"]; bindTo:Binding;
  layer?:typeof layers[number]; priority?:number; later?:boolean; requireAll?:Guard[];
  body?:Program; replace?:Edit;
};
/** Convenience for project authors. Its output is a normal JSON pack. */
export function definePack(defs:readonly Definition[]): string {
  const rules:Rule[] = [], labels:Caption[] = [];
  for (const d of defs) {
    const id = d.id, w = d.bindTo;
    const layer = d.layer ? layers.indexOf(d.layer) : typeof w === "object" && "card" in w ? 2 :
      typeof w === "object" && "equipment" in w ? 1 : 0;
    rules.push({id, point:d.point, bindTo:w, order:{layer,priority:d.priority ?? 0,later:d.later ?? false},
      requireAll:d.requireAll ?? [], replace:d.replace ?? null, body:d.body ?? "skip"});
    labels.push({id,title:d.title,description:d.description ?? ""});
  }
  return JSON.stringify(readPack(JSON.stringify({version:1,rules,labels})));
}


/** A portable table for new physical cards and heroes. Only the data below
 * crosses the boundary: no input can supply native Behaviour, skills or code.
 * The separate identity edition retains its certified 162-card manifest. */
export function readTable(source:string): Scenario {
  if (typeof source !== "string" || source.length > 2_000_000) fail("table source");
  const a = fields(JSON.parse(source),"cards drawCount id initialHand pack seats version");
  if (a.version !== 1) fail("table version");
  const seats = list(a.seats,64).map(v=>{
    const extended=!!v && typeof v==="object" && "skills" in v;
    const s = fields(v,extended?"hp name skills team":"hp name team");
    const portable=extended?list(s.skills,128).map(name=>text(name)):[];
    if(new Set(portable).size!==portable.length)fail("duplicate skill");
    const team = integer(s.team), hp = integer(s.hp,1,255), name = text(s.name);
    return {team,maxHp:hp,general:{name,hp,gender:"男" as const,faction:"群" as const,skills:[],...(portable.length?{portable}:{})}};
  });
  if (new Set(seats.map(p=>p.team)).size < 2) fail("teams");
  const pack = validate(a.pack);
  const cards:Card[] = [];
  const names = new Set<string>();
  for (const item of list(a.cards,4096)) {
    const face = fields(item,"aim copies name");
    const name = text(face.name), aim = face.aim;
    if (names.has(name) || !pack.rules.some(r=>r.point === "卡牌效果" && typeof r.bindTo === "object" &&
        "card" in r.bindTo && r.bindTo.card.name === name && r.body !== "skip")) fail("card definition " + name);
    names.add(name);
    if (aim !== "self" && aim !== "any" && aim !== "other" && aim !== "allOthers") fail("aim");
    const copies = list(face.copies,65535);
    if (!copies.length || cards.length + copies.length > 65535) fail("physical cards");
    for (const copy of copies) {
      const c = fields(copy,"rank suit"), rank = integer(c.rank,1,13);
      const suit = text(c.suit) as Suit;
      if (!["♠","♣","♥","♦"].includes(suit)) fail("suit");
      cards.push({name,suit,rank,effect:{kind:"program",aim}});
    }
  }
  const initialHand = integer(a.initialHand,0,65535), drawCount = integer(a.drawCount,0,65535);
  if (!cards.length || initialHand * seats.length > cards.length) fail("insufficient deck");
  const table = {id:text(a.id),seats,cards,initialHand,drawCount,rulePack:JSON.stringify(pack),attackLimit:1,baseRange:1};
  return sealScenario(table);
}

/** Content affecting legal play is part of the save identity. The rule
 * caption table is deliberately excluded. */
export function scenarioId(s:Scenario,pack:Pack): string {
  const {rulePack:source,...game} = s;
  return canonical({game,rules:pack.rules});
}

// A lossless, deterministic dictionary. Strings and compound values have
// backward references. Numbers are inline. Objects and lists cannot collide.
// Only compare to an independently reconstructed dictionary on restore.
const identities = new WeakMap<Scenario,WeakMap<Pack,string>>();
export function saveIdentity(s:Scenario,pack:Pack):string {
  const cacheable=immutable.has(s) && isInstalled(pack.rules) && Object.isFrozen(pack);
  let cache=cacheable ? identities.get(s) : undefined;
  const cached=cache?.get(pack);
  if(cached!==undefined) return cached;
  const identity=saveDictionary(s,pack,s.contest==="court");
  if(cacheable){
    if(!cache) identities.set(s,cache=new WeakMap());
    cache.set(pack,identity);
  }
  return identity;
}

/** Only the original 明忠 table can migrate its old rule dictionary. */
export function legacyCourtIdentity(s:Scenario,pack:Pack) {
  if(s.contest==="court" && s.id==="contest-1-court")return saveDictionary(s,pack,false);
}

function saveDictionary(s:Scenario,pack:Pack,publicLordPenalty:boolean):string {
  const codes=new Map<string,string>(), entries:string[]=[];
  function ref(value:unknown):string {
    if (value===undefined) return "u";
    if (value===null || typeof value==="boolean" || typeof value==="number") return JSON.stringify(value);
    const key=typeof value==="string" ? JSON.stringify(value)
      : Array.isArray(value) ? "["+value.map(ref).join(",")+"]"
      : "{"+Object.keys(value as object).sort().map(k=>ref(k)+":"+ref((value as Fields)[k])).join(",")+"}";
    const hit=codes.get(key);
    if(hit) return hit;
    const code="$"+entries.length.toString(36);
    codes.set(key,code);
    entries.push(key);
    return code;
  }
  const {rulePack:_,...game}=s;
  const root=ref(s.contest ? [game,pack.rules,planFor(s.contest),roster,
    ...(publicLordPenalty ? ["publicLordPenalty"] : [])] : [game,pack.rules]);
  return entries.join("\n")+"\n"+root;
}
