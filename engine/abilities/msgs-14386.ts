import type {Effect,Game} from "../model.ts";
import {discard} from "../movement.ts";
import {answer} from "../responses.ts";
import {canDuel,responses} from "../rules.ts";
import {allowed} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {detach,draw,emit} from "../zones.ts";
import {eligible,printed} from "./filters.ts";
import {announce} from "./jobs.ts";
import {muted} from "./loadout.ts";

export const youShiTao={versionKey:"msgs-14386-classic",skillIds:["sk-14388","sk-14405","sk-14406"]} as const;
type Family="基本"|"装备"|"锦囊";
type Duel=Extract<Effect,{kind:"duel"}>;
// Private continuation. Only the dispatcher can mint phase and duel boundaries.
export type Admire={
  owner:number;versionKey:string;blocked?:Family[];floor?:number;answered?:number;
  play?:{turn:number;seq:number;used:boolean};
  duel?:{card:number;target:number;left:number;depth:number};
};
function valid(g:Game,s:Admire,seq:number){
  const p=g.players[s.owner];
  return s.versionKey===youShiTao.versionKey && !g.result && seq===g.sequence &&
    p?.life==="alive" && !p.concealed && !muted(p);
}

// sk-14406: the source gives a count but no policy for picking the categories.
export function restrict(g:Game,s:Admire,seq:number,friends:boolean[],blocked:Family[]){
  if(!valid(g,s,seq) || g.turn.number!==0 || g.draft || s.blocked ||
    friends.length!==g.players.length || !friends[s.owner] ||
    blocked.length!==Math.min(3,friends.filter(Boolean).length) ||
    blocked.some(f=>!["基本","装备","锦囊"].includes(f)) || new Set(blocked).size!==blocked.length)return false;
  s.blocked=blocked.slice();
  announce(g,s.owner,"共砺");
  return true;
}

export function beginAdmire(g:Game,s:Admire,seq:number){
  if(!valid(g,s,seq) || !s.blocked || s.duel || g.turn.phase!=="play" ||
    g.turn.seat!==s.owner || g.turn.skipped.includes("play") || (s.play && seq<=s.play.seq))return false;
  s.play={turn:g.turn.number,seq,used:false};
  return true;
}

// sk-14388. Recast hand/equipment, not judgment cards. No material on the duel.
export function admire(g:Game,s:Admire,seq:number,target:number,cards:number[]|null){
  const actor=s.owner,p=g.players[actor],t=g.players[target],phase=s.play;
  const card=g.scenario.cards.findIndex(c=>c.name==="决斗");
  if(!valid(g,s,seq) || !phase || phase.used || phase.turn!==g.turn.number || s.duel ||
    g.turn.phase!=="play" || g.turn.seat!==actor || g.prompt?.kind!=="play" || g.prompt.actor!==actor ||
    !t || p===t || !canDuel(t) || card<0 || !cards?.length || new Set(cards).size!==cards.length ||
    cards.some(id=>!p.hand.includes(id) && !Object.values(p.equipment).includes(id)))return false;
  const use={actor,card,target,as:"决斗",materials:[]};
  if(!eligible(g,use,g.scenario.cards[card],target) || !allowed(g,actor,"@canUse",g.scenario.cards[card]))return false;
  phase.used=true;
  g.prompt=null;
  announce(g,actor,"钦英");
  for(const id of cards){
    discard(g,id,detach(g,p,id));
    emit(g,{type:"recast",actor,card:id});
  }
  draw(g,p,cards.length);
  s.duel={card,target,left:cards.length,depth:g.stack.length};
  commit(g,use,false);
  return true;
}

function payment(g:Game,s:Admire,actor:number,id:number){
  const p=g.players[actor],f=g.scenario.cards[id]?.family;
  return f && s.blocked && !s.blocked.includes(f==="延时"?"锦囊":f) &&
    (p.hand.includes(id) || Object.values(p.equipment).includes(id) || p.delays.some(d=>d.card===id));
}
function paired(s:Admire,actor:number,source:number){
  return s.duel && ((actor===s.owner && source===s.duel.target) || (source===s.owner && actor===s.duel.target));
}
const slash=(g:Game)=>({card:g.scenario.cards.findIndex(c=>c.name==="杀"),as:"杀",materials:[]});
// Only for the current use's duel step, before ask() would auto-pass.
export function offerAdmire(g:Game,s:Admire,e:Duel){
  const d=s.duel,p=g.players[e.target],m=slash(g);
  if(!d?.left || g.prompt || g.result || s.versionKey!==youShiTao.versionKey || e.invasion ||
    e.card!==d.card || !paired(s,e.target,e.source) || p.life!=="alive" || m.card<0)return false;
  const q={kind:"duel" as const,actor:e.target,source:e.source,needed:e.needed,card:e.card};
  if(![...p.hand,...Object.values(p.equipment),...p.delays.map(x=>x.card)].some(id=>payment(g,s,p.seat,id)) ||
    !responses(g,q,[m]).length)return false;
  g.prompt=q;
  return true;
}
export function answerAdmire(g:Game,s:Admire,seq:number,actor:number,id:number|null){
  const q=g.prompt,d=s.duel,m=slash(g);
  if(!d?.left || g.result || s.versionKey!==youShiTao.versionKey || q?.kind!=="duel" ||
    q.invasion || q.actor!==actor || q.card!==d.card || !paired(s,actor,q.source) ||
    seq!==g.sequence || id===null || !payment(g,s,actor,id) || g.players[actor].life!=="alive" || m.card<0)return false;
  const [reply]=responses(g,q,[m]);
  if(reply?.type!=="respond")return false;
  g.prompt=null;
  d.left--;
  discard(g,id,detach(g,g.players[actor],id));
  emit(g,{type:"discard",actor,card:id});
  answer(g,q,reply);
  return true;
}

export function finishAdmire(g:Game,s:Admire){
  if(s.versionKey!==youShiTao.versionKey || g.prompt || g.stack.length!==s.duel?.depth)return false;
  delete s.duel;
  return true;
}

// sk-14405. Dispatcher runs once immediately after positive applied damage.
export function debate(g:Game,s:Admire,seq:number,id:number|null){
  const actor=s.owner,p=g.players[actor],e=g.events.at(-1);
  if(!valid(g,s,seq) || !s.blocked || g.prompt || e?.type!=="damage" || e.seq!==seq ||
    e.amount<=0 || (actor!==e.actor && actor!==e.source) || s.answered===seq)return false;
  if(id===null){s.answered=seq;return false}
  if(!p.hand.includes(id))return false;
  const rank=printed(g,p,id).rank;
  if(rank<=(s.floor??0) || p.hand.some(c=>c!==id && printed(g,p,c).rank>=rank))return false;
  s.floor=rank;s.answered=seq;
  announce(g,actor,"论雄");
  discard(g,id,detach(g,p,id));
  emit(g,{type:"discard",actor,card:id});
  draw(g,p,3);
  return true;
}
