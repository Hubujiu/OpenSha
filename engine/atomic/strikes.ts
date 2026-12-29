import {announceSkill,applyDraw} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Suit} from "../cards.ts";
import type {Game,Use} from "../model.ts";
import {useTimings} from "../model.ts";
import {has} from "../abilities/loadout.ts";
import {printed} from "../abilities/filters.ts";
import {label} from "../abilities/jobs.ts";
import {deck,processCard} from "../movement.ts";
import {def,emit,pick,settle,takeTop} from "../zones.ts";
import {zoneSelections} from "../use.ts";
import {resolveEffect} from "../effects.ts";
import {strikeById,strikeFor,permittedTarget,resolvePlan,revealCount,matchBonus,refused} from "../skill-dsl/strike-book.ts";
import type {Contest,Marks,StrikeProgram} from "../skill-dsl/strikes.ts";

type Binding={id:number;owner:number};
type Target={serial:number;target:number};
type ContestWindow=Target&{plan?:number;reward?:true};
type Listener=Binding&{
  marks:Suit[];
  targets:(Target&{accepted:boolean;suits:Suit[]})[];
  pending?:ContestWindow;
};
export type StrikeWindow={serial:number;listeners:Listener[]};
export type StrikeChoice={kind:"strikeChoice";id:number;owner:number;actor:number}&(
  {stage:"offer";use:Use;accept:boolean}|
  {stage:"plan";plan:number}|
  {stage:"obtain";card:number|null});
export type StrikeRecord=Binding&Target&(
  {kind:"record";user:number;card:number;suit:Suit}|
  {kind:"clear"}|
  {kind:"publish";seq:number;bonus:number;start:number;shown:number[]});

export function startStrikes(g:Game){
  if(!g.scenario.identity)return;
  if(g.strikes){
    for(const p of g.players)delete p.mountedSilence;
    return;
  }
  for(const p of g.players){
    const a=strikeFor(p.general?.versionKey);
    if(a)(g.strikes??={serial:0,listeners:[]}).listeners.push({owner:p.seat,id:a.id,marks:[],targets:[]});
  }
}
function enabled(g:Game,s:Listener,a:StrikeProgram){
  const p=g.players[s.owner];
  return !g.result&&p?.life==="alive"&&p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function single(g:Game,user:number,u:Pick<Use,"card"|"materials">){
  const ids=u.materials??[u.card],card=ids[0];
  if(ids.length!==1||!g.scenario.cards[card]||!g.players[user])return;
  return {card,suit:printed(g,g.players[user],card).suit};
}
function recordSuit(g:Game,s:Listener,u:Use,point:string){
  if(u.judging||!(point===useTimings[1]&&s.owner===u.actor||
    point===useTimings[5]&&u.target===s.owner&&u.actor!==s.owner))return;
  const item=single(g,u.actor,u);
  if(!item||s.marks.includes(item.suit))return;
  s.marks.push(item.suit);
  (g.strikeRecords??=[]).push({kind:"record",id:s.id,owner:s.owner,user:u.actor,
    serial:u.strikeId!,target:u.target??s.owner,...item});
}
function expireUse(g:Game,s:Listener,serial:number){
  for(const entry of s.targets){
    if(entry.serial!==serial||!entry.accepted||strikeById(s.id)?.strike!=="onlyTarget")continue;
    s.marks=[];
    (g.strikeRecords??=[]).push({kind:"clear",id:s.id,owner:s.owner,serial,target:entry.target});
  }
  s.targets=s.targets.filter(w=>w.serial!==serial);
}
function eligible(g:Game,s:Listener,a:StrikeProgram,u:Use){
  const t=u.target;
  if(u.strikeId==null||u.actor!==s.owner||t==null||t===s.owner||s.pending||
    g.players[t]?.life!=="alive"||s.targets.some(w=>w.serial===u.strikeId&&w.target===t))return false;
  const e=def(g,u).effect;
  return e.kind==="attack"&&e.aim==="other"&&
    permittedTarget(a,u.chosen??[t,...u.extra??[]],t);
}
export function strikeTiming(g:Game,u:Use,point:string){
  if(u.strikeId==null)return;
  for(const s of g.strikes!.listeners){
    if(point===useTimings[11]){expireUse(g,s,u.strikeId);continue;}
    const a=strikeById(s.id)!;
    if(!enabled(g,s,a))continue;
    if(a.strike==="onlyTarget")recordSuit(g,s,u,point);
    if(point!==useTimings[4]||!eligible(g,s,a,u))continue;
    pick(g,s.owner,a.title,[true,false].map(accept=>({
      label:accept?"发动":"放弃",steps:[{kind:"strikeChoice",id:a.id,owner:s.owner,
        actor:s.owner,stage:"offer",use:u,accept}]})));
  }
}

// Only replace the selected continuation. The preceding match may still
// reference its own immutable target and use objects after a cold resume.
function bindTarget(g:Game,u:Use){
  const index=g.stack.findIndex(e=>e.kind==="target"&&e.use.strikeId===u.strikeId&&e.use.target===u.target);
  if(index<0)throw Error("Detached target");
  g.stack[index]={kind:"target",use:u};
}
function publish(g:Game,a:StrikeProgram,s:Listener,w:Target,branchId:string){
  announceSkill(g,atom.announce(s.owner,a.title,{versionKey:a.versionKey,
    skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed",branchId}));
  const record={kind:"publish" as const,id:s.id,owner:s.owner,serial:w.serial,target:w.target,
    seq:g.sequence,start:g.transfers.length,bonus:0,shown:[] as number[]};
  (g.strikeRecords??=[]).push(record);
  return record;
}
function reserveReveal(g:Game,a:Marks,s:Listener,w:Target,u:Use){
  const record=publish(g,a,s,w,a.cue);
  // Keep the complete group out of the discard pile across a refill.
  const count=revealCount(a,s.marks.length);
  for(let i=0;i<count;i++){
    const card=takeTop(g);
    if(card===null)break;
    processCard(g,card,deck);
    record.shown.push(card);
    emit(g,{type:"reveal",actor:s.owner,card});
  }
  record.bonus=matchBonus(a,s.marks,record.shown.map(id=>g.scenario.cards[id].suit));
  for(const card of record.shown)settle(g,card);
  bindTarget(g,{...u,bonus:(u.bonus??0)+record.bonus});
}
export function denySuit(g:Game,serial:number|undefined,actor:number,u:Pick<Use,"card"|"materials">){
  if(serial==null)return false;
  const entry=g.strikes?.listeners.flatMap(s=>s.targets).find(w=>w.serial===serial&&w.target===actor&&w.accepted);
  const item=entry&&single(g,actor,u);
  return !!item&&refused(entry.suits,[item.suit]);
}
function planMenu(g:Game,a:Contest,s:Listener){
  const w=s.pending!,defending=w.plan!=null,actor=defending?w.target:s.owner;
  pick(g,actor,a.title+" · "+a.contest[1],a.plans.map((p,plan)=>({
    label:(defending?a.contest[2]:"")+p.label,
    steps:[{kind:"strikeChoice",stage:"plan",actor,owner:s.owner,id:a.id,plan}]})));
}
function opaqueMenu(g:Game,s:Listener){
  return zoneSelections(g,s.owner,s.pending!.target,true,false).map(row=>row.card);
}
function counterPlan(g:Game,a:Contest,s:Listener,reply:number){
  const w=s.pending!,p=resolvePlan(a,w.plan!,reply);
  publish(g,a,s,w,p?.cue??a.contest[3]);
  if(p&&p.reward[0]==="obtain"){
    const cards=opaqueMenu(g,s);
    if(cards.length){
      w.reward=true;
      pick(g,s.owner,a.title+" · "+p.reward[2],cards.map(card=>({
        label:card===null?"随机手牌":label(g,card),
        steps:[{kind:"strikeChoice",stage:"obtain",actor:s.owner,owner:s.owner,id:a.id,card}]})));
      return;
    }
  }
  delete s.pending;
  if(p&&p.reward[0]==="draw")applyDraw(g,atom.draw(s.owner,p.reward[1]));
}
export function resolveStrikeChoice(g:Game,e:StrikeChoice){
  const a=strikeById(e.id),s=g.strikes?.listeners.find(w=>w.id===e.id&&w.owner===e.owner);
  if(!a||!s||!enabled(g,s,a))throw Error("Inactive target program");
  if(e.stage==="offer"){
    const u=e.use;
    if(e.actor!==s.owner||!eligible(g,s,a,u))throw Error("Expired target offer");
    const w={serial:u.strikeId!,target:u.target!};
    s.targets.push({...w,accepted:e.accept,suits:e.accept?s.marks.slice():[]});
    if(!e.accept)return;
    if(a.strike==="onlyTarget")return reserveReveal(g,a,s,w,u);
    g.players[w.target].mountedSilence=true;
    bindTarget(g,{...u,unanswerable:true});
    s.pending=w;
    return planMenu(g,a,s);
  }
  const w=s.pending;
  if(a.strike!=="eachTarget"||!w||!s.targets.some(t=>t.accepted&&t.serial===w.serial&&t.target===w.target))
    throw Error("Missing bound plan");
  if(e.stage==="obtain"){
    if(!w.reward||e.actor!==s.owner||!opaqueMenu(g,s).includes(e.card))throw Error("Expired obtain choice");
    delete s.pending;
    return resolveEffect(g,{kind:"take",actor:s.owner,target:w.target,card:e.card,obtain:true});
  }
  if(w.reward||!a.plans[e.plan]||e.actor!==(w.plan==null?s.owner:w.target))throw Error("Expired sealed plan");
  if(w.plan!=null)return counterPlan(g,a,s,e.plan);
  w.plan=e.plan;
  planMenu(g,a,s);
}
