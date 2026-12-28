import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import {deathKey,pang} from "../engine/abilities/msgs-2200.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export const pangMode=pilotIdentity(5,pang);
export function pangDecision(g:Game,policy=0){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===pang);
  // Prefer a public Kongcheng target and, as defender, spend a non-slash
  // from one's own hand. No other seat's card faces are consulted.
  if(policy===1){
    if(g.draft && index<0){
      const i=v.candidates.findIndex(h=>h.skills.includes("空城"));
      if(i>=0)return v.actions[i];
    }
    if(v.prompt?.kind==="pick" && v.prompt.title==="决死 · 选择目标"){
      const i=v.prompt.options.findIndex(o=>o.target!=null && v.players[o.target].general?.skills.includes("空城"));
      if(i>=0)return v.actions[i];
    }
    if(v.prompt?.kind==="pick" && v.prompt.title.startsWith("决死 · 必须")){
      const i=v.prompt.options.findIndex(o=>o.card!=null && v.hand.includes(o.card) && !v.scenario.cards[o.card].name.endsWith("杀"));
      if(i>=0)return v.actions[i];
    }
  }
  return (g.draft && index>=0?v.actions[index]:undefined) ??
    v.actions.find(a=>a.type==="activate" && a.name===deathKey) ??
    (v.prompt?.kind==="pick" && v.prompt.title.startsWith("决死")?v.actions[0]:undefined) ??
    chooseBotAction(v);
}
export function pangAt(seed:number,n:number,policy=0){
  let m=newMatch(pangMode,seed);
  while(m.state.revision<n)m=submit(m,pangDecision(m.state,policy));
  return m;
}
