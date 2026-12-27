import type {Game,Use,Option,Phase} from "../model.ts";
import {has} from "./loadout.ts";
import {draw,emit,pick} from "../zones.ts";
import {deck,hand} from "../movement.ts";
import {omit,targetOption} from "./jobs.ts";
import {zhongHero,zuodingSkill} from "./h4c-zhong-binding.ts";

type Source={source:number;card:number;targets:number[]};
export type ZhongOffer=Source&{owner:number;sourceSeq:number;turn:number;eligible:number[]};
export type ZhongChecked=ZhongOffer&{hurt:readonly number[];alive:number[];checkedSeq:number;offered:boolean};
export type ZhongJournal=ZhongOffer&{target:number|null;draw:number;start:number;end:number};
export type ZhongStep={kind:"zhong";actor:number}&(
  {stage:"offer";source:Source}|{stage:"choose";offer:ZhongOffer;target:number|null});
function ready(g:Game,actor:number){
  const p=g.players[actor];
  return !!g.scenario.identity && !g.draft && g.result===null && p?.life==="alive" &&
    p.general?.versionKey===zhongHero.versionKey && has(p,zuodingSkill.key);
}
function present(g:Game){
  return !!g.scenario.identity&&g.players.some(p=>p.general?.versionKey===zhongHero.versionKey);
}
export function phaseZhong(g:Game,_phase:Phase){
  if(present(g))g.zhongHurt=[];
}
export function damageZhong(g:Game,actor:number,amount:number){
  if(present(g)&&g.turn.phase==="play"&&amount>0&&!g.zhongHurt?.includes(actor))g.zhongHurt=[...g.zhongHurt??[],actor];
}
function eligible(g:Game,owner:number,s:Source){
  if(!ready(g,owner)||g.turn.phase!=="play"||g.turn.seat!==s.source||owner===s.source||
    !g.resolving.includes(s.card)||g.scenario.cards[s.card]?.suit!=="♠")return [];
  const hurt=g.zhongHurt??[];
  return s.targets.filter(i=>g.players[i]?.life==="alive"&&(!hurt.includes(owner)||!hurt.includes(i)));
}
// Narrow first scope: real single physical card, no view-as, no virtual material,
// raid target replacement, rescue or judge. These paths remain independently unproved.
export function queueZhong(g:Game,reversed:readonly Use[]){
  if(!present(g)||!reversed.length||g.raid)return;
  const u=reversed[0],p=g.players.find(t=>ready(g,t.seat));
  if(!p||g.turn.phase!=="play"||u.actor!==g.turn.seat||p.seat===u.actor||
    u.as||u.materials||u.judging||u.rescuing||g.scenario.cards[u.card]?.suit!=="♠"||
    reversed.some(v=>v.actor!==u.actor||v.card!==u.card||v.as||v.materials||v.target==null))return;
  const targets=[...new Set(reversed.slice().reverse().map(v=>v.target!))];
  if(targets.length)g.stack.push({kind:"zhong",actor:p.seat,stage:"offer",source:{source:u.actor,card:u.card,targets}});
}
function sourceEvent(g:Game,s:Source){
  return g.events.findLast(e=>e.type==="play"&&e.actor===s.source&&e.card===s.card&&!e.as&&e.turn===g.turn.number);
}
const mark=(seq:number)=>zuodingSkill.key+"/seen/"+seq;
export function stepZhong(g:Game,e:ZhongStep){
  const owner=e.actor;
  if(e.stage==="offer"){
    const source=sourceEvent(g,e.source),list=eligible(g,owner,e.source);
    if(!source||!ready(g,owner)||g.turn.phase!=="play"||!g.resolving.includes(e.source.card)||g.turn.flags.includes(mark(source.seq)))return;
    const offer:ZhongOffer={...e.source,owner,sourceSeq:source.seq,turn:g.turn.number,eligible:list};
    g.zhongChecked=[...g.zhongChecked??[],{...offer,hurt:[...g.zhongHurt??[]],alive:e.source.targets.filter(i=>g.players[i]?.life==="alive"),checkedSeq:g.sequence,offered:list.length>0}];
    if(!list.length)return;
    const opts:Option[]=list.map(i=>targetOption(g.players[i],[{kind:"zhong",actor:owner,stage:"choose",offer,target:i}]));
    pick(g,owner,"佐定 · 选择摸牌者",[...opts,{...omit,steps:[{kind:"zhong",actor:owner,stage:"choose",offer,target:null}]}]);
    return;
  }
  const o=e.offer,source=sourceEvent(g,o),list=eligible(g,owner,o);
  if(o.owner!==owner||o.turn!==g.turn.number||source?.seq!==o.sourceSeq||!list.length||
    list.length!==o.eligible.length||list.some((i,n)=>i!==o.eligible[n])||
    g.turn.flags.includes(mark(o.sourceSeq))||e.target!==null&&!list.includes(e.target))throw Error("Invalid 佐定 source or target");
  g.turn.flags.push(mark(o.sourceSeq));
  const start=g.transfers.length;
  if(e.target!==null){
    emit(g,{type:"skill",actor:owner,name:"佐定",origin:{versionKey:zhongHero.versionKey,skillId:zuodingSkill.id,sourceId:"printed",branchId:"draw"}});
    draw(g,g.players[e.target],1);
  }
  const end=g.transfers.length,actual=e.target===null?0:g.transfers.slice(start,end).filter(m=>m.src===deck&&m.dst===hand(e.target!)).length;
  g.zhongJournal=[...g.zhongJournal??[],{...o,target:e.target,draw:actual,start,end}];
}
