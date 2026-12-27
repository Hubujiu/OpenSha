import type { Game,Use } from "../model.ts";
import { deck,processCard,receive,table } from "../movement.ts";
import { has } from "../rules.ts";
import { rule } from "../vm.ts";
import { def,detach,emit,remove,settle,takeTop } from "../zones.ts";
import { printed } from "./filters.ts";
import { muted } from "./loadout.ts";
import { wonClash } from "./seizure.ts";

export const jianyong={
  versionKey:"msgs-1505-classic",skillIds:["sk-4802","sk-4805"],
} as const;
function cue(skillId:typeof jianyong.skillIds[number],branchId:"win"|"loss"|"take"){
  return {kind:"skill",versionKey:jianyong.versionKey,skillId,branchId,sourceId:"printed"} as const;
}

// Sealed card IDs, draw-pile preview and continuations are host-only.
// phase is a unique play-phase serial, including repeated phases in one turn.
type Comparison={actor:number;other:number;cards:[number,number];ranks:[number,number];seq:number};
export type EnvoyState={
  actor:number;versionKey:string;
  result?:{phase:number;turn:number;mode:"win"|"loss"|"spent"};
  lastClash?:number;
  peek?:{seq:number;turn:number;top:number|null;options:number[];cards:number[]};
};

function enabled(g:Game,s:EnvoyState){
  const p=g.players[s.actor];
  return s.versionKey===jianyong.versionKey && g.result===null && p?.life==="alive" &&
    !p.concealed&&!p.pressure&&!muted(p);
}
function current(g:Game,s:EnvoyState,phase:number){
  if(s.versionKey===jianyong.versionKey&&g.turn.phase==="play"&&g.turn.seat===s.actor&&
      s.result?.phase===phase&&s.result.turn===g.turn.number)return s.result;
}

// Accept an engine-authenticated comparison either as challenger or defender,
// including comparisons initiated by other abilities. Hold both revealed costs
// on the table until the post-comparison window closes.
export function zongshi(g:Game,s:EnvoyState,c:Comparison){
  if(!enabled(g,s)||s.peek||s.actor!==c.actor&&s.actor!==c.other||c.actor===c.other||
    c.seq<=(s.lastClash??-1)||c.seq>g.sequence||c.cards[0]===c.cards[1]||
    !c.cards.every(id=>g.resolving.includes(id)))return false;
  const top=takeTop(g);
  // Keep the top in place. An exhausted deck may have just been reshuffled.
  if(top!==null)g.drawPile.push(top);
  const low=Math.min(...c.ranks);
  s.peek={seq:c.seq,turn:g.turn.number,top,cards:c.cards.slice(),
    options:c.cards.filter((_,i)=>c.ranks[i]===low)};
  s.lastClash=c.seq;
  return true;
}

export function privateChoices(s:EnvoyState,viewer:number){
  if(!s.peek||s.actor!==viewer||s.versionKey!==jianyong.versionKey)return;
  return {seq:s.peek.seq,top:s.peek.top,comparison:s.peek.options.slice()};
}

export function chooseZongshi(g:Game,s:EnvoyState,actor:number,at:number,seq:number,id:number|null){
  const w=s.peek;
  if(!w||actor!==s.actor||s.versionKey!==jianyong.versionKey||g.turn.number!==w.turn||
      at!==g.revision||seq!==w.seq||!w.cards.every(c=>g.resolving.includes(c))||
      id!==null&&(!enabled(g,s)||(id===w.top?g.drawPile.at(-1)!==id:!w.options.includes(id))))return;
  delete s.peek;
  if(id!==null){
    if(id===w.top)g.drawPile.pop();
    else remove(g.resolving,id);
    receive(g,g.players[actor],id,id===w.top?deck:table);
  }
  for(const card of w.cards)settle(g,card);
  // Neither the private top ID nor which option was chosen is a speech cue.
  return id===null?{declined:true} as const:cue("sk-4805","take");
}

// The adapter supplies two independently authenticated, sealed selections.
// No partial reveal, debit or once-per-phase charge while waiting.
export function qiaoshuo(g:Game,s:EnvoyState,phase:number,at:number,target:number,
    own:number|null,other:number|null){
  const actor=s.actor,p=g.players[actor],q=g.players[target];
  if(!enabled(g,s)||s.peek||g.revision!==at||current(g,s,phase)||
      g.prompt?.kind!=="play"||g.prompt.actor!==actor||g.turn.seat!==actor||
      g.turn.phase!=="play"||target===actor||q?.life!=="alive"||has(q,"谦节")||
      own===null||other===null||!p.hand.includes(own)||!q.hand.includes(other))return;
  const ranks:[number,number]=[printed(g,p,own).rank,printed(g,q,other).rank];
  const won=!!rule("rankWin",...ranks);
  const mode=won?"win":"loss";
  s.result={phase,turn:g.turn.number,mode};
  emit(g,{type:"reveal",actor,card:own});
  emit(g,{type:"reveal",actor:target,card:other});
  const seq=g.sequence;
  if(won)wonClash(g,actor,target,[own,other]);
  else if(ranks[1]>ranks[0])wonClash(g,target,actor,[other,own]);
  processCard(g,own,detach(g,p,own));
  processCard(g,other,detach(g,q,other));
  if(!zongshi(g,s,{actor,other:target,cards:[own,other],ranks,seq})){
    settle(g,own);
    settle(g,other);
  }
  return cue("sk-4802",mode);
}

// Called at the use gate (including counters), never for a pure response.
export function permitsEnvoyUse(g:Game,s:EnvoyState,phase:number,u:Use){
  if(u.actor!==s.actor)return true;
  if(s.peek)return false;
  const family=def(g,u).family;
  return current(g,s,phase)?.mode!=="loss"||family!=="锦囊"&&family!=="延时";
}

// Hook after the host expands the card's normal targets and before opening
// target windows. Legal additions include all original non-count restrictions.
// null means commit unchanged; a cancelled use must not call this hook.
export function envoyTargets(g:Game,s:EnvoyState,phase:number,at:number,u:Use,
    targets:readonly number[],legal:readonly number[],change:{op:"add"|"remove";seat:number}|null){
  if(at!==g.revision||!permitsEnvoyUse(g,s,phase,u))return;
  const result=current(g,s,phase),family=def(g,u).family;
  if(result?.mode!=="win"||u.actor!==s.actor||family!=="基本"&&family!=="锦囊")
    return change?undefined:targets.slice();
  const selected=targets.slice();
  if(change){
    const {op,seat}=change;
    if(op==="add"&&!selected.includes(seat)&&legal.includes(seat)&&g.players[seat]?.life==="alive")
      selected.push(seat);
    else if(op==="remove"&&selected.includes(seat))remove(selected,seat);
    else return;
  }
  result.mode="spent";
  return selected;
}
