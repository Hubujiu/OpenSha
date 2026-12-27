// Adapted from #45 e029a52 h109c, with a revision-stamped private selection.
import type {Game,Effect,Player} from "../model.ts";
import {hand,receive,table} from "../movement.ts";
import {detach,draw,emit,pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {canGift} from "../ruleset/permissions.ts";
import {has} from "./loadout.ts";
const ma="msgs-3986-classic";
export const fumanKey=ma+"/sk-3987";
type Gift={id:number;target:number;turn:number;seq:number};
export type Mark={owner:number;gifts:Gift[]};
function active(p:Player){
  return p.general?.versionKey===ma && p.life==="alive" && !p.concealed && has(p,fumanKey);
}
function targets(g:Game,p:Player){
  return g.players.filter(t=>t!==p && t.life==="alive" && !g.turn.flags.includes("抚蛮/"+t.seat));
}
function materials(g:Game,p:Player){
  return p.hand.filter(i=>slash(g,i) && canGift(g,p.seat,i));
}
export function canGive(g:Game,p:Player){
  return g.scenario.identity && active(p) && g.turn.seat===p.seat && g.turn.phase==="play" &&
    targets(g,p).length && materials(g,p).length;
}
export function giftMenu(g:Game,e:Extract<Effect,{kind:"selectSkill"}>){
  const {actor:owner,cards}=e,p=g.players[owner],id=cards[0];
  if(!canGive(g,p))throw Error("Invalid Fuman owner");
  if(!cards.length)return pick(g,owner,"抚蛮 · 杀",[...materials(g,p).map(card=>({
    label:label(g,card),card,steps:[{...e,cards:[card]}]})),omit]);
  if(!materials(g,p).includes(id))throw Error("Invalid Fuman payment");
  if(!e.targets.length)return pick(g,owner,"抚蛮 · 交给",[...targets(g,p).map(t=>
    targetOption(t,[{...e,targets:[t.seat]}])),omit]);
  const target=e.targets[0],flag="抚蛮/"+target;
  if(!targets(g,p).includes(g.players[target]))throw Error("Invalid Fuman target");
  const s=g.h109c??{owner,gifts:[]};
  emit(g,{type:"skill",actor:owner,name:"抚蛮",origin:{versionKey:ma,skillId:"sk-3987",sourceId:"printed",branchId:"base"}});
  g.turn.flags.push(flag);
  receive(g,g.players[target],id,detach(g,p,id));
  const gift={id,target,turn:g.turn.number,seq:g.sequence};
  g.h109c={...s,gifts:[...s.gifts.filter(x=>x.id!==id),gift]};
}
// Call before the next action clears transfers. Reply/discard/transfer alone
// consumes the mark without earning a draw. Do not mutate previous snapshots.
export function fumanUse(g:Game){
  const s=g.h109c;
  if(!s || g.players[s.owner].general?.versionKey!==ma || g.result)return 0;
  const remaining:Gift[]=[];
  let rewards=0;
  for(const gift of s.gifts){
    const {id,target,seq}=gift;
    const departure=g.transfers.find(t=>t.id===id && t.src===hand(target));
    if(!departure){if(g.players[target].hand.includes(id))remaining.push(gift);continue}
    if(departure.dst===table && active(g.players[s.owner]) &&
      g.events.some(e=>e.seq>seq && e.type==="play" && e.actor===target && e.card===id && !e.as))rewards++;
  }
  g.h109c={...s,gifts:remaining};
  for(let i=0;i<rewards;i++)draw(g,g.players[s.owner],1);
  return rewards;
}
export function fumanEnd(g:Game,seat:number){
  const s=g.h109c;
  if(!s || g.players[s.owner].general?.versionKey!==ma || g.turn.seat!==seat || (g.turn.phase!=="end" && g.stack.at(-1)?.kind!=="next"))return false;
  g.h109c={...s,gifts:s.gifts.filter(x=>x.target!==seat || g.turn.number<=x.turn)};
}

function slash(g:Game,id:number){
  const e=g.scenario.cards[id]?.effect;
  return e?.kind==="attack" && e.aim==="other";
}

