import type { Effect, Game, Trace, Use } from "./model.ts";
import { activationStage } from "./ruleset/activation.ts";
import type { Key, Note, Operation, Program, Signal, View } from "./ruleset/language.ts";
import { ruleById, listens, agenda, eligible, enabled, resolve, resolveQuery, sameKey, signal, snapshot, testGuard } from "./ruleset/core.ts";

/** Explicit continuations of OpenSha.Ruleset.dispatch. No procedure, live
 * state reference, or externally injectable Effect appears in a pack. */
export type BusFrame =
  | { op:"open" | "close"; event:Signal; root:boolean }
  | { op:"enter"; event:Signal; key:Key }
  | { op:"return"; key:Key }
  | { op:"eval"; event:Signal; key:Key; body:Program }
  | { op:"answer"; event:Signal; key:Key; yes:boolean; body:Program }
  | { op:"output" };

const job = (frame:BusFrame):Effect => ({kind:"bus",frame});
const push = (g:Game,frame:BusFrame) => g.stack.push(job(frame));
const log = (g:Game,note:Note) => g.journal.push({step:{label:{automatic:{note}}}});
const title = (g:Game,id:number) => g.rules.labels.find(x=>x.id === id)?.title ?? "规则 " + id;

export function dispatch(g:Game,event:Trace) {
  if (!listens(g.rules.rules,event.point)) return;
  push(g,{op:"open",event:signal(g,event),root:true});
}

export function recordTarget(g:Game,use:Use) {
  if (use.target == null || !listens(g.rules.rules,"@target")) return;
  const e = signal(g,{...use,point:"成为目标时",amount:1});
  if (resolveQuery(g,{...e,point:"@target"},0,1)) return;
  // Only the continuation for THIS target may be cancelled. Its siblings,
  // single cost, and use-level closing timing are distinct records.
  g.stack = g.stack.filter(f=>!((f.kind === "target" || f.kind === "time") && f.use === use));
}

function primitive(g:Game,v:View,e:Signal,k:Key,o:Operation) {
  log(g,{execute:{key:k,effect:o}});
  if (typeof o === "object" && "signal" in o) {
    push(g,{op:"open",root:false,event:{...e,point:"signal/" + o.signal.name as `signal/${string}`,actor:k.owner}});
    return;
  }
  // The return marker lies below the entire native operation, including
  // any damage, judgement or rescue windows it may need.
  push(g,{op:"output"});
  if (o === "announce") {
    g.stack.push({kind:"logSkill",actor:k.owner,name:title(g,k.id)});
    return;
  }
  if ("activationStage" in o) {
    const next=activationStage(g,e,k,o.activationStage);
    if(next&&listens(g.rules.rules,next.point))push(g,{op:"open",root:true,event:next});
    return;
  }
  if ("mark" in o) {
    const m = {owner:k.owner,id:o.mark.n};
    if (!g.ruleMarks.some(x=>sameKey(x,m))) g.ruleMarks.unshift(m);
    return;
  }
  const target = resolve(v,e,k,Object.values(o)[0].who);
  if (target == null || !g.players[target] || g.players[target].life === "dead") return;
  const actor = target;
  if ("draw" in o) g.stack.push({kind:"draw",actor,count:o.draw.n});
  else if ("heal" in o) g.stack.push({kind:"heal",actor,amount:o.heal.n});
  else if ("damage" in o) g.stack.push({kind:"damage",source:k.owner,target,damage:o.damage.n,
    nature:o.damage.element,spread:true});
  else if ("loseHp" in o) g.stack.push({kind:"loseHp",target,amount:o.loseHp.n});
  else if ("loseMaxHp" in o) g.stack.push({kind:"loseMaxHp",target,amount:o.loseMaxHp.n});
  else if ("extraTurn" in o) {
    if (!g.turn.extra) g.stack.push({kind:"extraTurn",target});
  } else if ("takeJudgement" in o && e.point === "判定牌生效后" && e.card != null &&
      g.resolving.includes(e.card)) g.stack.push({kind:"gain",actor,card:e.card});
}

function interpret(g:Game,event:Signal,key:Key,body:Program) {
  if (body === "skip") return;
  const later = (code:Program)=>push(g,{op:"eval",event,key,body:code});
  if ("seq" in body) {
    later(body.seq.rest);
    later(body.seq.first);
    return;
  }
  const v = snapshot(g);
  if ("branch" in body) {
    later(testGuard(v,event,key,body.branch.test) ? body.branch.yes : body.branch.no);
    return;
  }
  if (!eligible(v,key)) return;
  if ("act" in body) {
    primitive(g,v,event,key,body.act.effect);
    return;
  }
  const option = (yes:boolean)=>({label:yes ? "发动" : "放弃",priority:yes ? 1 : 0,
    steps:[job({op:"answer",event,key,yes,body:yes ? body.ask.yes : body.ask.no})]});
  g.prompt = {kind:"pick",actor:key.owner,title:title(g,key.id),options:[option(true),option(false)]};
}

export function runFrame(g:Game,f:BusFrame) {
  const book = g.rules.rules;
  switch (f.op) {
    case "open": {
      const {event,root} = f;
      const initial = snapshot(g);
      const active = g.stack.flatMap(x=>x.kind === "bus" && x.frame.op === "return" ? [x.frame.key] : []);
      const keys = agenda(book,initial,event,active);
      if (root) g.journal.push({begin:{initial,event}});
      log(g,{opened:{event,anchor:initial.anchor,keys}});
      push(g,{op:"close",event,root});
      for (let j=keys.length-1;j>=0;j--) push(g,{op:"enter",event,key:keys[j]});
      break;
    }
    case "enter": {
      const {key,event} = f;
      const r = ruleById(book,key.id);
      if (!enabled(r,snapshot(g),event,key)) {
        log(g,{omitted:{key}});
        break;
      }
      log(g,{entered:{key}});
      push(g,{op:"return",key});
      push(g,{op:"eval",event,key,body:r.body});
      break;
    }
    case "eval": interpret(g,f.event,f.key,f.body); break;
    case "answer":
      g.journal.push({step:{label:{answer:{key:f.key,yes:f.yes}}}});
      interpret(g,f.event,f.key,f.body);
      break;
    case "output": g.journal.push({output:{view:snapshot(g)}}); break;
    case "return": log(g,{returned:{key:f.key}}); break;
    case "close":
      log(g,{closed:{event:f.event}});
      if (f.root) g.journal.push("finish");
      break;
  }
}

/** Terminal state still has to acknowledge the issuing operation and
 * unwind every *opened* window. No unstarted native job may run. */
export function unwind(g:Game) {
  while (g.stack.length) {
    const e = g.stack.pop()!;
    if (e.kind === "bus" && e.frame.op !== "open") runFrame(g,e.frame);
  }
}
