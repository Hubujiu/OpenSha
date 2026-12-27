import {isBlack} from "../cards.ts";
import type {Game} from "../model.ts";
import {seatOrder,threatens} from "../rules.ts";
import {emit} from "../zones.ts";
import {zoneOptions} from "../use.ts";
import {printed} from "./filters.ts";
import {announce,wounds} from "./jobs.ts";
import {muted} from "./loadout.ts";

export const qiWangYun={versionKey:"msgs-14011-classic",skillIds:["sk-14020","sk-14021"]} as const;
export type Councillor={versionKey:string;owner:number;mode:"identity"|"team"|"landlord"};
type Opinion={actor:number;red:boolean};
type Vote={actor:number;card:number};
const limit=(b:Councillor)=>b.mode==="landlord"?1:2;
function active(g:Game,b:Councillor){
  const p=g.players[b.owner];
  return b.versionKey===qiWangYun.versionKey && ["identity","team","landlord"].includes(b.mode) &&
    !g.result && p?.life==="alive" && !p.concealed && !muted(p);
}
// A fresh instance for every play phase, including additional phases.
export function councilPhase(g:Game,b:Councillor){
  return {...b,turn:g.turn.number,spent:false};
}
// Server assembles simultaneous private answers. Validation must finish before the
// first reveal. The returned continuation carries only public seat information.
export function pardon(g:Game,b:ReturnType<typeof councilPhase>,seq:number,
  targets:readonly number[],answers:readonly Vote[]){
  const actor=b.owner,p=g.players[actor];
  if(!active(g,b) || g.sequence!==seq || b.spent || b.turn!==g.turn.number ||
    g.turn.seat!==actor || g.turn.phase!=="play" || g.prompt?.kind!=="play" ||
    g.prompt.actor!==actor || !p.hand.length || !targets.length || targets.length>limit(b) ||
    new Set(targets).size!==targets.length ||
    targets.some(t=>g.players[t]?.life!=="alive" || !threatens(g,p,t)))return;
  const seats=seatOrder(g,actor);
  const voters=seats.filter(i=>!targets.includes(i) && g.players[i].life==="alive" &&
    g.players[i].hand.length>0 && g.players[i].hand.length<=p.hand.length);
  const cards=new Map(answers.map(a=>[a.actor,a.card]));
  if(answers.length!==voters.length || voters.some(i=>!g.players[i].hand.includes(cards.get(i)!)))return;
  const opinions=voters.map(i=>({actor:i,red:!isBlack(printed(g,g.players[i],cards.get(i)!))}));
  const delta=opinions.filter(o=>o.red).length*2-voters.length;
  const result=delta>0?"red":delta<0?"black":"tie";
  b.spent=true;
  announce(g,actor,"赦论");
  for(const i of voters)emit(g,{type:"reveal",actor:i,card:cards.get(i)!});
  const ordered=seats.filter(i=>targets.includes(i));
  if(delta<0)for(const target of ordered.slice().reverse())g.stack.push(wounds(actor,target));
  return {result,opinions,discards:delta>0?ordered.flatMap(t=>[t,t]):[] as number[]};
}

// Red: resolve one removal at a time, then refresh the zone options. Neither
// a private hand ID nor a delay-zone card is a valid choice. Null means random hand.
export function removeOne(g:Game,b:Councillor,queue:number[],seq:number,card:number|null){
  if(!active(g,b) || g.sequence!==seq || !queue.length)return false;
  const target=queue[0];
  const opts=g.players[target].life==="alive"?zoneOptions(g,b.owner,target,false,false):[];
  if(!opts.length){
    while(queue[0]===target)queue.shift();
    return true;
  }
  const action=opts.flatMap(o=>o.steps).find(e=>e.kind==="take" && e.card===card);
  if(!action)return false;
  queue.shift();
  g.stack.push(action);
  return true;
}

// A trusted completed debate (including another hero's) creates a single optional window.
export function dissentWindow(g:Game,b:Councillor,opinions:readonly Opinion[]){
  const own=opinions.find(o=>o.actor===b.owner);
  if(!active(g,b) || !own || new Set(opinions.map(o=>o.actor)).size!==opinions.length)return;
  const opposite=opinions.filter(o=>o.red!==own.red).map(o=>o.actor);
  if(opposite.length)return {...b,opposite,seq:g.sequence,closed:false};
}
export function dissent(g:Game,b:NonNullable<ReturnType<typeof dissentWindow>>,targets:readonly number[]){
  if(!active(g,b) || b.seq!==g.sequence || b.closed || targets.length>limit(b) ||
    new Set(targets).size!==targets.length ||
    targets.some(i=>!b.opposite.includes(i) || g.players[i]?.life!=="alive"))return false;
  b.closed=true;
  if(targets.length){
    announce(g,b.owner,"伐异");
    for(const t of seatOrder(g,g.turn.seat).reverse())if(targets.includes(t))g.stack.push(wounds(b.owner,t));
  }
  return true;
}
