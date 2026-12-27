import {wangHold} from "./wangjing-scope.ts";
import type {Game,Use,Action} from "../model.ts";
import {wangHero,jiejianKey,wangRedirectHostId,wangRewardHostId,wangTrickHostId,wangUnifiedHostId,wangFireHostId,wangChainHostId,wangElementHostId} from "./wangjing-binding.ts";
import {has} from "./loadout.ts";
import {canDuel,distance,attackRange,item} from "../rules.ts";
import {draw,emit,pick,def} from "../zones.ts";
export type WangRedirectStep={kind:"wangRedirect";actor:number;accept:boolean;use:Use};
const used="wangjing/jiejian/redirect";
function owner(g:Game,u:Use){
 if((g.scenario.id!==wangRedirectHostId&&g.scenario.id!==wangRewardHostId&&g.scenario.id!==wangTrickHostId&&g.scenario.id!==wangUnifiedHostId&&g.scenario.id!==wangElementHostId&&g.scenario.id!==wangChainHostId&&g.scenario.id!==wangFireHostId)||!g.scenario.identity||g.result!==null||g.turn.extra||u.wangChecked||u.judging||u.rescuing||
  u.target===null||u.wangTargets?.length!==1||u.wangTargets[0]!==u.target||u.extra?.length)return;
 const p=g.players.find(t=>t.general?.versionKey===wangHero.versionKey),target=g.players[u.target],source=g.players[u.actor],card=def(g,u);
 if(!p||p.life!=="alive"||!has(p,jiejianKey)||source===p||target===p||target?.life!=="alive"||source.life!=="alive"||
  !g.wangGift?.marks.some(m=>m.target===target.seat)||g.turn.flags.includes(used)||!canDuel(p))return;
 // Verified subset only: ordinary Slash or Duel with a normally legal new target.
 // Native Liuli or Double Swords ordering, out-of-range and special cards remain held.
 const elemental=((g.scenario.id===wangElementHostId||g.scenario.id===wangChainHostId||g.scenario.id===wangFireHostId)&&["火杀","雷杀"].includes(card.name));
 if(card.name==="杀"||elemental){
  if(card.effect.kind!=="attack"||card.effect.aim!=="other"||has(target,"流离")||item(g,source,"weapon")==="雌雄双股剑"||
    distance(g,source.seat,p.seat)>attackRange(g,source))return;
 }else if(card.name==="决斗"&&card.effect.kind==="challenge"){}
 else if((g.scenario.id===wangTrickHostId||g.scenario.id===wangUnifiedHostId||g.scenario.id===wangElementHostId||g.scenario.id===wangChainHostId||g.scenario.id===wangFireHostId)&&card.effect.kind==="remove"&&["过河拆桥","顺手牵羊"].includes(card.name)){
  if(!p.hand.length&&!p.delays.length&&!Object.keys(p.equipment).length)return;
  if(card.name==="顺手牵羊"&&(distance(g,source.seat,p.seat)>1||has(p,"谦逊")))return;
 }else if((g.scenario.id===wangChainHostId||g.scenario.id===wangFireHostId)&&card.name==="铁索连环"&&card.effect.kind==="status"&&card.effect.flag==="linked"&&card.effect.aim==="any"&&card.effect.recast&&!u.materials&&!u.as){}
 else if(g.scenario.id===wangFireHostId&&card.name==="火攻"&&card.effect.kind==="fireAttack"&&!u.as&&!u.materials&&u.actor!==u.target&&p.hand.length&&target.hand.length&&!has(p,"红颜")&&!has(target,"红颜")&&!has(source,"红颜")){}
 else return;
 return p;
}
export function wangObserveTarget(g:Game,u:Use){
 if((g.scenario.id!==wangUnifiedHostId&&g.scenario.id!==wangElementHostId&&g.scenario.id!==wangChainHostId&&g.scenario.id!==wangFireHostId)||u.wangChecked||u.target===null||g.turn.flags.includes(used))return;
 const p=g.players.find(t=>t.general?.versionKey===wangHero.versionKey),t=g.players[u.target],card=def(g,u);
 if(!p||p.life!=="alive"||!has(p,jiejianKey)||u.actor===p.seat||t?.life!=="alive"||!g.wangGift?.marks.some(m=>m.target===t.seat)||card.effect.kind==="equipment")return;
 if(owner(g,u)){
  if(g.scenario.id===wangFireHostId&&card.name==="火攻")wangHold(g,"fire-source-unconfirmed",u.actor,t.seat,u.card,card.name);
  return;
 }
 if(u.wangTargets?.length&&u.wangTargets.length>1&&!u.extra?.length)return; // definitely multi-target
 let reason="special-card-or-target";
 if(g.turn.extra)reason="extra-turn-redirect";
 else if(!u.wangTargets?.length)reason="unknown-target-list";
 else if(u.wangTargets[0]!==u.target||u.extra?.length)reason="changed-or-secondary-target";
 else if(u.judging||u.rescuing)reason="judgement-or-rescue";
 else if((card.name==="杀"||(g.scenario.id===wangElementHostId||g.scenario.id===wangChainHostId||g.scenario.id===wangFireHostId)&&["火杀","雷杀"].includes(card.name))&&distance(g,u.actor,p.seat)>attackRange(g,g.players[u.actor])||card.name==="顺手牵羊"&&distance(g,u.actor,p.seat)>1)reason="out-of-normal-range";
 else if((["杀","决斗","过河拆桥","顺手牵羊"].includes(card.name)||(g.scenario.id===wangElementHostId||g.scenario.id===wangChainHostId||g.scenario.id===wangFireHostId)&&["火杀","雷杀"].includes(card.name)))reason="ordinary-card-special-legality-or-timing";
 wangHold(g,reason,u.actor,t.seat,u.card,card.name);
}
export function wangRedirectOffer(g:Game,u:Use){
 const p=owner(g,u);
 if(!p)return false;
 pick(g,p.seat,"节谏 · 是否代为承受此牌",[
  {label:"接受转移",priority:1,steps:[{kind:"wangRedirect",actor:p.seat,accept:true,use:u}]},
  {label:"放弃",steps:[{kind:"wangRedirect",actor:p.seat,accept:false,use:u}]}]);
 return true;
}
export function wangRedirectStep(g:Game,e:WangRedirectStep){
 const p=owner(g,e.use);
 if(!p||p.seat!==e.actor)throw Error("Invalid Wang Jing redirect choice");
 const u=e.use;
 if(e.accept){
  g.turn.flags.push(used);
  const next={...u,target:p.seat,wangTargets:[p.seat],wangChecked:true,chosen:[p.seat]};
  draw(g,p,1);
  emit(g,{type:"skill",actor:p.seat,name:"节谏",origin:{versionKey:wangHero.versionKey,sourceId:"printed",skillId:"sk-13881",branchId:"redirect"}});
  g.stack.push({kind:"target",use:next});
 }else g.stack.push({kind:"target",use:{...u,wangChecked:true}});
}
// This partial host scenario expires the mark at the actual close; the
// reward is deliberately not implemented yet. No full game acceptance.
export function wangExpire(g:Game,seat:number){
 if(g.scenario.id===wangRedirectHostId&&g.wangGift?.marks.some(m=>m.target===seat))
  g.wangGift={...g.wangGift,marks:g.wangGift.marks.filter(m=>m.target!==seat)};
}
const req=(x:unknown,s:string)=>{if(!x)throw Error("Wang Jing redirect witness: "+s)};
export function checkWangRedirect(before:Game,next:Game,a:Action){
 if(before.scenario.id!==wangRedirectHostId&&before.scenario.id!==wangRewardHostId&&before.scenario.id!==wangTrickHostId&&before.scenario.id!==wangUnifiedHostId&&before.scenario.id!==wangElementHostId&&before.scenario.id!==wangChainHostId&&before.scenario.id!==wangFireHostId)return;
 const q=before.prompt,e=q?.kind==="pick"&&a.type==="choose"?q.options[a.index]?.steps[0]:undefined;
 const events=next.events.filter(x=>x.seq>before.sequence),cues=events.filter(x=>x.type==="skill"&&x.origin?.versionKey===wangHero.versionKey&&x.origin.skillId==="sk-13881"&&x.origin.branchId==="redirect");
 if(e?.kind!=="wangRedirect"){req(!cues.length,"no spontaneous redirect");return;}
 req(owner(before,e.use)?.seat===a.actor&&a.actor===e.actor&&a.at===before.revision,"authenticated original target");
 req(cues.length===Number(e.accept),"accept-only cue");
 if(e.accept&&next.turn.number===before.turn.number)req(next.turn.flags.includes(used),"actual turn budget");
}
