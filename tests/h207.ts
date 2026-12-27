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
