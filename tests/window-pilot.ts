import {newMatch,submit,perspective,chooseBotAction} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {deferredFor,equipFor,extendFor} from "../engine/skill-dsl/staged-book.ts";
const commandHero="msgs-3670-classic",raid=extendFor("msgs-12409-classic")!;
export const musterSkill=equipFor(commandHero)!,ming=deferredFor(commandHero)!;
import {pilotIdentity} from "../standard/hero-pilot.ts";

export const raidMode=pilotIdentity(5,raid.versionKey);
export const loyaltyMode=pilotIdentity(5,"msgs-2973-classic");
export const commandMode=pilotIdentity(5,commandHero);
export function windowDecision(g:Game,policy=0){
  const v=perspective(g,g.prompt!.actor);
  const i=v.candidates.findIndex(h=>h.versionKey);
  if(g.draft && i>=0)return v.actions[i];
  const use=v.actions.find(a=>a.type==="activate" && a.name===musterSkill.key);
  if(use)return use;
  const q=v.prompt;
  if(policy===3 && q?.kind==="play"){
    const borrowing=v.players[v.viewer].general?.versionKey===raid.versionKey;
    const preferred=v.actions.find(a=>{
      if(a.type!=="play")return false;
      const card=v.scenario.cards[a.card];
      return borrowing?card.name==="借刀杀人":card.effect.kind==="equipment" && card.effect.slot==="weapon";
    });
    if(preferred)return preferred;
  }
  if(q?.kind==="pick" && q.title.startsWith("奔袭")){
    if(q.title.includes("追加"))return policy===2?v.actions.at(-1)!:v.actions[0];
    const cards=q.options.filter(o=>o.card!=null);
    if(policy===3){
      const keep=q.options.findIndex(o=>o.label==="确认弃置");
      if(keep>=0)return v.actions[keep];
      return v.actions[Math.max(0,cards.findIndex(o=>v.scenario.cards[o.card!].name!=="借刀杀人"))];
    }
    const confirm=q.options.findIndex(o=>o.label==="确认弃置");
    if(confirm>=0 && (!cards.length || !policy || !q.title.endsWith(" 1")))return v.actions[confirm];
    return v.actions[0];
  }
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
