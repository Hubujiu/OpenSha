// 起曹操, classic revision 36065. Trusted dispatcher state, never a client payload.
import type { Game,Effect } from "../model.ts";
import { lose } from "../damage.ts";
import { tick } from "../schedule.ts";
import { receive,table } from "../movement.ts";
import { draw,remove } from "../zones.ts";
import { announce } from "./jobs.ts";

export const qiCaoCao={
  versionKey:"msgs-13959-classic",skillIds:["sk-13960","sk-13961","sk-13962","sk-14095"],
} as const;
type Mode={kind:"identity"}|{kind:"team"}|{kind:"landlord";landlord:number};
export type Hunt={
  versionKey:string;owner:number;mode:Mode;marked:number[];
  awake?:boolean;first?:{round:number;seat:number};
  harmed?:number;reclaimed?:number;ended?:number;play?:{turn:number;used:boolean};
  offered?:number;spentRound?:number;extraIndex?:number;extraTurn?:number;
};

function bound(g:Game,h:Hunt){
  const p=g.players[h.owner];
  return h.versionKey===qiCaoCao.versionKey && !g.result &&
    p?.life==="alive" && !p.concealed && !p.silenced;
}

// Called once per actual turn after the scheduler pops the extra-turn stack.
// An unrelated extra turn by this very owner must not inherit 平戎's penalty.
export function beginHuntTurn(g:Game,h:Hunt){
  const t=g.turn;
  delete h.play;
  if(h.first?.round!==t.round && !t.extra)h.first={round:t.round,seat:t.seat};
  if(t.extra && t.seat===h.owner && h.extraIndex===g.extraTurns.length){
    delete h.extraIndex;
    h.extraTurn=t.number;
  }
}

// Called immediately after emit(damage), independent of training or log eviction.
export function observeHuntDamage(g:Game,h:Hunt){
  const e=g.events[g.events.length-1];
  if(e?.type==="damage" && e.turn===g.turn.number && e.source===g.turn.seat && e.amount>0)
    h.harmed=e.turn;
}

// Only at the actual turn-end hook, including a skipped end phase.
// False declines before the draw. The returned mandatory choice is private.
export function strategy(g:Game,h:Hunt,seq:number,accept:boolean){
  const t=g.turn;
  const lead=h.mode.kind==="identity"?g.players[t.seat].role==="主公":
    h.mode.kind==="landlord"?t.seat===h.mode.landlord:
    h.first?.round===t.round && h.first.seat===t.seat;
  if(!bound(g,h) || !lead || seq!==g.sequence || h.ended===t.number)return;
  h.ended=t.number;
  if(!accept)return;
  announce(g,h.owner,"政略");
  draw(g,g.players[h.owner],1);
  return {turn:t.number,limit:h.harmed===t.number?1:2,closed:false};
}
type Choice=NonNullable<ReturnType<typeof strategy>>;
export function markHunt(g:Game,h:Hunt,q:Choice,seq:number,targets:readonly number[]){
  if(!bound(g,h) || h.ended!==q.turn || q.closed || q.turn!==g.turn.number ||
     seq!==g.sequence || targets.length>q.limit || new Set(targets).size!==targets.length)return false;
  const legal=g.players.filter(p=>p.life==="alive" && !h.marked.includes(p.seat));
  if((legal.length && !targets.length) || targets.some(id=>!legal.some(p=>p.seat===id)))return false;
  q.closed=true;
  h.marked.push(...targets);
  return true;
}

export function beginHuntPlay(g:Game,h:Hunt){
  if(g.turn.seat===h.owner && g.turn.phase==="play")h.play={turn:g.turn.number,used:false};
}
// Advance on any committed use by the owner, never on previews or responses.
export function observeHuntPlay(g:Game,h:Hunt){
  const e=g.events[g.events.length-1];
  if(e?.type==="play" && e.actor===h.owner && h.play?.turn===e.turn)h.play.used=true;
}
// Feed both target validation and use-count debit. Mixed target sets may not
// confer a waiver on an unmarked target. Range ignores only distance tests.
export function huntUse(g:Game,h:Hunt,targets:readonly number[]){
  const ignoreDistance=bound(g,h) && targets.length>0 &&
    targets.every(i=>g.players[i]?.life==="alive" && h.marked.includes(i));
  const free=ignoreDistance && g.turn.seat===h.owner && g.turn.phase==="play" &&
    h.play?.turn===g.turn.number && !h.play.used;
  return {ignoreDistance,unlimited:free,counted:!free};
}

type Hit=Extract<Effect,{kind:"afterDamage"}>;
// Supply the engine's current afterDamage continuation. Never take a matching
// name from a hand, discard pile or deck if the materials already moved.
export function reclaim(g:Game,h:Hunt,e:Hit,seq:number,accept:boolean){
  if(!bound(g,h) || !accept || seq!==g.sequence || e.source!==h.owner || e.amount<=0 ||
    h.reclaimed===g.turn.number || !h.marked.includes(e.actor))return false;
  const cards=e.materials??(e.card===undefined?[]:[e.card]);
  if(!cards.length || new Set(cards).size!==cards.length ||
    cards.some(c=>!g.resolving.includes(c)))return false;
  h.reclaimed=g.turn.number;
  announce(g,h.owner,"政略");
  for(const id of cards){
    remove(g.resolving,id);
    receive(g,g.players[h.owner],id,table);
  }
  return true;
}

export function awakenHunt(g:Game,h:Hunt){
  if(!bound(g,h) || h.awake || g.turn.phase!=="prepare" || g.turn.seat!==h.owner ||
    g.players.filter(p=>p.life==="alive" && h.marked.includes(p.seat)).length<3)return false;
  announce(g,h.owner,"会猎");
  lose(g,{kind:"loseMaxHp",target:h.owner,amount:1});
  h.awake=true;
  return true;
}
export function flyingShadow(g:Game,h:Hunt,from:number,to:number,base:number){
  return bound(g,h) && h.awake && from!==to && to===h.owner ? base+1 : base;
}

// Any player's end phase. Null consumes this offer, not the round allowance.
export function pacify(g:Game,h:Hunt,seq:number,target:number|null){
  const t=g.turn;
  if(!bound(g,h) || !h.awake || seq!==g.sequence || t.phase!=="end" ||
    t.skipped.includes("end") || h.spentRound===t.round || h.offered===t.number ||
    h.extraIndex!==undefined)return false;
  if(target===null){h.offered=t.number;return false}
  if(!h.marked.includes(target) || g.players[target]?.life!=="alive")return false;
  h.offered=t.number;
  h.spentRound=t.round;
  h.marked=h.marked.filter(i=>i!==target);
  announce(g,h.owner,"平戎");
  tick(g,"enqueue",h.owner);
  h.extraIndex=g.extraTurns.push(h.owner)-1;
  return true;
}
export function finishPacify(g:Game,h:Hunt){
  if(h.extraTurn!==g.turn.number || !g.turn.extra || g.turn.seat!==h.owner ||
    h.versionKey!==qiCaoCao.versionKey)return false;
  delete h.extraTurn;
  if(g.result || h.harmed===g.turn.number || g.players[h.owner].life!=="alive")return false;
  lose(g,{kind:"loseHp",target:h.owner,amount:1});
  return true;
}
