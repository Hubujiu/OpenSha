import {newMatch,submit,perspective,chooseBotAction} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {commandHero,musterSkill,loyalty} from "../engine/abilities/pilot-contract.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

export const loyaltyMode=pilotIdentity(5,loyalty.versionKey);
export const commandMode=pilotIdentity(5,commandHero);
export function windowDecision(g:Game,policy=0){
  const v=perspective(g,g.prompt!.actor);
  const i=v.candidates.findIndex(h=>h.versionKey);
  if(g.draft && i>=0)return v.actions[i];
  const use=v.actions.find(a=>a.type==="activate" && a.name===musterSkill.key);
  if(use)return use;
  const q=v.prompt;
  if(q?.kind==="pick" && q.title.startsWith("忠勇")){
    const index=q.options.findIndex(o=>o.label.startsWith(["获得闪","赠闪","获得闪，赠杀"][policy]));
    return v.actions[Math.max(index,0)];
  }
  if(q?.kind==="pick" && q.title.startsWith("戎备"))return v.actions[0];
  if(q?.kind==="pick" && q.title.startsWith("明伐")){
    if(q.title.includes("展示")){
      const cards=q.options.filter(o=>o.card!=null);
      const rank=(i:number)=>v.scenario.cards[cards[i].card!].rank;
      return v.actions[cards.reduce((best,_,i)=>(policy?rank(i)<rank(best):rank(i)>rank(best))?i:best,0)];
    }
    return v.actions[0];
  }
  return chooseBotAction(v);
}
export function windowAt(seed:number,n:number,policy=0,mode=commandMode){
  let m=newMatch(mode,seed);
  while(m.state.revision<n)m=submit(m,windowDecision(m.state,policy));
  return m;
}
