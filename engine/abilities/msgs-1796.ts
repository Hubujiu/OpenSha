import type { Effect, Game, Request, Use } from "../model.ts";
import { assistants, lordTargets } from "../rules.ts";
import { def } from "../zones.ts";
import { has, learned } from "./loadout.ts";
import { discardOne, flag, show } from "./jobs.ts";
import { isCaptain, spent } from "./filters.ts";

// BWIKI 1796@36815. Supply the trusted version/owner association and call
// these hooks instead of the older print's same-name phase/target hooks.
export const versionKey="msgs-1796-classic";
export const liushan={
  xiangle: versionKey+"/sk-4674", // 38721
  fangquan: versionKey+"/sk-4676", // 20741
  ruoyu: versionKey+"/sk-4679", // 26609
  jijiang: versionKey+"/sk-4677", // 38987, derived from ruoyu
} as const;
type Trigger={key:string;owner:number;at:number};

function current(g:Game,e:Trigger,key:string){
  return e.key===key && g.revision===e.at && g.result===null && g.players[e.owner]?.life==="alive";
}

// Called at this target's resolution boundary with the attacker's private
// decision. Null rejects the surcharge for this target only. The original
// use owns settlement of its materials, attack quota and remaining targets.
export function xiangle(g:Game,e:Trigger,u:Use,card:number|null):Effect[]|undefined {
  const p=g.players[u.actor];
  if(!current(g,e,liushan.xiangle) || !has(g.players[e.owner],"享乐") ||
    u.target!==e.owner || u.taxed || p?.life!=="alive" || !g.scenario.cards[u.card])return;
  const effect=def(g,u).effect;
  if(effect.kind!=="attack" || effect.aim!=="other")return;
  const start=show(e.owner,"享乐");
  if(card===null)return [start,{kind:"time",point:"使用结算结束时",use:u}];
  if(!p.hand.includes(card) || g.scenario.cards[card].family!=="基本" ||
    (u.materials??[u.card]).includes(card))return;
  return [start,discardOne(u.actor,card),{kind:"target",use:{...u,taxed:true}}];
}

// A skipped play stage is still entered by the host, with checked:true.
// Keep the marker separate from the old 放权 marker to avoid double grants.
export function fangquan(g:Game,e:Trigger,skip:boolean):Effect[]|undefined {
  if(!current(g,e,liushan.fangquan) || g.turn.seat!==e.owner ||
    !has(g.players[e.owner],"放权") || g.turn.phase!=="draw" ||
    g.turn.skipped.includes("play") || g.turn.flags.includes(e.key+"/asked"))return;
  const steps=[flag(e.key+"/asked")];
  if(skip)steps.push(show(e.owner,"放权"),flag(e.key),{kind:"skip",phase:"play"});
  return steps;
}

export function handLimit(g:Game,e:Trigger,ordinary:number){
  return current(g,e,liushan.fangquan) && e.owner===g.turn.seat &&
    g.turn.flags.includes(e.key) ? g.players[e.owner].maxHp : ordinary;
}

// Issue once at turn end, after discards. A decline closes the question.
export function delegate(g:Game,e:Trigger,choice:{card:number;target:number}|null):Effect[]|undefined{
  if(!current(g,e,liushan.fangquan) || e.owner!==g.turn.seat || g.turn.phase!=="end" ||
    !g.turn.flags.includes(e.key) || !g.turn.skipped.includes("play") ||
    g.turn.flags.includes(e.key+"/closed"))return;
  const close=flag(e.key+"/closed");
  if(!choice)return [close];
  const {card,target}=choice;
  if(target===e.owner || g.players[target]?.life!=="alive" ||
    !g.players[e.owner].hand.includes(card))return;
  return [close,discardOne(e.owner,card),{kind:"extraTurn",target}];
}

// Growth is certified by the laboratory captain kernel. Identity mode must
// add its own growth and awakening receipts before enabling this print.
export function ruoyu(g:Game,e:Trigger):Effect[]|undefined{
  const p=g.players[e.owner];
  if(!current(g,e,liushan.ruoyu) || g.turn.seat!==e.owner || g.turn.phase!=="prepare" ||
    g.turn.skipped.includes("prepare") || !isCaptain(g,p) || !has(p,"若愚") ||
    spent(p,"若愚") || g.players.some(q=>q.life==="alive" && q.hp<p.hp))return;
  return [{kind:"legacy",actor:e.owner,name:"若愚"}];
}

// Use the native request queue: a Shu ally pays the physical slash,
// the lord is credited as user. Duel/invasion and borrowed sword retain
// their own continuations. Declining the activation spends nothing.
export function jijiang(g:Game,e:Trigger,target:number|null):Effect[]|undefined{
  const p=g.players[e.owner],q=g.prompt;
  if(!current(g,e,liushan.jijiang) || q?.actor!==e.owner || !isCaptain(g,p) ||
    !spent(p,"若愚") || !learned(p,"激将"))return;
  let request:Request;
  if(q.kind==="play"){
    if(target===null || g.turn.seat!==e.owner || g.turn.phase!=="play" ||
      !lordTargets(g,p).includes(target))return;
    request={kind:"lordAttack",actor:e.owner,target};
  }else if((q.kind==="duel" || q.kind==="borrow") && !q.called && target===null)request=q;
  else return;
  const seats=assistants(g,request);
  if(!seats.length)return;
  const steps=[show(e.owner,"激将")];
  // The lab's learned 激将 additionally offers a draw for off-turn slashes.
  // This print has no such bonus. Block that lab-only follow-up at source.
  if(!g.turn.flags.includes("援军"))steps.push(flag("援军"));
  steps.push({kind:"request",request,seats});
  return steps;
}
