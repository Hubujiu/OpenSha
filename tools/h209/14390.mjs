import * as q from "./abilities/msgs-14390.ts";
import {owned} from "./abilities/jobs.ts";
import {useTimings} from "./model.ts";

export function init(g,i){
  return {...q.startQing(i),serial:0,windows:[],cursor:0,revision:-1};
}
export function phase(g,i,s){q.qingPhase(g,s);}
const doublePeach=g=>g.scenario.id==="h209-msgs-14390-classic-38259-peach";
const peach=(g,i,s)=>q.qingChoices(g,s,i).find(u=>u.as==="桃");
function usePeach(g,i,s,say){
  const u=peach(g,i,s);
  const cue=u && q.imitate(g,s,i,g.revision,u);
  if(!cue)throw Error("No legal Qinghe peach");
  say(cue,"谮构");
}
// The stack drains through 使用结算结束 before this continuation. Never
// cache a second target or legal choice across the first resolution.
export function before(g,i,s,say,e){
  if(e?.kind!=="h209Peach" || !doublePeach(g))return;
  g.stack.pop();
  if(s.pending?.left===1){
    g.stack.push(e);
    usePeach(g,i,s,say);
  }else{
    const cue=q.accuse(g,s,i,g.revision,"杀");
    if(!cue)throw Error("Unfinished Qinghe sequence");
    say(cue,"谮构");
  }
  return true;
}
export function play(g,i,s,say){
  if(g.turn.seat!==i || g.prompt?.kind!=="play")return;
  const target=g.players.find(p=>p.life==="alive" && p.seat!==i && !s.banned.includes(p.seat));
  if(!target)return;
  const a=q.zengou(g,s,i,g.revision,target.seat);
  if(!a)return;
  say(a,"谮构");
  const p=g.players[i];
  if(doublePeach(g) && p.maxHp-p.hp>=2 && peach(g,i,s)){
    g.prompt=null;
    g.stack.push({kind:"resume"},{kind:"h209Peach"});
    usePeach(g,i,s,say);
    return;
  }
  // Original policy, also the fallback after inspection.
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
  if(e.target!==i || (doublePeach(g) && g.players[i].hp>1))return false;
  const cards=owned(g.players[i]);
  const answer=e.source!=null && s.marks[e.source]?.length?"clear":cards.length>=2?cards.slice(0,2):null;
  const r=q.feili(g,s,++s.serial,i,g.revision,{...e,damage:amount},answer);
  if(r)say(r.address,"诽离");
  return !!r?.prevented;
}
