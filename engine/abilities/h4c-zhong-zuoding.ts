import type {Game,Use,Option,Phase} from "../model.ts";
import {phases} from "../model.ts";
import {has} from "./loadout.ts";
import {printed} from "./filters.ts";
import {draw,emit,pick} from "../zones.ts";
import {deck,hand} from "../movement.ts";
import {omit,targetOption} from "./jobs.ts";
import {zhongHero,zuodingSkill} from "./h4c-zhong-binding.ts";

export type ZhongSource={owner:number;source:number;payer:number;card:number;targets:number[];token:number;turn:number;face:string;form:"printed"|"qixi"|"fan"|"lord";suit:number};
export type ZhongDamage={target:number;index:number;amount:number;turn:number;phase:number;at:number};
export type ZhongOffer=ZhongSource&{sourceSeq:number;eligible:number[]};
export type ZhongChecked=ZhongOffer&{hurt:readonly number[];alive:number[];checkedSeq:number;offered:boolean;at:number;damageCount:number;moveCount:number;vitals:number[]};
export type ZhongJournal=ZhongOffer&{target:number|null;draw:number;start:number;end:number};
export type ZhongStep={kind:"zhong";actor:number}&(
  {stage:"offer";source:ZhongSource}|{stage:"choose";offer:ZhongOffer;target:number|null});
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
  if(!present(g)||amount<=0)return;
  g.zhongDamage=[...g.zhongDamage??[],{target:actor,index:g.changes[actor].length-1,amount,turn:g.turn.number,phase:phases.indexOf(g.turn.phase),at:g.ticks.length}];
  if(g.turn.phase==="play"&&!g.zhongHurt?.includes(actor))g.zhongHurt=[...g.zhongHurt??[],actor];
}
function eligible(g:Game,owner:number,s:ZhongSource){
  if(!ready(g,owner)||g.turn.phase!=="play"||g.turn.seat!==s.source||owner===s.source||
    !g.resolving.includes(s.card)||s.suit!==0)return [];
  const hurt=g.zhongHurt??[];
  return s.targets.filter(i=>g.players[i]?.life==="alive"&&(!hurt.includes(owner)||!hurt.includes(i)));
}
// Observed scope: printed sources, Ganning Qixi in owned physical zones, single owned hand/stored Slash via Fan; no suitless material,
// raid target replacement, rescue or judge. These paths remain independently unproved.
export function queueZhong(g:Game,reversed:readonly Use[]){
  if(!present(g)||!reversed.length||g.raid)return;
  const u=reversed[0],p=g.players.find(t=>ready(g,t.seat)),actor=g.players[u.actor],raw=g.scenario.cards[u.card];
  if(!p||g.turn.phase!=="play"||u.actor!==g.turn.seat||p.seat===u.actor||u.virtual||u.materials||u.judging||u.rescuing||
    raw?.suit!=="♠"||printed(g,actor,u.card).suit!=="♠"||
    reversed.some(v=>v.actor!==u.actor||v.card!==u.card||v.as!==u.as||v.materials||v.virtual||v.target==null))return;
  const payer=u.paymentActor??u.actor,paid=g.players[payer];
  const lord=!!u.lordAttack&&payer!==u.actor&&actor.general?.name==="刘备"&&has(actor,"激将")&&!u.as&&raw.name==="杀"&&paid?.general?.faction==="蜀"&&paid.hand.includes(u.card)&&printed(g,paid,u.card).suit==="♠";
  if(u.lordAttack&&!lord)return;
  const stored=actor.storage.includes(u.card)&&actor.equipment.treasure!==undefined&&g.scenario.cards[actor.equipment.treasure]?.name==="木牛流马";
  const qixi=u.as==="过河拆桥"&&raw.name!==u.as&&actor.general?.name==="甘宁"&&has(actor,"奇袭")&&(actor.hand.includes(u.card)||Object.values(actor.equipment).includes(u.card)||stored);
  const fan=u.as==="火杀"&&raw.name==="杀"&&(actor.hand.includes(u.card)||stored)&&actor.equipment.weapon!==undefined&&g.scenario.cards[actor.equipment.weapon]?.name==="朱雀羽扇";
  if(u.as&&!qixi&&!fan)return;
  const targets=[...new Set(reversed.slice().reverse().map(v=>v.target!))];
  if(targets.length){
    const source:ZhongSource={owner:p.seat,source:u.actor,payer,card:u.card,targets,token:g.revision-1,turn:g.turn.number,face:u.as??raw.name,form:lord?"lord":qixi?"qixi":fan?"fan":"printed",suit:0};
    g.zhongSources=[...g.zhongSources??[],source];g.zhongQueued=[...g.zhongQueued??[],source];
    g.stack.push({kind:"zhong",actor:p.seat,stage:"offer",source});
  }
}
function sourceEvent(g:Game,s:ZhongSource){
  return g.events.findLast(e=>e.type==="play"&&e.actor===s.source&&e.card===s.card&&(s.form==="printed"||s.form==="lord"?!e.as:e.as===s.face)&&e.turn===g.turn.number);
}
const mark=(seq:number)=>zuodingSkill.key+"/seen/"+seq;
export function stepZhong(g:Game,e:ZhongStep){
  const owner=e.actor;
  if(e.stage==="offer"){
    const id=g.zhongSources?.findIndex(s=>s.token===e.source.token&&s.card===e.source.card&&s.source===e.source.source)??-1;
    if(id<0)throw Error("Missing queued 佐定 source");
    g.zhongSources=g.zhongSources!.filter((_,i)=>i!==id);g.zhongConsumed=[...g.zhongConsumed??[],e.source];
    const source=sourceEvent(g,e.source),list=eligible(g,owner,e.source);
    if(!source||!ready(g,owner)||g.turn.phase!=="play"||!g.resolving.includes(e.source.card)||g.turn.flags.includes(mark(source.seq)))return;
    const offer:ZhongOffer={...e.source,owner,sourceSeq:source.seq,eligible:list};
    g.zhongChecked=[...g.zhongChecked??[],{...offer,hurt:[...g.zhongHurt??[]],alive:e.source.targets.filter(i=>g.players[i]?.life==="alive"),checkedSeq:g.sequence,offered:list.length>0,at:g.ticks.length,damageCount:g.zhongDamage?.length??0,moveCount:g.transfers.length,vitals:g.changes.map(row=>row.length)}];
    if(!list.length)return;
    if(g.zhongOffer)throw Error("Overlapping 佐定 choice");g.zhongOffer=offer;
    const opts:Option[]=list.map(i=>targetOption(g.players[i],[{kind:"zhong",actor:owner,stage:"choose",offer,target:i}]));
    pick(g,owner,"佐定 · 选择摸牌者",[...opts,{...omit,steps:[{kind:"zhong",actor:owner,stage:"choose",offer,target:null}]}]);
    return;
  }
  const o=e.offer,source=sourceEvent(g,o),list=eligible(g,owner,o);
  if(o.owner!==owner||o.turn!==g.turn.number||source?.seq!==o.sourceSeq||!list.length||
    list.length!==o.eligible.length||list.some((i,n)=>i!==o.eligible[n])||
    g.turn.flags.includes(mark(o.sourceSeq))||e.target!==null&&!list.includes(e.target))throw Error("Invalid 佐定 source or target");
  if(!g.zhongOffer||JSON.stringify(g.zhongOffer)!==JSON.stringify(o))throw Error("Missing exact 佐定 menu witness");
  delete g.zhongOffer;
  g.turn.flags.push(mark(o.sourceSeq));
  const start=g.transfers.length;
  if(e.target!==null){
    emit(g,{type:"skill",actor:owner,name:"佐定",origin:{versionKey:zhongHero.versionKey,skillId:zuodingSkill.id,sourceId:"printed",branchId:"draw"}});
    draw(g,g.players[e.target],1);
  }
  const end=g.transfers.length,actual=e.target===null?0:g.transfers.slice(start,end).filter(m=>m.src===deck&&m.dst===hand(e.target!)).length;
  g.zhongJournal=[...g.zhongJournal??[],{...o,target:e.target,draw:actual,start,end}];
}
