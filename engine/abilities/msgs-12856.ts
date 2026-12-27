import type { Game, Use } from "../model.ts";
import type { Card } from "../cards.ts";
import { def, emit, randomIndex, remove } from "../zones.ts";
import { receive, table, trash } from "../movement.ts";
import { dispatch } from "../triggers.ts";
import { has } from "../rules.ts";
import { rule } from "../vm.ts";
import { cost, payment } from "./payment.ts";
import { printed } from "./filters.ts";
import { wounds } from "./jobs.ts";
import { muted } from "./loadout.ts";
import { wonClash } from "./seizure.ts";

// 12856@35522. Never bind by the legacy 祝融 skill captions.
export const mouZhurong={
  versionKey:"msgs-12856-classic",name:"谋祝融",version:"经典",
  skills:{"sk-12858":"烈刃","sk-12857":"巨象"},
} as const;
function cue(skillId:keyof typeof mouZhurong.skills,branchId:string){
  return {versionKey:mouZhurong.versionKey,sourceId:"printed",kind:"skill",skillId,branchId} as const;
}
export const zhurongCues={
  duel:cue("sk-12858","duel"),strike:cue("sk-12858","strike"),
  immune:cue("sk-12857","immune"),recover:cue("sk-12857","recover"),gift:cue("sk-12857","gift"),
};

type Duel={seq:number;turn:number;target:number;sealed?:number;won?:boolean};
type Raid={seq:number;turn:number;actor:number;ids:number[];blocked?:boolean};
// Save atomically alongside Game. Only addresses and the native view are public.
export type ZhurongState={
  owner:number;versionKey:string;lastPlay?:number;ownRaid?:number;end?:number;
  duels:Duel[];raids:Raid[];outside:number[];
};

// Isolated training only. Supply both confirmed faces before play, after dealing.
// Both definitions are public from setup so neither the seed nor selected id is
// revealed by a changing scenario. Unissued ids are in a private external zone.
// A host needs a new ledger zone and scenario revision before live registration.
export function zhurongBench(g:Game,owner:number,faces:readonly Card[]):ZhurongState{
  if(!g.scenario.training || g.scenario.identity || g.scenario.contest || !g.players[owner] ||
      g.scenario.id.endsWith("+12856") || faces.length!==2 ||
      faces.some(c=>c.name!=="南蛮入侵" || c.rank!==7 || c.effect.kind!=="invasion"))
    throw Error("Expected two external sevens on a fresh training bench");
  const base=g.scenario.cards.length;
  g.scenario={...g.scenario,id:g.scenario.id+"+12856",cards:[...g.scenario.cards,...faces]};
  return {owner,versionKey:mouZhurong.versionKey,duels:[],raids:[],outside:[base,base+1]};
}

function bound(g:Game,s:ZhurongState){
  return s.versionKey===mouZhurong.versionKey && g.result===null && !g.draft &&
    g.turn.number>0 && !!g.players[s.owner];
}
function enabled(g:Game,s:ZhurongState,name:"烈刃"|"巨象"){
  const p=g.players[s.owner];
  return bound(g,s) && p.life==="alive" && !p.concealed && !muted(p) &&
    p.withheld!==name && (name==="巨象" || !p.pressure);
}
function canCompare(g:Game,s:ZhurongState,target:number){
  const t=g.players[target];
  return enabled(g,s,"烈刃") && target!==s.owner && t?.life==="alive" && !has(t,"谦节") &&
    t.hand.length>0 && g.players[s.owner].hand.length>0;
}

// Trusted hook immediately after commit. For attacks pass the final unique
// target list on the use. Ask for a duel only at 指定目标后, before responses.
export function zhurongUse(g:Game,s:ZhurongState,u:Use){
  const e=g.events[g.events.length-1];
  if(!bound(g,s) || e?.type!=="play" || e.seq!==g.sequence || e.turn!==g.turn.number ||
      e.seq<=(s.lastPlay??-1) || e.actor!==u.actor || e.card!==u.card || e.as!==u.as ||
      e.target!==u.target)return;
  const ids=u.materials??[u.card];
  if(ids.some(id=>!g.resolving.includes(id)) || new Set(ids).size!==ids.length)return;
  s.lastPlay=e.seq;
  const card=def(g,u);
  if(card.name==="南蛮入侵"){
    if(e.actor===s.owner)s.ownRaid=e.turn;
    else s.raids.push({seq:e.seq,turn:e.turn,actor:e.actor,ids:ids.slice()});
    return e.seq;
  }
  if(e.actor!==s.owner || card.effect.kind!=="attack" || card.effect.aim!=="other" ||
      e.extra?.length || u.extra?.length || e.target===null ||
      (u.chosen && (u.chosen.length!==1 || u.chosen[0]!==e.target)) || !canCompare(g,s,e.target))return;
  s.duels.push({seq:e.seq,turn:e.turn,target:e.target});
  return e.seq;
}

// 12858@38994. No pre-draw, no damage prerequisite, no theft. The two
// private inputs converge before any hand size, card id or event changes.
export function lieren(g:Game,s:ZhurongState,seq:number,revision:number,actor:number,card:number|null){
  const d=s.duels[s.duels.length-1];
  if(!d || d.seq!==seq || d.turn!==g.turn.number || d.won || revision!==g.revision ||
      actor!==(d.sealed===undefined?s.owner:d.target) || !canCompare(g,s,d.target))return;
  if(card===null){
    if(d.sealed===undefined)s.duels.pop();
    return;
  }
  if(!g.players[actor].hand.includes(card))return;
  if(d.sealed===undefined){d.sealed=card;return;}
  const first=d.sealed;
  if(!g.players[s.owner].hand.includes(first))return;
  const left=printed(g,g.players[s.owner],first).rank,right=printed(g,g.players[actor],card).rank;
  emit(g,{type:"reveal",actor:s.owner,card:first});
  emit(g,{type:"reveal",actor,card});
  if(rule("rankWin",left,right)){
    wonClash(g,s.owner,actor,[first,card]);
    delete d.sealed;
    d.won=true;
  }else{
    if(right>left)wonClash(g,actor,s.owner,[card,first]);
    s.duels.pop();
  }
  payment(g,cost(s.owner,"烈刃",[first]));
  payment(g,cost(actor,"烈刃",[card]));
  return zhurongCues.duel;
}
export function lierenStrike(g:Game,s:ZhurongState,seq:number,revision:number,actor:number,target:number|null){
  const d=s.duels[s.duels.length-1];
  if(!d?.won || d.seq!==seq || d.turn!==g.turn.number || revision!==g.revision ||
      s.owner!==actor || !enabled(g,s,"烈刃"))return;
  if(target===null){s.duels.pop();return;}
  if(target===actor || target===d.target || g.players[target]?.life!=="alive")return;
  s.duels.pop();
  return {address:zhurongCues.strike,effect:wounds(actor,target)};
}

// 12857@24652. At owner target validation, bypass only this target on success.
// Keep the actual user distinct from any substituted damage source.
export function juxiangImmune(g:Game,s:ZhurongState,seq:number,target:number){
  const r=s.raids[s.raids.length-1];
  if(!r || r.seq!==seq || r.turn!==g.turn.number || r.blocked || target!==s.owner ||
      r.actor===s.owner || !enabled(g,s,"巨象"))return;
  r.blocked=true;
  return zhurongCues.immune;
}

// Trusted after-settle boundary in the same movement revision. Do not fish
// redirected cards back out of another zone or a later unrelated discard.
export function juxiangRecover(g:Game,s:ZhurongState,seq:number){
  const r=s.raids[s.raids.length-1];
  if(!r || r.seq!==seq || r.turn!==g.turn.number || !bound(g,s) ||
      r.ids.some(id=>g.resolving.includes(id)))return;
  s.raids.pop();
  if(r.actor===s.owner || !enabled(g,s,"巨象"))return;
  const ids=r.ids.filter(id=>{
    const last=g.transfers.filter(t=>t.id===id).pop();
    return last?.src===table && last.dst===trash && g.discardPile.includes(id);
  });
  if(!ids.length)return;
  for(const id of ids){
    remove(g.discardPile,id);
    receive(g,g.players[s.owner],id,trash,false);
  }
  dispatch(g,{point:"获得牌后",actor:s.owner,amount:ids.length});
  return zhurongCues.recover;
}

// End-phase entry. Null declines without advancing the seeded generator.
// The third clause is optional even though the first two are compulsory.
export function juxiangGift(g:Game,s:ZhurongState,revision:number,actor:number,target:number|null){
  const e=g.events[g.events.length-1];
  if(!enabled(g,s,"巨象") || actor!==s.owner || revision!==g.revision ||
      g.turn.seat!==actor || g.turn.phase!=="end" || g.turn.skipped.includes("end") ||
      e?.type!=="phase" || e.actor!==actor || e.phase!=="end" || e.turn!==g.turn.number ||
      e.seq!==g.sequence || e.seq<=(s.end??-1) || s.ownRaid===e.turn || !s.outside.length ||
      (target!==null && g.players[target]?.life!=="alive"))return;
  s.end=e.seq;
  if(target===null)return;
  const [id]=s.outside.splice(randomIndex(g,s.outside.length),1);
  g.players[target].hand.push(id);
  dispatch(g,{point:"获得牌后",actor:target,amount:1});
  return zhurongCues.gift;
}
