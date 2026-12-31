import {newMatch,submit,perspective,chooseBotAction} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
export const zhangNi="msgs-13237-classic",rongKey="msgs-13237-classic/sk-13244";
import {pilotIdentity} from "../standard/hero-pilot.ts";
export const rongMode=pilotIdentity(5,zhangNi);
export function rongDecision(g:Game,orders=0){
  const v=perspective(g,g.prompt!.actor);
  const i=v.candidates.findIndex(h=>h.versionKey===zhangNi);
  if(g.draft && i>=0)return v.actions[i];
  const use=v.actions.find(a=>a.type==="activate" && a.name===rongKey);
  if(use)return use;
  const q=v.prompt;
  if(q?.kind==="pick" && q.title.startsWith("怃戎")){
    const label=q.options[0].label;
    return v.actions[label==="镇压"?orders%2:label==="反抗"?orders>>1:0];
  }
  return chooseBotAction(v);
}
export function rongAt(seed:number,n:number,orders=0){
  let m=newMatch(rongMode,seed);
  while(m.state.revision<n)m=submit(m,rongDecision(m.state,orders));
  return m;
}
