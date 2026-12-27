import type {Game} from "../model.ts";
import {wangUnifiedHostId,wangFireHostId,wangChainHostId,wangElementHostId,wangHero,jiejianKey} from "./wangjing-binding.ts";
import {has} from "./loadout.ts";
export type WangHold={reason:string;revision:number;turn:number;actor:number;target:number|null;card:number|null;name:string};
export function wangHold(g:Game,reason:string,actor:number,target:number|null=null,card:number|null=null,name=""){
 if((g.scenario.id!==wangUnifiedHostId&&g.scenario.id!==wangElementHostId&&g.scenario.id!==wangChainHostId&&g.scenario.id!==wangFireHostId))return;
 const r={reason,revision:g.revision,turn:g.turn.number,actor,target,card,name};
 if(!g.wangHolds?.some(x=>JSON.stringify(x)===JSON.stringify(r)))g.wangHolds=[...g.wangHolds??[],r];
}
export function wangScopeExtra(g:Game,actor:number,extra:boolean){if(extra)wangHold(g,"extra-turn",actor);}
export function wangScopeDeath(g:Game,seat:number){
 if((g.scenario.id!==wangUnifiedHostId&&g.scenario.id!==wangElementHostId&&g.scenario.id!==wangChainHostId&&g.scenario.id!==wangFireHostId))return;
 const s=g.wangGift;
 if(s?.marks.some(m=>m.target===seat))wangHold(g,"marked-recipient-death",seat,seat);
 if(s?.actor===seat&&s.marks.length)wangHold(g,"owner-death-with-marks",seat);
}
export function wangScopeSuppression(g:Game){
 if((g.scenario.id!==wangUnifiedHostId&&g.scenario.id!==wangElementHostId&&g.scenario.id!==wangChainHostId&&g.scenario.id!==wangFireHostId)||!g.wangGift?.marks.length)return;
 const p=g.players[g.wangGift.actor];
 if(p?.general?.versionKey===wangHero.versionKey&&p.life==="alive"&&!has(p,jiejianKey))wangHold(g,"owner-skill-suppression",p.seat);
}
