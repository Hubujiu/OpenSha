import type {Game,Prompt,Effect,Option} from "../model.ts";
import {discard} from "../movement.ts";
import {canTake} from "../ruleset/permissions.ts";
import {owned} from "./jobs.ts";
import {detach,draw,emit,pick} from "../zones.ts";
import {muted} from "./loadout.ts";

import {hero,xunyi} from "./wz-binding.ts";
export {hero} from "./wz-binding.ts";
export type WZ={owner:number,partner?:number,opened?:boolean,lastHit?:number,hits:Hit[],pending?:Pending};
export type Board=Game & {wz?:WZ};
function exact(g:Game,actor:number){
  const h=g.players[actor]?.general;
  return !!h && "versionKey" in h && h.versionKey===hero.versionKey && "revision" in h &&
    h.revision===hero.revision && h.name===hero.name && h.hp===4 && h.faction==="蜀" &&
    h.gender==="男" && h.skills.length===1 && h.skills[0]===xunyi.key && !h.portable?.length && !g.result && !g.draft &&
    !g.scenario.contest && !!g.scenario.identity && !g.scenario.training && g.scenario.seats.length===5 && g.scenario.id==="identity-pilot-1-5-"+hero.versionKey;
}
export function bind(g:Board,actor:number){
  if(g.wz || !exact(g,actor))return false;
  g.wz={owner:actor,hits:[]};
  return true;
}
export function active(g:Board,actor:number){
  const p=g.players[actor];
  if(g.wz && g.wz.owner===actor && exact(g,actor) && p.life==="alive" && !p.concealed && p.withheld!=="殉义" && !muted(p))return g.wz;
}

type Hit={seq:number,turn:number,partner:number,source:number|null,actor:number,amount:number};
type Stage="mark"|"replace"|"discard";
type Pending={stage:Stage,actor:number,turn:number,seq:number,revision:number,left:number};
type Menu=Extract<Prompt,{kind:"pick"}>;
type After=Extract<Effect,{kind:"afterDamage"}>;
const titles={mark:"殉义 · 选择义角色",replace:"殉义 · 改选义角色",discard:"殉义 · 弃置一张牌"};
function announce(g:Board,branchId:Stage|"draw",target:number){
  const origin={versionKey:hero.versionKey,skillId:xunyi.id,sourceId:"printed" as const,branchId};
  const event={type:"skill" as const,actor:g.wz!.owner,name:"殉义",origin,target};
  emit(g,event);
}
function options(g:Board,stage:Stage,actor:number):Option[]{
  if(stage==="discard")return owned(g.players[actor]).filter(id=>canTake(g,actor,actor,false,id))
    .map(card=>({card,label:g.scenario.cards[card].name,steps:[]}));
  const choices:Option[]=g.players.filter(p=>p.life==="alive" && p.seat!==actor)
    .map(p=>({target:p.seat,label:"座位 "+(p.seat+1),steps:[]}));
  if(stage==="replace" && choices.length)choices.push({label:"放弃改选",steps:[]});
  return choices;
}
function offer(g:Board,stage:Stage,actor:number,left=1){
  const list=options(g,stage,actor);
  if(!list.length)return false;
  g.wz!.pending={stage,actor,turn:g.turn.number,seq:g.sequence,revision:g.revision,left};
  pick(g,actor,titles[stage],list);
  return true;
}
export function opening(g:Board){
  const s=g.wz,e=g.events.at(-1);
  if(!s || s.opened || g.turn.number!==1 || g.prompt || !active(g,s.owner) ||
    g.turn.seat!==g.first || e?.type!=="turn" || e.actor!==g.first || e.seq!==g.sequence || e.turn!==1)return false;
  s.opened=true;
  return offer(g,"mark",s.owner);
}
export function death(g:Board,victim:number){
  const s=g.wz;
  if(!s || g.players[victim]?.life!=="dead" || !g.events.some(e=>e.turn===g.turn.number && e.type==="death" && e.actor===victim))return false;
  if(victim===s.owner){
    delete s.partner;
    delete s.pending;
    s.hits=[];
    return false;
  }
  if(victim!==s.partner)return false;
  delete s.partner;
  if(!active(g,s.owner) || g.prompt || s.pending)return false;
  return offer(g,"replace",s.owner);
}

// Snapshot the relation at actual HP deduction. A rescue or a later
// re-selection must never charge the newly marked player for the old hit.
export function remember(g:Board){
  const s=g.wz,e=g.events.at(-1);
  if(!s || s.partner===undefined || e?.type!=="damage" || e.seq!==g.sequence ||
     e.turn!==g.turn.number || !Number.isSafeInteger(e.amount) || e.amount<1 ||
     (s.lastHit??-1)>=e.seq)return;
  const change=g.changes[e.actor]?.at(-1);
  if(change?.kind!==0 || change.amount!==e.amount)return;
  const member=(i:number|null)=>i===s.owner || i===s.partner;
  if(!member(e.source) && !member(e.actor))return;
  s.lastHit=e.seq;
  s.hits.push({seq:e.seq,turn:e.turn,partner:s.partner,actor:e.actor,source:e.source,amount:e.amount});
  return e.seq;
}
export function resolve(g:Board,e:After,seq?:number){
  const s=g.wz;
  if(!s || seq===undefined || e.reaction || g.prompt || s.pending)return false;
  const index=s.hits.findIndex(h=>h.seq===seq && h.actor===e.actor && h.source===e.source &&
    h.amount===e.amount && h.turn===g.turn.number);
  if(index<0)return false;
  const [hit]=s.hits.splice(index,1);
  if(!active(g,s.owner) || hit.partner!==s.partner || g.players[hit.partner].life!=="alive")return false;
  const other=(i:number|null)=>i===s.owner?hit.partner:i===hit.partner?s.owner:undefined;
  const gain=other(hit.source),pay=other(hit.actor);
  let done=false;
  if(gain!==undefined && hit.actor!==gain){
    for(let j=0;j<hit.amount;j++){
      announce(g,"draw",gain);
      draw(g,g.players[gain],1);
    }
    done=true;
  }
  if(pay!==undefined && hit.source!==pay)return offer(g,"discard",pay,hit.amount) || done;
  return done;
}
export function choose(g:Board,q:Menu,index:number){
  const s=g.wz,r=s?.pending;
  if(!s || !r || g.prompt || !active(g,s.owner) || r.revision+1!==g.revision ||
    q.actor!==r.actor || g.players[r.actor]?.life!=="alive" || q.title!==titles[r.stage] ||
    r.turn!==g.turn.number || r.seq!==g.sequence || !Number.isSafeInteger(index) ||
    index<0 || index>=q.options.length || JSON.stringify(q.options)!==JSON.stringify(options(g,r.stage,r.actor)))return false;
  const choice=q.options[index];
  delete s.pending;
  if(r.stage!=="discard"){
    if(choice.target===undefined)return r.stage==="replace";
    s.partner=choice.target;
    announce(g,r.stage,s.partner);
  }else{
    const card=choice.card!;
    announce(g,"discard",r.actor);
    discard(g,card,detach(g,g.players[r.actor],card));
    emit(g,{type:"discard",actor:r.actor,card});
    if(r.left>1)offer(g,"discard",r.actor,r.left-1);
  }
  return true;
}
