import {wireCode,decodeTag} from "./skill-dsl/progress-book.ts";
import { saveIdentity } from "./ruleset/pack.ts";
import type { Scenario } from "./cards.ts";
import { transition, createGame } from "./game.ts";
import type { Action, Game } from "./model.ts";

export interface Match {
  state: Game;
  moves: readonly Action[];
}

// Retain commands, never old game states. Branching copies at most the
// unfinished page. Consumers asking for the full public array get a frozen
// snapshot, while local autosave can use the cached serialized pages.
type History = {previous?:History; rows:readonly Action[]; json?:string};
const pages=new WeakMap<Match,History>();
const pageSize=32;
// Storage pages are a serialization optimization. Schedule fewer transitions
// per turn of the UI event loop, including replays shorter than one page.
const restoreBatchSize=12;
function protect(a:Action) {
  if((a.type==="play" || a.type==="respond") && a.materials)Object.freeze(a.materials);
  if(a.type==="play" && a.extra)Object.freeze(a.extra);
  return Object.freeze(a);
}
function append(h:History,a:Action):History {
  const next=protect(a);
  if(h.rows.length===pageSize)return {previous:h,rows:[next]};
  const partial:History={previous:h.previous,rows:[...h.rows,next]};
  if(h.json!==undefined)partial.json=(h.json?h.json+",":"")+JSON.stringify(row(next));
  return partial;
}
function sequence(h:History) {
  const xs:History[]=[];
  for(let x:History|undefined=h;x;x=x.previous)xs.push(x);
  return xs.reverse();
}
function replay(state:Game,h:History):Match {
  let full:readonly Action[]|undefined;
  const m:Match={state,get moves(){
    return full??=Object.freeze(sequence(h).flatMap(x=>x.rows));
  }};
  pages.set(m,h);
  return Object.freeze(m);
}

export function newMatch(scenario: Scenario, seed: number): Match {
  return replay(createGame(scenario,seed),{rows:[]});
}

export function submit(match: Match, action: Action): Match {
  const next=transition(match.state,action);
  const h=pages.get(match);
  // Structural callers can pass their own mutable Match. Never cache its history.
  return h ? replay(next.state,append(h,next.action)) : {state:next.state,moves:[...match.moves,next.action]};
}

export type Submission =
  | { accepted:true; match:Match }
  | { accepted:false; match:Match; reason:string };

/** Transactional front end for callers that want the rollback semantics
 * of Kernel.commit. A rejection appends neither a move nor a revision. */
export function trySubmit(match: Match, action: Action): Submission {
  try {
    return {accepted:true,match:submit(match,action)};
  } catch (error) {
    return {accepted:false,match,reason:error instanceof Error ? error.message : String(error)};
  }
}

// A save records choices, not arbitrary snapshots or executable callbacks.
// Replaying also reconstructs pending responses and the exact PRNG state.
export const SAVE_VERSION = 4;
// Keep the original seat and stamp. Do not encode by index into a list of
// legal moves, whose order could change with a presentation update.
function row(a:Action) {
  switch(a.type) {
    case "choose": return [a.at,a.actor,0,a.index];
    case "activate": return [a.at,a.actor,1,a.name];
    case "play": return [a.at,a.actor,wireCode(a.type,a.via),a.card,a.target,a.as??null,a.extra??null,a.materials??null];
    case "recast": return [a.at,a.actor,3,a.card];
    case "end": return [a.at,a.actor,4];
    case "discard": return [a.at,a.actor,5,a.card];
    case "respond": return [a.at,a.actor,wireCode(a.type,a.via),a.card,a.as??null,a.materials??null];
    case "pass": return [a.at,a.actor,7];
  }
}
function unpack(v:unknown):Action {
  if (!Array.isArray(v) || v.length<3 || v.length>8) throw new Error("Invalid move");
  const [at,actor,tag,card,target,as,extra,materials]=v;
  const source=decodeTag(tag);
  switch(source?(source.kind==="play"?2:6):tag) {
    case 0:return {at,actor,type:"choose",index:card};
    case 1:return {at,actor,type:"activate",name:card};
    case 2:return {at,actor,type:"play",...(source?{via:source.via}:{}),card,target,as:as??undefined,extra:extra??undefined,materials:materials??undefined};
    case 3:return {at,actor,type:"recast",card};
    case 4:return {at,actor,type:"end"};
    case 5:return {at,actor,type:"discard",card};
    case 6:return {at,actor,type:"respond",...(source?{via:source.via}:{}),card,as:target??undefined,materials:as??undefined};
    case 7:return {at,actor,type:"pass"};
    default: throw new Error("Invalid command kind");
  }
}
const headers = new WeakMap<Scenario,{rules:string;id:string;json:string}>();
function saveHeader(scenario:Scenario,rules:string) {
  const old=headers.get(scenario);
  if(old?.rules===rules && old.id===scenario.id)return old.json;
  const json=',"scenario":'+JSON.stringify(scenario.id)+',"rules":'+JSON.stringify(rules)+',"moves":[';
  headers.set(scenario,{rules,id:scenario.id,json});
  return json;
}
export function encode(match: Match): string {
  const { seed, scenario } = match.state;
  const rules=saveIdentity(scenario,match.state.rules),h=pages.get(match);
  if(!h)return JSON.stringify({version:SAVE_VERSION,seed,scenario:scenario.id,rules,moves:match.moves.map(row)});
  const entries=sequence(h).map(p=>p.json??=p.rows.map(a=>JSON.stringify(row(a))).join(","));
  return '{"version":'+SAVE_VERSION+',"seed":'+JSON.stringify(seed)+saveHeader(scenario,rules)+entries.join(",")+"]}";
}

// The caller chooses the permitted layouts. No rule program or scenario
// object can come from storage. Reject an unsupported envelope before lookup.
type RestoreTarget = Scenario | ((id:string) => Scenario | undefined);

// Both restore APIs validate the same complete command stream. Chunk boundaries
// expose no partial Match and occur only after a fully validated transition.
export function* restoreChunks(target: RestoreTarget, text: string): Generator<void,Match,void> {
  if (typeof text !== "string") throw new Error("Unsupported save");
  if (text.length > 12_000_000) throw new Error("Save too large");
  const data = JSON.parse(text);
  if (data?.version !== SAVE_VERSION || Object.keys(data).length !== 5 ||
      typeof data.scenario !== "string" || typeof data.rules !== "string" ||
      !Number.isInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff ||
      !Array.isArray(data.moves) || data.moves.length > 50000) {
    throw new Error("Unsupported save");
  }
  const scenario = typeof target === "function" ? target(data.scenario) : target;
  if (!scenario || Object.getOwnPropertyDescriptor(scenario,"id")?.value !== data.scenario) throw new Error("Unsupported save");
  let state = createGame(scenario, data.seed);
  if (data.rules !== saveIdentity(state.scenario,state.rules)) throw new Error("Different rule pack");
  let history:History={rows:[]};
  for (const input of data.moves) {
    const next=transition(state,unpack(input));
    if(JSON.stringify(row(next.action))!==JSON.stringify(input)) throw new Error("Noncanonical move");
    state=next.state;
    history=append(history,next.action);
    if(state.revision%restoreBatchSize===0)yield;
  }
  return replay(state,history);
}

export function restore(target: RestoreTarget, text: string): Match {
  const chunks=restoreChunks(target,text);
  let next=chunks.next();
  while(!next.done)next=chunks.next();
  return next.value;
}

/** Let the UI and host watchdog run between complete batches of commands.
 * Parsing, canonical commands, rules and the final state match restore(). */
export async function restoreAsync(target: RestoreTarget, text: string): Promise<Match> {
  const chunks=restoreChunks(target,text);
  for(;;){
    const next=chunks.next();
    if(next.done)return next.value;
    await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
}
