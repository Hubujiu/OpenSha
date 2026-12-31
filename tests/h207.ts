import {skillKey} from "../engine/abilities/skill-bundles.ts";
export const ma="msgs-3521-classic",huang="msgs-3525-classic";
function entry(versionKey:string,name:string,skills:[string,string][]){
  return {versionKey,name,version:"经典",skills:skills.map(([id,title])=>({id,title,key:skillKey(versionKey,id)}))};
}
export const riders=[entry(ma,"谋马超",[["sk-3522","马术"],["sk-3523","铁骑"]]),
  entry(huang,"谋黄忠",[["sk-3527","烈弓"]])];

import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export function decide07(g:Game,key:string,plan=1,defense=0){
  const v=perspective(g,g.prompt!.actor);
  if(g.draft){
    const index=v.candidates.findIndex(h=>h.versionKey===key);
    if(index>=0)return v.actions[index];
  }
  const q=v.prompt;
  if(q?.kind==="pick"){
    if(q.title==="铁骑 · 谋弈")return v.actions[v.players[q.actor].general?.versionKey===key?plan:defense];
    if(q.title==="烈弓" || q.title.startsWith("铁骑"))return v.actions[0];
  }
  return chooseBotAction(v);
}
export function at07(key:string,n:number,seed=1){
  let m=newMatch(pilotIdentity(5,key),seed);
  while(m.state.revision<n)m=submit(m,decide07(m.state,key));
  return m;
}
