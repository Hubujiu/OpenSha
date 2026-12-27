import type { Game } from "../model.ts";
import type { Suit } from "../cards.ts";
import { attached,discard,hand,move,receive,table } from "../movement.ts";
import { canTake } from "../ruleset/permissions.ts";
import { detach,draw } from "../zones.ts";
import { printed } from "./filters.ts";
import { announce } from "./jobs.ts";
import { muted } from "./loadout.ts";
import { cost,payment } from "./payment.ts";

export const youCuiJun={
  versionKey:"msgs-14380-classic",
  skillIds:["sk-14382","sk-14384","sk-14385"],
} as const;

// Single-general face-up trial. The trusted dispatcher owns this state and
// the roster's friend tags. The client never supplies these or sees sealed IDs.
export type Retreat={
  versionKey:string;
  owner:number;
  suits?:Suit[];
  play?:{turn:number;seq:number;used:boolean};
  round?:{turn:number;count:number;sealed:number[];answered:number};
};

function valid(g:Game,s:Retreat,seq:number){
  const p=g.players[s.owner];
  return s.versionKey===youCuiJun.versionKey && g.sequence===seq && !g.result &&
    p?.life==="alive" && !p.concealed && !muted(p);
}

// sk-14385. Suit assignment policy is external: the reference specifies only
// the number to add. Never infer friendship from display names or teams.
export function fellowship(g:Game,s:Retreat,seq:number,friends:readonly boolean[],extra:readonly Suit[]){
  if(!valid(g,s,seq) || s.suits || g.turn.number!==0 || g.draft ||
     friends.length!==g.players.length || !friends[s.owner] ||
     extra.length!==Math.min(3,friends.filter(Boolean).length) ||
     new Set(extra).size!==extra.length || extra.some(v=>!["♠","♣","♦"].includes(v)))return false;
  s.suits=["♥",...extra];
  announce(g,s.owner,"共砺");
  return true;
}

// sk-14382. Called immediately after committing a single unconverted physical
// hand card, before other listeners change the hand. Responses do not qualify.
export function retreat(g:Game,s:Retreat,seq:number,accept:boolean){
  const actor=s.owner,p=g.players[actor],e=g.events[g.events.length-1];
  if(!valid(g,s,seq) || !s.suits || e?.type!=="play" || e.seq!==seq || e.as ||
     e.actor!==actor || e.turn!==g.turn.number || !g.resolving.includes(e.card) ||
     s.round?.answered===seq || (s.round && s.round.turn!==g.turn.number))return;
  const last=g.transfers[g.transfers.length-1];
  if(last?.id!==e.card || last.src!==hand(actor) || last.dst!==table)return;
  const used=printed(g,p,e.card);
  if(!s.suits.includes(used.suit) || used.rank<=(s.round?.count??0) ||
     p.hand.some(id=>printed(g,p,id).rank<=used.rank))return;
  const sealed=p.hand.filter(id=>printed(g,p,id).suit===used.suit);
  const r=s.round??{turn:g.turn.number,count:0,sealed:[],answered:seq};
  s.round=r;
  r.answered=seq;
  if(!accept)return "declined";
  announce(g,actor,"顺逸");
  r.count++;
  for(const id of sealed){
    move(g,id,detach(g,p,id,id===sealed[0]),table);
    move(g,id,table,attached(actor));
    r.sealed.push(id);
  }
  draw(g,p,1);
  return "draw";
}

// Materialize private attachments solely for ledger and invariant checks.
// Never pass the projection to perspective(): ordinary fields are public.
export function retreatLedger(g:Game,s:Retreat):Game {
  const players=g.players.map(p=>p.seat===s.owner && s.round?.sealed.length?
    {...p,fields:[...p.fields??[],...s.round.sealed]}:p);
  return {...g,players};
}

// Host hook before advancing the turn number, even on a skipped end phase.
// Also invoke immediately on confirmed death. Suppression cannot strand cards.
export function finishRetreat(g:Game,s:Retreat,turn:number){
  if(s.versionKey!==youCuiJun.versionKey || !s.round || s.round.turn!==turn ||
     g.turn.number!==turn)return false;
  const p=g.players[s.owner];
  for(const id of s.round.sealed){
    move(g,id,attached(p.seat),table);
    if(p.life==="dead")discard(g,id,table);
    else receive(g,p,id,table);
  }
  delete s.round;
  return true;
}

// Every play phase, including a second phase on the same turn, gets its own
// limit. Replaying the phase event must never refresh a spent activation.
export function beginBiwei(g:Game,s:Retreat,seq:number){
  const e=g.events[g.events.length-1];
  if(!valid(g,s,seq) || !s.suits || g.turn.seat!==s.owner || g.turn.phase!=="play" ||
     e?.type!=="phase" || e.phase!=="play" || e.actor!==s.owner || e.turn!==g.turn.number ||
     e.seq!==seq || seq<=(s.play?.seq??-1))return false;
  s.play={turn:g.turn.number,seq,used:false};
  return true;
}

// sk-14384. Only the owner's chosen card and target enter the action. The
// target's qualifying cards are determined by the server after the cost.
export function biwei(g:Game,s:Retreat,seq:number,choice:{card:number;target:number}|null){
  const actor=s.owner,p=g.players[actor];
  if(!choice || !valid(g,s,seq) || !s.suits || !s.play || s.play.used ||
     s.play.turn!==g.turn.number || g.turn.phase!=="play" || g.turn.seat!==actor ||
     g.prompt?.kind!=="play" || g.prompt.actor!==actor)return;
  const {target,card}=choice,t=g.players[target];
  if(t?.life!=="alive" || t===p || !p.hand.includes(card) || !canTake(g,actor,actor,false,card))return;
  const rank=printed(g,p,card).rank;
  if(p.hand.some(id=>id!==card && printed(g,p,id).rank>=rank))return;
  s.play.used=true;
  announce(g,actor,"鄙位");
  payment(g,cost(actor,"鄙位",[card]));
  const cards=t.hand.filter(id=>printed(g,t,id).rank>=rank && canTake(g,target,target,false,id));
  if(!cards.length){
    s.play.used=false;
    return "reset";
  }
  payment(g,cost(target,"鄙位",cards));
  return "discard";
}
