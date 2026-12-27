import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {rankedPilot} from "../standard/contest.ts";
import {third,expel} from "../engine/abilities/h3-third.ts";

export const cases=third.flatMap(h=>[false,...(h.name==="程昱"?[true]:[])].map(pairs=>({
  ...h,pairs,mode:pairs?rankedPilot(true):pilotIdentity(5,h.versionKey)
})));
export function decideThird(g:Game,version:string,variant=0){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft && index>=0)return v.actions[index];
  const ask=v.prompt;
  if(ask?.kind==="pick" && /^(推锋|设伏|贲育|天妒|先辅|筹策|鸡肋|啖酪|安东|应势|权计|自立|排异)/.test(ask.title)){
    if(variant%2 && (ask.title==="自立" || ask.title==="安东 · 选择"))return v.actions[1]??v.actions[0];
    if(ask.title.startsWith("排异") && variant%2)return v.actions.find((_,i)=>ask.options[i].target!==ask.actor)??v.actions[0];
    if(ask.title.startsWith("鸡肋"))return v.actions[variant%3];
    if(ask.title.startsWith("筹策 · 选择摸牌者") && variant%2)return v.actions.find((_,i)=>ask.options[i].priority===1)??v.actions[0];
    if(ask.title.startsWith("设伏 · 记录"))return v.actions[Math.max(0,ask.options.findIndex(o=>o.label==="杀"))];
    return v.actions[0];
  }
  return v.actions.find(a=>a.type==="activate" && a.name===expel)??chooseBotAction(v);
}
export function thirdAt(key:string,pairs:boolean,seed:number,stop:number,variant=0){
  const entry=cases.find(c=>c.versionKey===key && c.pairs===pairs)!;
  let m=newMatch(entry.mode,seed);
  while(m.state.revision<stop)m=submit(m,decideThird(m.state,key,variant));
  return m;
}
