import type {Game,Action} from "../model.ts";
import {wangHero,jiejianKey,wangRewardHostId,wangTrickHostId,wangUnifiedHostId,wangFireHostId,wangChainHostId,wangElementHostId} from "./wangjing-binding.ts";
import {has} from "./loadout.ts";
import {draw,emit} from "../zones.ts";
import {nextVitals} from "../health.ts";
import {hand,deck,trash} from "../movement.ts";
export type WangRewardReceipt={target:number;turn:number;recorded:number;hp:number;hpIndex:number;owner:number;ownerIndex:number;stock:number;start:number;stop:number;seqStart:number;seqEnd:number;reward:boolean};
/** Actual turn close, not a phase entry. Extra turns are intentionally held
 * in this still-unregistered host experiment. */
export function wangReward(g:Game,seat:number){
 if((g.scenario.id!==wangRewardHostId&&g.scenario.id!==wangTrickHostId&&g.scenario.id!==wangUnifiedHostId&&g.scenario.id!==wangElementHostId&&g.scenario.id!==wangChainHostId&&g.scenario.id!==wangFireHostId)||g.turn.extra||seat!==g.turn.seat||!g.wangGift)return;
 const s=g.wangGift,m=s.marks.find(x=>x.target===seat);
 if(!m)return;
 const target=g.players[seat],p=g.players[s.actor];
 g.wangGift={...s,marks:s.marks.filter(x=>x.target!==seat)};
 const reward=!!p&&p.life==="alive"&&has(p,jiejianKey)&&target.life==="alive"&&target.hp>=m.hp;
 const stock=g.drawPile.length+g.discardPile.length,start=g.transfers.length,seqStart=g.sequence;
 const hpIndex=g.changes[seat].length,ownerIndex=g.changes[s.actor].length;
 if(reward){draw(g,p,2);emit(g,{type:"skill",actor:s.actor,name:"节谏",origin:{versionKey:wangHero.versionKey,sourceId:"printed",skillId:"sk-13881",branchId:"reward"}});}
 (g.wangRewards??=[]).push({target:seat,turn:g.turn.number,recorded:m.hp,hp:target.hp,hpIndex,owner:s.actor,ownerIndex,stock,start,stop:g.transfers.length,seqStart,seqEnd:g.sequence,reward});
}
const req=(x:unknown,s:string)=>{if(!x)throw Error("Wang Jing reward witness: "+s)};
const life=(s:string)=>s==="alive"?0:s==="dying"?1:2;
function atHp(before:Game,next:Game,id:number,index:number){
 const p=before.players[id],ds=next.changes[id];
 req(Number.isSafeInteger(index)&&index>=0&&index<=ds.length,"health boundary index");
 return ds.slice(0,index).reduce(nextVitals,{hp:p.hp,cap:p.maxHp,life:life(p.life)});
}
export function checkWangReward(before:Game,next:Game,a:Action){
 if(before.scenario.id!==wangRewardHostId&&before.scenario.id!==wangTrickHostId&&before.scenario.id!==wangUnifiedHostId&&before.scenario.id!==wangElementHostId&&before.scenario.id!==wangChainHostId&&before.scenario.id!==wangFireHostId)return;
 const events=next.events.filter(x=>x.seq>before.sequence),cues=events.filter(x=>x.type==="skill"&&x.origin?.versionKey===wangHero.versionKey&&x.origin.skillId==="sk-13881"&&x.origin.branchId==="reward");
 const records=next.wangRewards??[],marks=before.wangGift?.marks??[];
 req(a.at===before.revision,"revision");
 const closed=[...(next.turn.number>before.turn.number&&!before.turn.extra?[{actor:before.turn.seat,turn:before.turn.number}]:[]),
  ...events.filter(e=>e.type==="turn"&&e.turn<next.turn.number).map(e=>({actor:e.actor,turn:e.turn}))];
 const required=marks.filter(m=>closed.some(t=>t.actor===m.target&&t.turn>m.turn));
 req(records.length===required.length&&required.every(m=>records.some(r=>r.target===m.target)),"mandatory mark expiry at actual close");
 req(cues.length===records.filter(r=>r.reward).length,"reward cue count");
 for(const r of records){
  const m=marks.find(x=>x.target===r.target);
  req(!!m&&m.hp===r.recorded&&r.owner===before.wangGift?.actor&&closed.some(t=>t.actor===r.target&&t.turn===r.turn)&&r.turn>m!.turn,"exact recorded gift and recipient close");
  const target=atHp(before,next,r.target,r.hpIndex),owner=atHp(before,next,r.owner,r.ownerIndex);
  req(target.hp===r.hp&&r.reward===(target.life===0&&owner.life===0&&target.hp>=r.recorded),"HP comparison at boundary");
  req(!next.wangGift?.marks.some(x=>x.target===r.target&&x.turn===m!.turn),"old mark removed");
  const inStock=(z:number)=>z===deck||z===trash;
  const stock=next.transfers.slice(0,r.start).reduce((n,m)=>n+Number(inStock(m.dst))-Number(inStock(m.src)),before.drawPile.length+before.discardPile.length);
  req(stock===r.stock,"actual stock at close");
  const interval=next.transfers.slice(r.start,r.stop),n=r.reward?Math.min(2,stock):0;
  req(Number.isSafeInteger(r.start)&&Number.isSafeInteger(r.stop)&&r.start>=0&&r.stop>=r.start&&r.stop<=next.transfers.length&&
   interval.filter(x=>x.src===deck&&x.dst===hand(r.owner)).length===n&&interval.every(x=>x.src===deck&&x.dst===hand(r.owner)||x.src===trash&&x.dst===deck),"actual reward transfer");
  const w=events.filter(x=>x.seq>r.seqStart&&x.seq<=r.seqEnd);
  if(r.reward)req(w.some(e=>e.type==="draw"&&e.actor===r.owner&&e.amount===n)&&w.some(e=>e.type==="skill"&&e.actor===r.owner&&e.origin?.branchId==="reward"),"actual reward events");
  else req(!w.length&&!interval.length,"losing HP clears without reward");
 }
}
