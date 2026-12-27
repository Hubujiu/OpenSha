import {wangHold} from "./wangjing-scope.ts";
import type {Game,Player,Action} from "../model.ts";
import {wangHero,jiejianKey,wangGiftHostId,wangRedirectHostId,wangRewardHostId,wangTrickHostId,wangUnifiedHostId,wangFireHostId,wangChainHostId,wangElementHostId} from "./wangjing-binding.ts";
import {has} from "./loadout.ts";
import {canGift} from "../ruleset/permissions.ts";
import {emit,pick} from "../zones.ts";
import {resolveEffect} from "../effects.ts";
import {hand} from "../movement.ts";
export type WangGiftState={actor:number;offered:number;marks:readonly {target:number;hp:number;turn:number}[];pending:null|{target:number|null;selected:readonly number[]}};
export type WangGiftStep={kind:"wangGift";actor:number}&({stage:"target";target:number}|{stage:"card";card:number}|{stage:"commit"}|{stage:"cancel"});
function active(g:Game,p:Player){return (g.scenario.id===wangGiftHostId||g.scenario.id===wangRedirectHostId||g.scenario.id===wangRewardHostId||g.scenario.id===wangTrickHostId||g.scenario.id===wangUnifiedHostId||g.scenario.id===wangElementHostId||g.scenario.id===wangChainHostId||g.scenario.id===wangFireHostId)&&!!g.scenario.identity&&!g.draft&&g.result===null&&p.general?.versionKey===wangHero.versionKey&&p.life==="alive"&&has(p,jiejianKey)&&g.turn.seat===p.seat&&g.turn.phase==="prepare"&&!g.turn.skipped.includes("prepare")}
const eligible=(g:Game,p:Player)=>p.hand.filter(id=>canGift(g,p.seat,id));
const targets=(g:Game,p:Player)=>g.players.filter(t=>t!==p&&t.life==="alive");
export function wangGiftOffer(g:Game,p:Player){
 if(!active(g,p)||!eligible(g,p).length||!targets(g,p).length||g.wangGift?.offered===g.turn.number)return;
 g.wangGift={actor:p.seat,offered:g.turn.number,marks:g.wangGift?.marks??[],pending:{target:null,selected:[]}};
 pick(g,p.seat,"节谏 · 选择受赠者",[
  ...targets(g,p).map(t=>({label:"座位 "+(t.seat+1),target:t.seat,steps:[{kind:"wangGift" as const,actor:p.seat,stage:"target" as const,target:t.seat}]})),
  {label:"放弃",steps:[{kind:"wangGift",actor:p.seat,stage:"cancel"}]}]);
}
function cards(g:Game,p:Player,s:WangGiftState){
 const x=s.pending!;
 const choices=eligible(g,p).filter(id=>!x.selected.includes(id)).map(card=>({label:g.scenario.cards[card].name,card,steps:[{kind:"wangGift" as const,actor:p.seat,stage:"card" as const,card}]}));
 pick(g,p.seat,"节谏 · 选择手牌 ("+x.selected.length+")",[
  ...choices,...(x.selected.length?[{label:"确认交给",steps:[{kind:"wangGift" as const,actor:p.seat,stage:"commit" as const}]}]:[]),
  {label:"放弃",steps:[{kind:"wangGift",actor:p.seat,stage:"cancel"}]}]);
}
export function wangGiftStep(g:Game,e:WangGiftStep){
 const p=g.players[e.actor],s=g.wangGift,x=s?.pending;
 if(!p||!active(g,p)||!s||s.actor!==e.actor||s.offered!==g.turn.number||!x)throw Error("Invalid Wang Jing gift window");
 if(e.stage==="cancel"){g.wangGift={...s,pending:null};return;}
 if(e.stage==="target"){
  if(x.target!==null||!targets(g,p).some(t=>t.seat===e.target))throw Error("Invalid Wang Jing recipient");
  g.wangGift={...s,pending:{target:e.target,selected:[]}};cards(g,p,g.wangGift);return;
 }
 if(x.target===null||!targets(g,p).some(t=>t.seat===x.target))throw Error("Missing Wang Jing recipient");
 if(e.stage==="card"){
  if(!eligible(g,p).includes(e.card)||x.selected.includes(e.card))throw Error("Invalid Wang Jing card");
  g.wangGift={...s,pending:{...x,selected:[...x.selected,e.card]}};cards(g,p,g.wangGift);return;
 }
 if(!x.selected.length||new Set(x.selected).size!==x.selected.length||x.selected.some(id=>!eligible(g,p).includes(id)))throw Error("Invalid Wang Jing gift payment");
 const target=x.target,hp=g.players[target].hp;
 if(s.marks.some(m=>m.target===target))wangHold(g,"repeated-existing-mark",p.seat,target);
 g.wangGift={...s,pending:null,marks:[...s.marks.filter(t=>t.target!==target),{target,hp,turn:g.turn.number}]};
 resolveEffect(g,{kind:"gift",actor:p.seat,target,cards:[...x.selected]});
 emit(g,{type:"skill",actor:p.seat,name:"节谏",origin:{versionKey:wangHero.versionKey,sourceId:"printed",skillId:"sk-13881",branchId:"give"}});
}
const req=(yes:unknown,msg:string)=>{if(!yes)throw Error("Wang Jing gift witness: "+msg)};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function checkWangGift(before:Game,next:Game,a:Action){
 if(before.scenario.id!==wangGiftHostId&&before.scenario.id!==wangRedirectHostId&&before.scenario.id!==wangRewardHostId&&before.scenario.id!==wangTrickHostId&&before.scenario.id!==wangUnifiedHostId&&before.scenario.id!==wangElementHostId&&before.scenario.id!==wangChainHostId&&before.scenario.id!==wangFireHostId)return;
 const s=before.wangGift,t=next.wangGift;
 const cue=next.events.filter(e=>e.seq>before.sequence&&e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.skillId==="sk-13881"&&e.origin.branchId==="give");
 const q=before.prompt,step=q?.kind==="pick"&&a.type==="choose"?q.options[a.index]?.steps[0]:undefined;
 if(step?.kind!=="wangGift"){
  req(!cue.length,"unsolicited gift cue");
  if(t?.pending&&t.offered!==s?.offered){
   const q=next.prompt,p=next.players[t.actor];
   req(active(next,p)&&q?.kind==="pick"&&q.actor===p.seat&&t.pending.target===null&&!t.pending.selected.length&&
    q.options.length===targets(next,p).length+1&&same(q.options.slice(0,-1).map(o=>o.target),targets(next,p).map(x=>x.seat)),"prepare target menu");
  }
  return;
 }
 req(!!s?.pending&&a.actor===s.actor&&a.at===before.revision&&step.actor===a.actor,"authenticated option");
 const x=s!.pending!,owner=s!.actor;
 const moves=next.transfers.filter(m=>m.src===hand(owner)&&m.dst!==hand(owner)&&next.players.some(t=>t.seat!==owner&&m.dst===hand(t.seat)));
 if(step.stage==="commit"){
   req(x.target!==null&&x.selected.length>0&&same(moves.map(m=>[m.id,m.dst]),x.selected.map(id=>[id,hand(x.target!)]))&&cue.length===1&&
    t&&!t.pending&&same(t.marks,[...s!.marks.filter(m=>m.target!==x.target),{target:x.target,hp:before.players[x.target!].hp,turn:before.turn.number}]),"exact commit and mark");
 }else{
   req(!moves.length&&!cue.length&&same(t?.marks,s!.marks),"private selection must not transfer");
   if(step.stage==="cancel")req(t&&!t.pending,"cancel clears pending");
   if(step.stage==="target")req(t?.pending?.target===step.target&&!t.pending.selected.length,"exact chosen target");
   if(step.stage==="card")req(t?.pending?.target===x.target&&same(t.pending?.selected,[...x.selected,step.card]),"exact selected card");
 }
}
