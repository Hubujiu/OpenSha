import * as q from "./abilities/msgs-12848.ts";
import { compareMenu,compareTargets } from "./abilities/msgs-3664.ts";
import { emit } from "./zones.ts";

export function init(g,i){return q.startQian(i)}
export function play(g,i,s,say){
  if(g.turn.seat!==i || g.prompt?.kind!=="play")return;
  const target=compareTargets(g,s)[0]??null;
  const cue=q.shixia(g,s,q.qian.shixia,g.revision,target);
  if(!cue)return;
  say(cue,"势吓");
  q.answer(g,s,g.revision,i,compareMenu(g,s,i)[0]);
  const steps=q.answer(g,s,g.revision,target,compareMenu(g,s,target)[0]);
  if(!steps)throw Error("Unsettled 势吓");
  g.prompt=null;
  g.stack.push({kind:"resume"},...steps.reverse());
}
export function action(g,i,s,say,a){
  if(a.type!=="discard" || a.actor!==i)return;
  const e=g.events.at(-1);
  if(e?.type!=="discard" || e.actor!==i || e.card!==a.card)return;
  q.recordLoss(g,s,e);
  s.discardAt=g.revision;
}
export function step(g,i,s,say,e){
  if(e.kind==="discard" || e.kind==="take"){
    const last=g.events.at(-1);
    if(last)q.recordLoss(g,s,last);
  }
}
export function phase(g,i,s,say){
  if(g.turn.phase!=="end" || g.turn.seat!==i)return;
  // Isolated verifier accepts only same-action voluntary discard credits.
  const target=s.discardAt===g.revision?
    g.players.find(p=>p.seat!==i && p.life==="alive")?.seat??null:null;
  const award=q.zhenfu(g,s,q.qian.zhenfu,g.revision,target);
  if(!award)return;
  const p=g.players[award.target];
  p.shield++;
  g.edits[p.seat].push({kind:4,value:1});
  say(award.address,"镇抚");
  emit(g,{type:"shield",actor:p.seat,amount:1});
}
export function preHp(g,i,s,say,e,amount){
  if(!q.prevents(s,e.source,e.target,amount))return false;
  say(q.cues.prevent,"势吓");
  return true;
}
export function before(g,i,s,say,e){
  if(e.kind==="next" || e.kind==="start")q.turnClosed(g,s);
}
