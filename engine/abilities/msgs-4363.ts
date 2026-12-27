import type { DamageEffect,Game } from "../model.ts";
import { attached,discard,move,receive,table } from "../movement.ts";
import { detach,emit,randomIndex,remove,shuffle } from "../zones.ts";
import { muted } from "./loadout.ts";

// BWIKI 4363@38100, 4364@43098, 4365@26148. Identity has exactly one
// guesser. No teammate lookups, role guesses or legacy wine declarations.
export const jianggan={name:"蒋干",versionKey:"msgs-4363-classic",version:"经典",
  skills:{"sk-4364":"盗书","sk-4365":"戴罪"}} as const;
const base={kind:"skill",sourceId:"printed",versionKey:jianggan.versionKey} as const;
export const cues={
  inspect:{...base,skillId:"sk-4364",branchId:"inspect"},
  correct:{...base,skillId:"sk-4364",branchId:"correct"},
  wrong:{...base,skillId:"sk-4364",branchId:"wrong"},
  spare:{...base,skillId:"sk-4365",branchId:"spare"},
  attach:{...base,skillId:"sk-4365",branchId:"attach"},
} as const;
type Mask={card:number;name:string};
export type JiangState={
  actor:number;versionKey:string;phase:number;lastHit:number;spent:boolean;
  privateTrial?:{target:number;turn:number;names:string[];mask?:Mask;order?:number[]};
  shi?:{source:number;card:number;turn:number};
};
export function bindJiang(versionKey:string,actor:number):JiangState{
  if(versionKey!==jianggan.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 蒋干");
  return {actor,versionKey,phase:-1,lastHit:-1,spent:false};
}
function ready(g:Game,s:JiangState,name:string){
  const p=g.players[s.actor];
  return s.versionKey===jianggan.versionKey&&p?.life==="alive"&&!p.concealed&&
    !p.pressure&&!muted(p)&&p.withheld!==name&&g.result===null;
}
export function openDaoshu(g:Game,s:JiangState,at:number,target:number|null,phase=g.turn.number){
  if(!ready(g,s,"盗书")||at!==g.revision||s.privateTrial||g.turn.phase!=="play"||
    g.turn.seat!==s.actor||g.turn.skipped.includes("play")||!Number.isSafeInteger(phase)||phase<=s.phase||
    target===null||target===s.actor||g.players[target]?.life!=="alive"||g.players[target].hand.length<2)return;
  const names=[...new Set(g.scenario.cards.map(c=>c.name))];
  if(names.length<3)return;
  shuffle(g,names);
  s.privateTrial={target,turn:g.turn.number,names:names.slice(0,3)};
  s.phase=phase;
  return cues.inspect;
}
// The recipient alone sees the available names and their real hand.
// The guesser later sees a permutation of names, never card IDs.
export function daoshuChoice(g:Game,s:JiangState,viewer:number){
  const w=s.privateTrial;
  if(!w||s.versionKey!==jianggan.versionKey||g.turn.number!==w.turn||
    g.turn.seat!==s.actor||g.turn.phase!=="play"||g.result!==null)return;
  if(!w.mask&&viewer===w.target)
    return {kind:"mask",cards:g.players[viewer].hand.slice(),names:w.names.slice()} as const;
  if(w.mask&&w.order&&viewer===s.actor){
    const mask=w.mask;
    return {kind:"guess",names:w.order.map(id=>id===mask.card?mask.name:g.scenario.cards[id].name)} as const;
  }
}
export function disguise(g:Game,s:JiangState,at:number,actor:number,mask:Mask|null){
  const q=daoshuChoice(g,s,actor),w=s.privateTrial;
  if(at!==g.revision||!w||q?.kind!=="mask")return false;
  if(mask===null){delete s.privateTrial;return true;}
  if(!q.cards.includes(mask.card)||!q.names.includes(mask.name)||g.scenario.cards[mask.card].name===mask.name)return false;
  w.order=q.cards.slice();
  shuffle(g,w.order);
  w.mask={card:mask.card,name:mask.name};
  return true;
}
export function guessDaoshu(g:Game,s:JiangState,at:number,actor:number,index:number){
  const w=s.privateTrial;
  if(!w?.mask||!w.order||at!==g.revision||daoshuChoice(g,s,actor)?.kind!=="guess"||
    !Number.isSafeInteger(index)||index<0||index>=w.order.length)return;
  delete s.privateTrial;
  if(w.order[index]===w.mask.card){
    g.stack.push({kind:"damage",source:actor,target:w.target,damage:1,nature:"normal",spread:false});
    return cues.correct;
  }
  const p=g.players[actor];
  if(p.hand.length<=1)g.stack.push({kind:"loseHp",target:actor,amount:1});
  else for(let i=0;i<2;i++){
    const id=p.hand[randomIndex(g,p.hand.length)];
    discard(g,id,detach(g,p,id,i===0,"discard"));
    emit(g,{type:"discard",actor,card:id});
  }
  return cues.wrong;
}

// Before HP debit, after mitigation. The caller supplies a physical ID only
// for a nonvirtual damaging card, never a converted material or skill cost.
export function daizui(g:Game,s:JiangState,seq:number,e:DamageEffect,amount:number,physical:number|null,accept:boolean){
  const p=g.players[s.actor];
  if(!ready(g,s,"戴罪")||s.spent||e.target!==s.actor||!Number.isSafeInteger(seq)||seq<=s.lastHit||
    !Number.isSafeInteger(amount)||amount<=0||amount<p.hp||typeof accept!=="boolean")return;
  if(physical!==null&&(physical!==e.card||e.materials!==undefined||!g.resolving.includes(physical)))return;
  s.lastHit=seq;
  if(!accept)return;
  s.spent=true;
  if(physical===null||e.source===null||g.players[e.source]?.life!=="alive")return cues.spare;
  const source=g.players[e.source];
  remove(g.resolving,physical);
  move(g,physical,table,attached(source.seat));
  source.fields=[...source.fields??[],physical];
  s.shi={source:source.seat,card:physical,turn:g.turn.number};
  return cues.attach;
}
// End of turn, independent of whether the end phase was skipped or the
// skill owner survived. Only 释 returns, never unrelated attached cards.
export function returnShi(g:Game,s:JiangState){
  const w=s.shi;
  if(!w||s.versionKey!==jianggan.versionKey||w.turn!==g.turn.number)return false;
  delete s.shi;
  const source=g.players[w.source];
  if(source.life==="dead"||!source.fields?.includes(w.card))return false;
  move(g,w.card,detach(g,source,w.card),table);
  receive(g,source,w.card,table);
  return true;
}
