import type {Card,General} from "../cards.ts";
import {isBlack} from "../cards.ts";
import type {Game,Player} from "../model.ts";
import {trialVitals} from "../health.ts";
import {receive} from "../movement.ts";
import {has,threatens} from "../rules.ts";
import {rule} from "../vm.ts";
import {detach,emit} from "../zones.ts";
import {printed,spent,spendOnce} from "./filters.ts";
import {announce,loseOne} from "./jobs.ts";
import {cost,payment} from "./payment.ts";
import {wonClash} from "./seizure.ts";

export const jia1190={
  name:"SP贾诩",versionKey:"msgs-1190-classic",gender:"男",faction:"魏",hp:3,skills:["缜略","间书","拥嫡"],
} as const;
const ids={"缜略":"sk-1247","间书":"sk-1248","拥嫡":"sk-1249"} as const;
type Skill=keyof typeof ids;
// Private state lives with the authoritative game, never in a spectator view.
type Duel={left:number;right:number;first?:number};
export type Jia1190={
  actor:number;mode:string;duel?:Duel;
  promoted?:{seat:number;skills:string[]};
};
function ready(g:Game,s:Jia1190,name:Skill){
  const p=g.players[s.actor];
  const hero: (General & {versionKey?:string})|undefined=p?.general;
  return (s.mode==="身份"||s.mode==="欢乐") && g.result===null && p?.life==="alive" &&
    hero?.versionKey===jia1190.versionKey && hero.name===jia1190.name && has(p,name) && !spent(p,name);
}
function cue(g:Game,s:Jia1190,name:Skill,branchId:string){
  announce(g,s.actor,name);
  return {seq:g.sequence,actor:s.actor,address:{versionKey:jia1190.versionKey,kind:"skill",sourceId:"printed",skillId:ids[name],branchId}};
}
// A pure veto cannot play audio. Only call the notifier on a committed public effect.
export function zhenlue(g:Game,s:Jia1190,card:Card,seat:number,window:"counter"|"target"){
  return ready(g,s,"缜略") && seat===s.actor && card.family===(window==="counter"?"锦囊":"延时");
}
export function publicZhenlue(g:Game,s:Jia1190,card:Card,seat:number,window:"counter"|"target"){
  if(zhenlue(g,s,card,seat,window))return cue(g,s,"缜略",window);
}
type Letter={card:number;left:number;right:number};
export function jianshu(g:Game,s:Jia1190,revision:number,choice:Letter|null){
  if(!choice || g.revision!==revision || s.duel || !ready(g,s,"间书") ||
    g.turn.seat!==s.actor || g.turn.phase!=="play" || g.prompt?.kind!=="play" || g.prompt.actor!==s.actor)return;
  const {card,left,right}=choice;
  const p=g.players[s.actor],a=g.players[left],b=g.players[right];
  if(!p.hand.includes(card) || !isBlack(printed(g,p,card)) || !a || !b || p===a || p===b || a===b ||
    a.life!=="alive" || b.life!=="alive" || !b.hand.length || has(a,"谦节") || has(b,"谦节") ||
    !threatens(g,b,left))return;
  spendOnce(p,"间书");
  receive(g,a,card,detach(g,p,card));
  s.duel={left,right};
  return cue(g,s,"间书","base");
}
export function duelChoices(g:Game,s:Jia1190,viewer:number){
  const d=s.duel;
  if(!d || g.result!==null)return [];
  const actor=d.first===undefined?d.left:d.right;
  return actor===viewer?g.players[actor].hand.slice():[];
}
// Both picks are mandatory after the transfer. The scheduler drains outstanding
// transfer reactions before opening this private continuation.
export function answer1190(g:Game,s:Jia1190,revision:number,actor:number,card:number){
  const d=s.duel;
  if(!d || revision!==g.revision)return false;
  const a=g.players[d.left],b=g.players[d.right];
  if(g.result!==null || [a,b].some(p=>p.life!=="alive" || !p.hand.length || has(p,"谦节")) ||
      (d.first!==undefined && !a.hand.includes(d.first))){
    delete s.duel;
    return false;
  }
  if(!duelChoices(g,s,actor).includes(card))return false;
  if(d.first===undefined){d.first=card;return true;}
  const first=d.first;
  const l=printed(g,a,first).rank,r=printed(g,b,card).rank;
  delete s.duel;
  emit(g,{type:"reveal",actor:a.seat,card:first});
  emit(g,{type:"reveal",actor:b.seat,card});
  if(l===r)g.stack.push(loseOne(b.seat),loseOne(a.seat));
  else {
    const win=rule("rankWin",l,r);
    const [winner,loser]=win?[a,b]:[b,a];
    g.stack.push(loseOne(loser.seat),{kind:"ability",name:"强制弃牌",actor:winner.seat,left:2});
    wonClash(g,winner.seat,loser.seat,win?[first,card]:[card,first]);
  }
  payment(g,cost(a.seat,"间书",[first]));
  payment(g,cost(b.seat,"间书",[card]));
  return true;
}

// The host supplies the printed lord tags from the trusted version registry.
// No identity, skill list or target hand is included in the public cue.
export function yongdi(g:Game,s:Jia1190,revision:number,target:number|null,lordTags:readonly string[]){
  const hit=g.stack[g.stack.length-1];
  if(target===null || s.duel || g.revision!==revision || !ready(g,s,"拥嫡") ||
    hit?.kind!=="afterDamage" || hit.reaction || hit.actor!==s.actor || hit.amount<=0)return;
  const t=g.players[target];
  if(!t || t.seat===s.actor || t.life!=="alive" || t.concealed || t.general?.gender!=="男")return;
  const delta={kind:5,amount:1};
  const next=trialVitals({hp:t.hp,cap:t.maxHp,life:0},delta,true);
  spendOnce(g.players[s.actor],"拥嫡");
  t.maxHp=next.cap;
  g.changes[target].push(delta);
  emit(g,{type:"gainMaxHp",actor:target,amount:1});
  const skills=t.role==="主公"?[]:t.general.skills.filter(k=>lordTags.includes(k));
  if(skills.length)s.promoted={seat:target,skills};
  return cue(g,s,"拥嫡",skills.length?"grant":"base");
}
export function empowered1190(s:Jia1190,p:Player,name:string){
  return s.promoted?.seat===p.seat && s.promoted.skills.includes(name) && p.life==="alive" && has(p,name);
}
