import type {Game,Player,Effect} from "../model.ts";
import {has} from "./loadout.ts";
import {yongdiHero,yongdiIdentity,yongdiVersion} from "./yongdi-binding.ts";
import {trialVitals} from "../health.ts";
import {pick,emit} from "../zones.ts";
import {omit} from "./jobs.ts";

export type YongdiEffect={kind:"yongdi";actor:number;target:number;at:number};
export type YongdiGrant=Readonly<{issuer:number;recipient:number;at:number}>;
function source(g:Game,p:Player){
 const h=p.general;
 return g.scenario.id===yongdiIdentity&&h?.versionKey===yongdiVersion&&h.name===yongdiHero.name&&"revision" in h&&h.revision===yongdiHero.revision&&
  h.hp===3&&h.gender==="男"&&h.faction==="魏"&&JSON.stringify(h.skills)===JSON.stringify(yongdiHero.skills);
}
function target(g:Game,p:Player){
 // This intentionally incomplete isolated trial supports only the actual
 // non-lord printed Cao Cao Hujia recipient, not every Yongdi branch.
 return g.players.find(t=>t!==p&&t.life==="alive"&&!t.concealed&&t.role!=="主公"&&t.general?.name==="曹操"&&
   !t.general.versionKey&&t.general.gender==="男"&&t.general.skills.includes("护驾"));
}
function ready(g:Game,p:Player){
 return source(g,p)&&p.life==="alive"&&g.result===null&&!g.yongdiGrant&&has(p,"拥嫡")&&!p.spent?.includes("拥嫡");
}
/** Only actual non-fatal afterDamage in the current action is in scope.
 * Deferred damage following resuscitation needs a separately persisted ticket. */
export function offerYongdi(g:Game,e:Extract<Effect,{kind:"afterDamage"}>){
 const p=g.players[e.actor];
 if(!ready(g,p)||e.reaction||e.amount<=0||g.prompt||!g.changes[p.seat].some(d=>d.kind===0&&d.amount===e.amount))return;
 const t=target(g,p);if(!t)return;
 pick(g,p.seat,"拥嫡 · 护驾授权试点",[{target:t.seat,label:"曹操",steps:[{kind:"yongdi",actor:p.seat,target:t.seat,at:g.revision}]},omit]);
}
export function resolveYongdi(g:Game,e:YongdiEffect){
 const p=g.players[e.actor],t=target(g,p);
 if(!ready(g,p)||!t||t.seat!==e.target||g.revision!==e.at+1)throw Error("Expired or invalid Yongdi choice");
 const d={kind:5,amount:1},v=trialVitals({hp:t.hp,cap:t.maxHp,life:0},d,true);
 t.maxHp=v.cap;g.changes[t.seat].push(d);p.spent=[...p.spent??[],"拥嫡"];
 g.yongdiGrant=Object.freeze({issuer:p.seat,recipient:t.seat,at:g.revision});
 emit(g,{type:"gainMaxHp",actor:t.seat,amount:1});
 emit(g,{type:"skill",actor:p.seat,name:"拥嫡",origin:{versionKey:yongdiVersion,skillId:"sk-1249",sourceId:"printed",branchId:"grant"}});
}
/** Ownership does not change a participant's identity role. The normal lord
 * authority is separate; this narrowly issued grant only permits Hujia. */
export function yongdiHujia(g:Game,p:Player){
 const r=g.yongdiGrant;if(!r||g.scenario.id!==yongdiIdentity||r.recipient!==p.seat||p.role==="主公"||p.life!=="alive")return false;
 const owner=g.players[r.issuer];
 return !!owner&&source(g,owner)&&!!owner.spent?.includes("拥嫡")&&r.at>0&&r.at<=g.revision&&target(g,owner)===p&&has(p,"护驾");
}
export function yongdiProjection(g:Game){
 const r=g.yongdiGrant,q=g.prompt;
 if(g.scenario.id!==yongdiIdentity){if(r)throw Error("Unexpected Yongdi grant");return {};}
 const e=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
 return {yongdi:{grant:r?[r.issuer,r.recipient,r.at]:[],menu:e?.kind==="yongdi"?[e.target]:[]}};
}
