import type { Game } from "../model.ts";
import { resolveEffect } from "../effects.ts";
import { heal } from "../damage.ts";
import { receive,trash } from "../movement.ts";
import { remove } from "../zones.ts";
import { muted } from "./loadout.ts";

// Identity 2759@39005, 4775@38849, 4777@21142. Never bind the 2741 or 国战 prints.
export const jieLiaohua={versionKey:"msgs-2759-classic",name:"界廖化",version:"经典",
  skills:{"sk-4775":"当先","sk-4777":"伏枥"}} as const;
const base={versionKey:jieLiaohua.versionKey,kind:"skill",sourceId:"printed"} as const;
export const cues={
  start:{...base,skillId:"sk-4775",branchId:"start"},
  gain:{...base,skillId:"sk-4775",branchId:"gain"},
  recover:{...base,skillId:"sk-4777",branchId:"recover"},
  flip:{...base,skillId:"sk-4777",branchId:"flip"},
} as const;
export function startLiao(owner:number){
  return {owner,versionKey:jieLiaohua.versionKey as string,extraTurn:-1,extraActive:false,
    depth:-1,revived:false,declined:-1};
}
type Liao=ReturnType<typeof startLiao>;
function valid(g:Game,s:Liao){
  return s.versionKey===jieLiaohua.versionKey && !!g.players[s.owner] && g.turn.number>0 &&
    !g.draft && g.result===null && !g.scenario.contest;
}
function active(g:Game,s:Liao,name:"当先"|"伏枥"){
  const p=g.players[s.owner];
  return valid(g,s) && !muted(p) && !p.concealed && p.withheld!==name &&
    (name==="当先"?p.life==="alive":p.life==="dying" && !p.pressure);
}
export function discardedSlashes(g:Game){
  return g.discardPile.filter(id=>{
    const e=g.scenario.cards[id].effect;
    return e.kind==="attack" && e.aim==="other";
  });
}
// Same pre-prepare insertion boundary as 2741. Take one actual Slash
// (including elemental variants) first. The empty pile never skips play.
export function dangxian(g:Game,s:Liao,seq:number,card?:number){
  const e=g.events.at(-1),p=g.players[s.owner];
  if(!active(g,s,"当先") || g.prompt || s.extraTurn===g.turn.number || seq!==g.sequence ||
      g.turn.seat!==s.owner || g.turn.phase!=="prepare" || p.faceDown ||
      e?.type!=="turn" || e.actor!==s.owner || e.turn!==g.turn.number || e.seq!==seq)return;
  const at=g.stack.findLastIndex(x=>x.kind==="phase" && x.phase==="prepare");
  if(at<0)return;
  const choices=discardedSlashes(g),id=card??choices.at(-1);
  if(id!=null && !choices.includes(id))return;
  s.extraTurn=g.turn.number;
  s.extraActive=true;
  s.depth=at+1;
  g.stack.splice(s.depth,0,{kind:"phase",phase:"play"});
  if(id==null)return cues.start;
  remove(g.discardPile,id);
  receive(g,p,id,trash);
  return cues.gain;
}
// End only this phase's Slash quota. Do not clear turn-scoped restrictions.
export function closeDangxian(g:Game,s:Liao){
  if(!valid(g,s) || !s.extraActive || g.prompt || g.turn.seat!==s.owner ||
      s.extraTurn!==g.turn.number || g.turn.phase!=="play")return false;
  s.extraActive=false;
  g.turn.attacks=0;
  return true;
}

// Dying window only. Include the dying owner, exclude dead seats. Never
// derive the faction count from a concealed or unselected character.
export function fuli(g:Game,s:Liao,actor:number,revision:number,seq:number,accept:boolean){
  const e=g.events.at(-1),p=g.players[actor];
  if(actor!==s.owner || revision!==g.revision || !active(g,s,"伏枥") || s.revived || g.prompt ||
      s.declined===seq || typeof accept!=="boolean" || seq!==g.sequence || p.hp>0 ||
      e?.type!=="dying" || e.actor!==actor || e.seq!==seq || e.turn!==g.turn.number ||
      !g.stack.some(x=>x.kind==="rescue" && x.target===actor))return;
  if(!accept){s.declined=seq;return;}
  const live=g.players.filter(q=>q.life!=="dead");
  if(live.some(q=>!q.general || q.concealed) || p.maxHp<1)return;
  const factions=new Set(live.map(q=>q.general!.faction)).size;
  s.revived=true;
  heal(g,p,Math.min(p.maxHp,factions)-p.hp);
  if(live.some(q=>q!==p && q.hp>=p.hp))return cues.recover;
  resolveEffect(g,{kind:"ability",actor,name:"翻面"});
  return cues.flip;
}
