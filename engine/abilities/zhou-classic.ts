import {prohibits} from "../atomic/queries.ts";
import {inIdentityPool} from "../../content/identity-pool.ts";
import type {Game,Response,Reply,Attack,Option} from "../model.ts";
import {zhouClassic,zhongYong,zhouClassicProfile} from "./zhou-classic-binding.ts";
import {has,muted} from "./loadout.ts";
import {def,emit,pick,remove} from "../zones.ts";
import {hand,receive,table} from "../movement.ts";
import {attackRange,distance,responses,publicName} from "../rules.ts";
import {allowed} from "../ruleset/permissions.ts";
export type ClassicReceipt={actor:number;dodge:number;defender:number;attack:Attack;seq:number};
export type ZhouClassicStep={kind:"zhouClassic";receipt:ClassicReceipt;recipient:number};
function owner(g:Game,a:number){
  const p=g.players[a],h=p?.general;
  return inIdentityPool(g.scenario,zhouClassic) && !!g.scenario.identity && !g.draft && g.result===null &&
    p?.life==="alive" && !p.concealed && !muted(p) && p.withheld!==zhongYong && h?.versionKey===zhouClassic &&
    h.name===zhouClassicProfile.name && "revision" in h && h.revision===zhouClassicProfile.revision && has(p,zhongYong) &&
    g.turn.seat===a && g.turn.phase==="play";
}
function valid(g:Game,r:ClassicReceipt){
  const e=g.events.at(-1),a=r.attack;
  if(!owner(g,r.actor)||a.source!==r.actor||a.target!==r.defender||r.defender===r.actor||
    g.players[r.defender]?.life!=="alive"||e?.type!=="respond"||e.actor!==r.defender||e.seq!==r.seq||e.card!==r.dodge||e.as||
    e.turn!==g.turn.number||g.scenario.cards[r.dodge]?.effect.kind!=="evade"||!g.resolving.includes(r.dodge)||!g.resolving.includes(a.card))return false;
  const face=def(g,a).effect,used=g.events.findLast(x=>x.type==="play"&&x.actor===r.actor&&x.card===a.card&&x.as===a.as);
  return face.kind==="attack"&&face.aim==="other"&&used?.turn===g.turn.number&&used.seq<e.seq&&
    g.stack.some(x=>x.kind==="miss"&&x.attack.source===a.source&&x.attack.target===a.target&&x.attack.card===a.card);
}
// The native response handler calls this once after final physical dodge and before settlement.
export function offerZhouClassic(g:Game,q:Response,r:Reply|null){
  if(q.kind!=="evade"||!r||r.actor!==q.actor||r.as||r.materials||q.attack.target!==q.actor||q.source!==q.attack.source||
    q.attack.card!==q.card||(q.attack.needed??1)!==1||!owner(g,q.source))return false;
  const receipt:ClassicReceipt={actor:q.source,dodge:r.card,defender:q.actor,attack:q.attack,seq:g.sequence};
  const moved=g.transfers.filter(x=>x.id===r.card).at(-1);
  if(!valid(g,receipt)||moved?.src!==hand(q.actor)||moved.dst!==table)return false;
  const options:Option[]=g.players.filter(p=>p.life==="alive"&&p.seat!==q.actor).map(p=>({label:"将闪交给"+publicName(p),target:p.seat,priority:1,steps:[{kind:"zhouClassic",receipt,recipient:p.seat}]}));
  if(!options.length)return false;
  g.stack.push({kind:"settle",card:r.card});
  pick(g,q.source,"忠勇 · 交闪",[...options,{label:"放弃",steps:[]}]);return true;
}
// This exact classic skill follows the recipient, not the original defender.
// Physical paid slash, standard legal target/range; never invent a free card.
function followups(g:Game,a:number,t:number){
  if(!owner(g,a)||a===t||g.players[t]?.life!=="alive"||prohibits(g.players[t],"杀","attack",g.players[t].hand.length))return [];
  const p=g.players[a];
  return responses(g,{kind:"borrow",actor:a,source:a,target:t}).flatMap(x=>{
    if(x.type!=="respond"||x.as||x.materials||!p.hand.includes(x.card)||!allowed(g,a,"@canUse",def(g,x))||
      distance(g,a,t,x.card)>attackRange(g,p,x.card))return [];
    return [{label:def(g,x).name,card:x.card,target:t,priority:2,steps:[{kind:"launch" as const,use:{actor:a,target:t,card:x.card}}]}];
  });
}
export function resolveZhouClassic(g:Game,s:ZhouClassicStep){
  const r=s.receipt,t=s.recipient;
  if(!valid(g,r)||t===r.defender||g.players[t]?.life!=="alive")throw Error("Invalid classic ZhongYong receipt");
  remove(g.resolving,r.dodge);receive(g,g.players[t],r.dodge,table);
  emit(g,{type:"skill",actor:r.actor,name:"忠勇",origin:{versionKey:zhouClassic,skillId:"sk-2971",sourceId:"printed",branchId:"base"}});
  if(t===r.actor)return;
  const list=followups(g,r.actor,t);
  if(list.length)pick(g,r.actor,"忠勇 · 追杀",[...list,{label:"放弃",steps:[]}]);
}
