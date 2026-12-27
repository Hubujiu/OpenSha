import {resolveEffect} from "../effects.ts";
import type {DamageEffect,Game,Use} from "../model.ts";
import {canDuel} from "../rules.ts";
import {allowed,canGift,canTake} from "../ruleset/permissions.ts";
import {commit,zoneOptions} from "../use.ts";
import {def,pick} from "../zones.ts";
import {eligible} from "./filters.ts";
import {announce,owned} from "./jobs.ts";
import {cost,payment} from "./payment.ts";

export const qiSunJian={versionKey:"msgs-13955-classic",skillIds:["sk-13957","sk-13958"]} as const;
export type Tiger={versionKey:string;actor:number};
export type Pingtao=Tiger & {turn:number;phaseSeq:number;spent:boolean;bonus:number;pending?:number};

function active(g:Game,b:Tiger){
  const p=g.players[b.actor];
  return !g.result && b.versionKey===qiSunJian.versionKey && p?.life==="alive" && !p.concealed;
}
// A trusted dispatcher creates a fresh object at every play phase, including extra phases.
export function pingPhase(g:Game,b:Tiger):Pingtao{
  return {...b,turn:g.turn.number,phaseSeq:g.sequence,spent:false,bonus:0};
}
function current(g:Game,b:Pingtao){
  return active(g,b) && b.turn===g.turn.number && g.turn.phase==="play" &&
    b.actor===g.turn.seat && b.phaseSeq<=g.sequence;
}
export function extraUses(g:Game,b:Pingtao){
  return current(g,b)?b.bonus:0;
}
function slash(g:Game,actor:number,target:number){
  const card=g.scenario.cards.findIndex(c=>c.name==="杀");
  const u:Use={actor,card,target,as:"杀",materials:[]};
  if(card>=0 && canDuel(g.players[target]) && allowed(g,actor,"@canUse",g.scenario.cards[card]) &&
    eligible(g,u,g.scenario.cards[card],target))return u;
}
export function pacify(g:Game,b:Pingtao,seq:number,target:number|null){
  if(!current(g,b) || b.spent || seq!==g.sequence || g.prompt?.kind!=="play" ||
     g.prompt.actor!==b.actor || target===null || target===b.actor || g.players[target]?.life!=="alive")return false;
  if(!slash(g,b.actor,target) && !owned(g.players[target]).some(id=>canGift(g,target,id)))return false;
  b.spent=true;
  b.pending=target;
  announce(g,b.actor,"平讨");
  return true;
}
// The target alone may submit its private card ID. Null means electing to face the Slash.
export function answerPacify(g:Game,b:Pingtao,seq:number,seat:number,id:number|null){
  if(!current(g,b) || !b.spent || b.pending!==seat || seq!==g.sequence || g.players[seat]?.life!=="alive")return;
  if(id===null){
    const use=slash(g,b.actor,seat);
    if(!use)return;
    delete b.pending;
    commit(g,use,false);
    return "slash";
  }
  if(!owned(g.players[seat]).includes(id) || !canGift(g,seat,id))return;
  delete b.pending;
  // Transfer before increasing the allowance, even if equipment loss schedules reactions.
  resolveEffect(g,{kind:"gift",actor:seat,target:b.actor,cards:[id]});
  b.bonus=1;
  return "gift";
}

// Single call at the source damage modifier window, before armor or prevention.
export function fierceHit(g:Game,b:Tiger,hit:DamageEffect){
  if(!active(g,b) || hit.source!==b.actor || !hit.slash || hit.propagated || hit.damage<=0 ||
    g.players[hit.target]?.life!=="alive")return false;
  const p=g.players[b.actor],alive=g.players.filter(t=>t.life==="alive");
  if(alive.some(t=>t.hp<p.hp) && alive.some(t=>t.hand.length<p.hand.length))return false;
  hit.damage++;
  announce(g,b.actor,"绝烈");
  return true;
}

// Called per designated target. Host supplies the actual suspended Use, not a client copy.
export function fierceStrip(g:Game,b:Tiger,seq:number,use:Use,id:number|null){
  const {actor,target}=use;
  if(!active(g,b) || actor!==b.actor || seq!==g.sequence || target===null || target===actor ||
    g.players[target]?.life!=="alive" || g.prompt || id===null || !owned(g.players[actor]).includes(id) ||
    !canTake(g,actor,actor,false,id))return false;
  const e=def(g,use).effect;
  if(e.kind!=="attack" || e.aim!=="other" || !zoneOptions(g,actor,target,false,false).length)return false;
  announce(g,actor,"绝烈");
  payment(g,cost(actor,"绝烈",[id]));
  // Hand identities stay sealed until the engine resolves its random discard.
  pick(g,actor,"绝烈 · 弃置一张牌",zoneOptions(g,actor,target,false,false));
  return true;
}
