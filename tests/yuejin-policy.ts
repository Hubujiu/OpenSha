import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
const version="msgs-2224-classic";
export function decideYue(g:Game,variant=0){
 const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===version);
 if(g.draft&&index>=0)return v.actions[index];
 const q=v.prompt;
 if(variant===95&&q&&g.players[q.actor].general?.versionKey!==version){
  const actor=g.players[q.actor];
  if(q?.kind==="play"){
   const equip=v.actions.find(a=>a.type==="play"&&g.scenario.cards[a.card].name==="木牛流马");
   if(equip)return equip;
   const store=v.actions.find(a=>a.type==="activate"&&a.name==="木牛流马");
   if(store&&actor.storage.length<2&&actor.hand.length>1)return store;
  }
  if(q?.kind==="pick"&&q.title.startsWith("木牛流马")){
   const i=q.options.findIndex(o=>o.label==="发动木牛流马");
   if(i>=0)return v.actions[i];
   const self=q.options.findIndex(o=>o.target===actor.seat);
   if(self>=0)return v.actions[self];
   const card=q.options.findIndex(o=>o.card!==undefined);
   if(card>=0)return v.actions[card];
  }
  if(q?.kind==="pick"&&q.title.startsWith("骁果 ·")&&actor.storage.length>0){
   const i=q.options.findIndex(o=>o.card===actor.equipment.treasure);
   if(i>=0)return v.actions[i];
  }
 }
 if(variant===92&&q?.kind==="play"&&g.players[q.actor].general?.versionKey!==version)return v.actions.find(a=>a.type==="end")!;
 if(q?.kind==="pick"&&((variant===91&&q.title.startsWith("骁果 ·"))||(variant===93&&q.title==="骁果"&&g.revision===26)))return v.actions.at(-1)!;
 if(q?.kind==="pick"&&q.title.startsWith("骁果"))return v.actions[0];
 return chooseBotAction(v);
}
export function fourthAt(key:string,pairs:boolean,seed:number,stop:number,variant=0){
 if(key!==version||pairs)throw Error("Exact Yue identity policy only");
 let m=newMatch(pilotIdentity(5,key),seed);
 while(m.state.revision<stop)m=submit(m,decideYue(m.state,variant));
 return m;
}
