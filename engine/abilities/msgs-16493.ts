import {isBlack} from "../cards.ts";
import {resolveEffect} from "../effects.ts";
import type {DamageEffect,Game,Use} from "../model.ts";
import {canDuel,seatOrder} from "../rules.ts";
import {allowed,canGift} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {emit} from "../zones.ts";
import {eligible,printed} from "./filters.ts";
import {announce} from "./jobs.ts";

export const yuanLuBu={versionKey:"msgs-16493-classic",skillIds:["sk-16518","sk-16519"]} as const;
export type Raid={
  versionKey:string;actor:number;
  shown:number[]; // Number of successful show choices per seat over this match.
  lastPhase:number;
  queue?:{turn:number;seats:number[]};
  locks?:{turn:number;masks:number[]};
};
export function raidState(g:Game,versionKey:string,actor:number):Raid{
  return {versionKey,actor,shown:g.players.map(()=>0),lastPhase:-1};
}
function alive(g:Game,s:Raid){
  const p=g.players[s.actor];
  return s.versionKey===yuanLuBu.versionKey && p?.life==="alive" && !p.concealed && !g.result;
}
const ownPlay=(g:Game,s:Raid)=>alive(g,s) && g.turn.seat===s.actor && g.turn.phase==="play";

// The dispatcher calls this only at the play phase event, before the normal play menu.
export function startRaid(g:Game,s:Raid,seq:number,accept:boolean){
  const event=g.events[g.events.length-1];
  if(!ownPlay(g,s) || seq!==g.sequence || seq<=s.lastPhase || event?.seq!==seq ||
    event.type!=="phase" || event.actor!==s.actor || event.phase!=="play" ||
    event.turn!==g.turn.number || s.queue)return false;
  s.lastPhase=seq;
  if(!accept)return false;
  const seats=seatOrder(g,s.actor+1).filter(i=>i!==s.actor && g.players[i].life==="alive");
  if(!seats.length)return false;
  s.queue={seats,turn:g.turn.number};
  announce(g,s.actor,"掠阵");
  return true;
}

function attack(g:Game,s:Raid,target:number):Use|undefined{
  const actor=s.actor,card=g.scenario.cards.findIndex(c=>c.name==="杀");
  const use:Use={actor,card,target,as:"杀",materials:[]};
  if(card>=0 && canDuel(g.players[target]) && allowed(g,actor,"@canUse",g.scenario.cards[card]) &&
    eligible(g,use,g.scenario.cards[card],target))return use;
}

// Resume only after all nested response/damage windows have completed. Skip a
// dead seat or a seat that can neither reveal enough cards nor face a legal Slash.
export function nextRaid(g:Game,s:Raid){
  const q=s.queue;
  if(!q)return;
  if(ownPlay(g,s) && q.turn===g.turn.number){
    while(q.seats.length){
      const seat=q.seats[0],p=g.players[seat],count=s.shown[seat]+1;
      if(p.life==="alive"){
        const slash=!!attack(g,s,seat),show=p.hand.length>=count;
        if(show || slash)return {seat,count,show,slash};
      }
      q.seats.shift();
    }
  }
  delete s.queue;
}

const mask=(g:Game,seat:number,id:number)=>isBlack(printed(g,g.players[seat],id))?1:2;

// Called once per public, committed reveal by another character, including
// reveals not caused by 掠阵. Status stores colors only, never card IDs.
export function onRevealed(g:Game,s:Raid,seat:number,cards:readonly number[]){
  if(!alive(g,s) || s.actor!==g.turn.seat || s.actor===seat || g.players[seat]?.life!=="alive" ||
     !cards.length || cards.some(id=>!g.scenario.cards[id]))return;
  if(s.locks?.turn!==g.turn.number)s.locks={turn:g.turn.number,masks:g.players.map(()=>0)};
  for(const id of cards)s.locks.masks[seat]|=mask(g,seat,id);
}

// Query only for 使用, including a use in response. A pure 打出 is distinct.
export function mayUseHand(g:Game,s:Raid,seat:number,materials:readonly number[]){
  const l=s.locks;
  if(s.versionKey!==yuanLuBu.versionKey || !l || l.turn!==g.turn.number || g.turn.seat!==s.actor)return true;
  return !materials.some(id=>g.players[seat].hand.includes(id) && (mask(g,seat,id)&l.masks[seat])!==0);
}
export function endRaidTurn(s:Raid){
  delete s.locks;
  delete s.queue;
}

function reveal(g:Game,s:Raid,seat:number,cards:readonly number[]){
  for(const card of cards)emit(g,{type:"reveal",actor:seat,card});
  onRevealed(g,s,seat,cards);
}

// Null selects the virtual Slash. The current seat alone supplies its private selection.
export function answerRaid(g:Game,s:Raid,seq:number,seat:number,cards:readonly number[]|null){
  if(seq!==g.sequence || !ownPlay(g,s) || s.queue?.turn!==g.turn.number || s.queue.seats[0]!==seat ||
     g.players[seat]?.life!=="alive")return;
  if(cards===null){
    const use=attack(g,s,seat);
    if(!use)return;
    s.queue.seats.shift();
    commit(g,use,false);
    return "slash";
  }
  if(cards.length!==s.shown[seat]+1 || new Set(cards).size!==cards.length ||
    cards.some(id=>!g.players[seat].hand.includes(id)))return;
  s.queue.seats.shift();
  s.shown[seat]++;
  reveal(g,s,seat,cards);
  return "show";
}

// Single-use, trusted pre-damage hook. The victim alone can offer one card.
// Null is a refusal (also used automatically if the victim has no eligible hand).
export function awe(g:Game,s:Raid,seq:number,hit:DamageEffect,seat:number,id:number|null){
  if(!alive(g,s) || seq!==g.sequence || hit.source!==s.actor || seat!==hit.target ||
    seat===s.actor || hit.damage<=0 || g.players[seat]?.life!=="alive")return;
  if(id!==null && (!g.players[seat].hand.includes(id) || !canGift(g,seat,id)))return;
  announce(g,s.actor,"横威");
  if(id===null){
    hit.damage++;
    return "damage";
  }
  reveal(g,s,seat,[id]);
  resolveEffect(g,{kind:"gift",actor:seat,target:s.actor,cards:[id]});
  return "give";
}
