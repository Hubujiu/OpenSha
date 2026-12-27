import type { Game,Effect } from "../engine/model.ts";
import { createGame } from "../engine/game.ts";
import { checkState } from "../engine/invariants.ts";
import { laboratory } from "../standard/lab.ts";
import { choose,run,take } from "./position.ts";

// Start from an actual disjoint physical deck. Only initial hands and
// priority are controlled. All decisions run through legality and commit.
export function bench(names:string[],hands:string[][]=[],captain?:number){
  const g=createGame(laboratory(names,{captain}),41);
  if(g.prompt?.kind!=="play" || g.resolving.length)throw Error("Choose a neutral first seat for "+names[0]);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=(hands[p.seat]??[]).map(n=>take(g,n));
  g.trace=[];
  checkState(g);
  return g;
}
export function fixture(g:Game,...steps:Effect[]){
  const actor=g.turn.seat;
  return choose({...g,prompt:{kind:"pick",actor,title:"fixture",options:[{label:"start",steps:[...steps,{kind:"resume"}]}]}});
}
export const hurt=(target:number,source:number|null,damage=1):Effect=>({kind:"damage",target,source,damage,nature:"normal",spread:false});
export const activate=(g:Game,name:string)=>run(g,a=>a.type==="activate" && a.name===name,name);
export const pickSeat=(g:Game,seat:number)=>{
  if(g.prompt?.kind!=="pick")throw Error("No target menu");
  return choose(g,g.prompt.options.findIndex(o=>o.target===seat));
};
export const pickCard=(g:Game,card:number)=>{
  if(g.prompt?.kind!=="pick")throw Error("No card menu");
  return choose(g,g.prompt.options.findIndex(o=>o.card===card));
};
