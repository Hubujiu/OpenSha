import * as q from "./abilities/msgs-14390.ts";
import {owned} from "./abilities/jobs.ts";
import {useTimings} from "./model.ts";

export function init(g,i){
  return {...q.startQing(i),serial:0,windows:[],cursor:0,revision:-1};
}
export function phase(g,i,s){q.qingPhase(g,s);}
export function play(g,i,s,say){
  if(g.turn.seat!==i || g.prompt?.kind!=="play")return;
  const target=g.players.find(p=>p.life==="alive" && p.seat!==i && !s.banned.includes(p.seat));
  if(!target)return;
  const a=q.zengou(g,s,i,g.revision,target.seat);
  if(!a)return;
  say(a,"谮构");
  // Fixed replacement policy. Neither target choice nor public messages
  // depend on a private inspection result.
  const r=q.replaceShared(g,s,i,g.revision);
  if(!r)return;
  say(r,"谮构");
  say(q.accuse(g,s,i,g.revision,"杀"),"谮构");
}
export function handDelta(g,i,s,p){return q.qingExempt(g,s,p.seat).length;}
export function step(g,i,s,say,e){
  q.qingMoved(g,s,s.revision===g.revision?s.cursor:0);
  s.revision=g.revision;s.cursor=g.transfers.length;
  if(e.kind!=="time")return;
  const u=e.use;
  if(e.point===useTimings[1]){
    const id=++s.serial;
    s.windows.push({actor:u.actor,card:u.card,id});
    q.qingUse(g,s,id,u);
  }
  if(e.point===useTimings[11]){
    const n=s.windows.findLastIndex(w=>w.actor===u.actor && w.card===u.card);
    if(n<0)return;
    const [w]=s.windows.splice(n,1),r=q.qingFinish(g,s,w.id,u.actor);
    if(r){say(r.address,"谮构");g.stack.push(r.effect);}
  }
}
export function preHp(g,i,s,say,e,amount){
  if(e.target!==i)return false;
  const cards=owned(g.players[i]);
  const answer=e.source!=null && s.marks[e.source]?.length?"clear":cards.length>=2?cards.slice(0,2):null;
  const r=q.feili(g,s,++s.serial,i,g.revision,{...e,damage:amount},answer);
  if(r)say(r.address,"诽离");
  return !!r?.prevented;
}
