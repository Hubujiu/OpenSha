import { enqueueEffects, popEffect, replaceEffect, retainEffects } from "./atomic/stack.ts";
import {expectedResult,requireResult} from "./atomic/projection.ts";
import { writeRuleMark } from "./atomic/apply.ts";
import { lowerOperation } from "./atomic/lower.ts";
import type { Effect, Game, Trace, Use } from "./model.ts";
import type { Key, Note, Operation, Program, Signal, View } from "./ruleset/language.ts";
import { ruleById, listens, agenda, eligible, enabled, resolveQuery, signal, snapshot, testGuard } from "./ruleset/core.ts";

/** Explicit continuations of OpenSha.Ruleset.dispatch. No procedure, live
 * state reference, or externally injectable Effect appears in a pack. */
export type BusFrame =
  | { op:"open" | "close"; event:Signal; root:boolean }
  | { op:"enter"; event:Signal; key:Key }
  | { op:"return"; key:Key }
  | { op:"eval"; event:Signal; key:Key; body:Program }
  | { op:"answer"; event:Signal; key:Key; yes:boolean; body:Program }
  | { op:"output"; expected?:View };

const job = (frame:BusFrame):Effect => ({kind:"bus",frame});
const push = (g:Game,frame:BusFrame) => enqueueEffects(g,job(frame));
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
  retainEffects(g,f=>!((f.kind === "target" || f.kind === "time") && f.use === use));
}

function primitive(g:Game,v:View,e:Signal,k:Key,o:Operation) {
  log(g,{execute:{key:k,effect:o}});
  const plan=lowerOperation(v,e,k,o,title(g,k.id));
  if (plan.kind==="signal") {
    push(g,{op:"open",root:false,event:plan.event});
    return;
  }
  const expected=expectedResult(v,e,k,o);
  if(plan.kind==="effects"&&plan.steps.length){
    if(plan.steps.length!==1)throw Error("Ambiguous primitive settlement");
    push(g,expected?{op:"output",expected}:{op:"output"});
    enqueueEffects(g,plan.steps[0]);
    return;
  }
  push(g,{op:"output"});
  if(plan.kind==="mark")writeRuleMark(g,plan.key);
  if(expected)requireResult(expected,snapshot(g));
}

// Consume the postcondition on the local branch. A fork can share stack
// entries with an older save, so never edit a suspended frame in place.
export function takeExpectation(g:Game):View|undefined{
  const parent=g.stack.at(-1);
  if(parent?.kind!=="bus"||parent.frame.op!=="output"||!parent.frame.expected)return;
  replaceEffect(g,g.stack.length-1,job({op:"output"}));
  return parent.frame.expected;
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
    case "output":
      if(f.expected)throw Error("Missing primitive settlement");
      g.journal.push({output:{view:snapshot(g)}});
      break;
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
    const e = popEffect(g)!;
    if (e.kind === "bus" && e.frame.op !== "open") runFrame(g,e.frame);
  }
}
