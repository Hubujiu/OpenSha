import type {Action,Game,Player} from "../model.ts";
import {has} from "./loadout.ts";
import {wangHero,wangHostId,wangGiftHostId,wangRedirectHostId,wangRewardHostId,wangTrickHostId,wangUnifiedHostId,wangFireHostId,wangChainHostId,wangElementHostId,zujinSkill,wangFlag,wangNames} from "./wangjing-binding.ts";
import {emit} from "../zones.ts";
export function wangForms(g:Game,p:Player,id:number):string[]{
 if((g.scenario.id!==wangHostId&&g.scenario.id!==wangGiftHostId&&g.scenario.id!==wangRedirectHostId&&g.scenario.id!==wangRewardHostId&&g.scenario.id!==wangTrickHostId&&g.scenario.id!==wangUnifiedHostId&&g.scenario.id!==wangElementHostId&&g.scenario.id!==wangChainHostId&&g.scenario.id!==wangFireHostId)||!g.scenario.identity||g.draft||g.result!==null||p.general?.versionKey!==wangHero.versionKey||
 p.life!=="alive"||!has(p,zujinSkill.key)||g.turn.number<1||!p.hand.includes(id)||g.turn.lockedHand===p.seat||g.scenario.cards[id]?.family!=="基本")return [];
 const slash=p.hp>=p.maxHp||g.players.some(t=>t.life!=="dead"&&t.hp<p.hp);
 return wangNames.filter(n=>n!==g.scenario.cards[id].name&&!g.turn.flags.includes(wangFlag(n))&&(n==="杀"?slash:p.hp<p.maxHp));
}
export function wangCommit(previous:Game,next:Game,a:Action){
 if((a.type!=="play"&&a.type!=="respond")||!a.as||a.materials||a.via||!wangForms(previous,previous.players[a.actor],a.card).includes(a.as))return;
 next.turn.flags.push(wangFlag(a.as));
 const branchId=a.as==="杀"?"slash":a.as==="闪"?"dodge":"counter";
 emit(next,{type:"skill",actor:a.actor,name:zujinSkill.title,origin:{versionKey:wangHero.versionKey,sourceId:"printed",skillId:zujinSkill.id,branchId}});
}
