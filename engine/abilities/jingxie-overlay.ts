import type {Card,General,CardId,Suit} from "../cards.ts";
import type {Game,Action,Option} from "../model.ts";
import {has} from "./loadout.ts";
import {pack} from "../../standard/pack.ts";
import {roster} from "../generated.ts";
import {registry,validOverlay,grantPresented,effective} from "./physical-overlay.ts";
import type {Overlay,Profile,Issued,Registry} from "./physical-overlay.ts";

// Source: the official mobile identity hero page, cross-checked with Wiki
// 马钧 canonical footer oldid=38463 (see docs/tasks/jingxie-overlay.md).
// This remains a host supply module. No roster row, active action, prompt
// resolver, or final gameplay dispatcher is registered until checked.
export const maJunVersion="msgs-2457-classic",jingxieKey=maJunVersion+"/sk-2458",qiaosiKey=maJunVersion+"/sk-2459";
export const jingxieRevision=38463;
export const maJunIdentity="identity-pilot-1-5-"+maJunVersion;
// Separate explicit trial version: adding a candidate can change a saved
// menu index, so the proven v1 identity must keep its original scope.
export const maJunShieldIdentity="identity-pilot-2-5-"+maJunVersion;
export const maJunBaguaIdentity="identity-pilot-3-5-"+maJunVersion;
export const maJunLionIdentity="identity-pilot-4-5-"+maJunVersion;
export const maJunVineIdentity="identity-pilot-5-5-"+maJunVersion;
export const maJunRescueIdentity="identity-pilot-6-5-"+maJunVersion;
const rule=(name:string)=>jingxieKey+"/"+name;
const variants={
 crossbow:{label:"元戎精械弩",key:rule("crossbow"),value:3,traits:{kind:"crossbow",range:3,unlimitedAttack:true}},
 bagua:{label:"先天八卦阵",key:rule("bagua"),value:1,traits:{kind:"bagua",dodgeOnNonSpade:true}},
 shield:{label:"仁王金刚盾",key:rule("shield"),value:1,traits:{kind:"shield",immuneSlashSuits:["♠","♣","♥"] as readonly Suit[]}},
 vine:{label:"桐油百韧甲",key:rule("vine"),value:1,traits:{kind:"vine",immuneNormalSlash:true,immuneInvasion:true,immuneArchery:true,fireBonus:1,preventLinkEntry:true}},
 lion:{label:"照月狮子盔",key:rule("lion"),value:1,traits:{kind:"lion",maxDamage:1,lossHeal:1,lossDraw:2}},
} as const;
Object.freeze(variants.shield.traits.immuneSlashSuits);
for(const v of Object.values(variants)){Object.freeze(v.traits);Object.freeze(v);}Object.freeze(variants);
export type JingxieTraits=typeof variants[keyof typeof variants]["traits"];
// Exact physical positions of the pinned 162-card deck; a duplicate printed
// name is a different ID and has a separately bound profile.
const bindings=[
 [135,"诸葛连弩","♣",1,"weapon","crossbow"], [136,"诸葛连弩","♦",1,"weapon","crossbow"],
 [148,"八卦阵","♠",2,"armor","bagua"], [149,"八卦阵","♣",2,"armor","bagua"],
 [150,"仁王盾","♣",2,"armor","shield"],
 [151,"藤甲","♠",2,"armor","vine"], [152,"藤甲","♣",2,"armor","vine"],
 [153,"白银狮子","♣",1,"armor","lion"],
] as const;
const profiles:readonly Profile[]=Object.freeze(bindings.map(([card,name,suit,rank,slot,kind])=>{
 const v=variants[kind];return Object.freeze({id:jingxieKey+"/physical-"+card+"/r"+jingxieRevision,source:jingxieKey,card,
   printed:Object.freeze({name,suit,rank,slot,value:1,consumable:false}),ruleKey:v.key,displayName:v.label,value:v.value});
}));
const deckSignature=JSON.stringify(pack);
export function jingxieRegistry(deck:readonly Card[]):Registry{
 if(deck.length!==162||JSON.stringify(deck)!==deckSignature)throw Error("Jingxie requires the pinned identity deck");return registry(deck,profiles);
}
/** One exact effective rule selector, never a label comparison. Pure facts
 * for future combat/damage/status consumers; no live effects are claimed. */
export function jingxieTraits(r:Registry,s:Overlay,id:CardId,revision:number,seats:number):JingxieTraits|null{
 const view=effective(r,s,id,revision,seats);if(view.rule.kind!=="overlay")return null;
 const match=profiles.find(p=>p.card===id&&p.id===view.profile&&p.ruleKey===view.rule.key);
 const actual=r.profiles.find(p=>p.id===view.profile&&p.card===id);
 if(!match||!actual||actual.source!==match.source||actual.value!==match.value||actual.displayName!==match.displayName||
   view.card.effect.kind!=="equipment"||view.card.effect.value!==match.value)return null;
 return Object.values(variants).find(v=>v.key===match.ruleKey)?.traits??null;
}
const nat=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const exact=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
type Versioned=General&{versionKey?:string;revision?:number};
const ma=(g:Versioned|undefined)=>!!g&&g.versionKey===maJunVersion&&g.name==="马钧"&&g.hp===3&&g.faction==="魏"&&g.gender==="男"&&
 g.revision===jingxieRevision&&g.skills.length===2&&g.skills[0]===jingxieKey&&g.skills[1]===qiaosiKey;
export const exactMaJun=ma;
/** All locations come from the actual host's private Game, never a claimed
 * client seat/zone. The ordinary identity market aliases resolving. */
function board(g:Game){
 const zones=Array<number>(g.scenario.cards.length).fill(-1);
 const put=(ids:readonly number[],z:number)=>{for(const id of ids){if(!nat(id)||id>=zones.length||zones[id]!==-1)return false;zones[id]=z;}return true;};
 if(!put(g.drawPile,0)||!put(g.discardPile,1)||!put(g.resolving,2))return null;
 for(const [i,p] of g.players.entries()){
  for(const [slot,id] of Object.entries(p.equipment)){const e=g.scenario.cards[id]?.effect;if(e?.kind!=="equipment"||e.slot!==slot)return null;}
  const z=3+4*i;if(p.seat!==i||!put(p.hand,z)||!put(Object.values(p.equipment),z+1)||!put(p.delays.map(x=>x.card),z+2)||!put(p.storage,z+3)||!put(p.fields??[],43+i))return null;
 }
 if(zones.some(z=>z<0))return null;return zones;
}
function authority(g:Game,s:Overlay,actor:number){
 if(!nat(actor)||!nat(g.revision)||g.players.length!==5||g.scenario.seats.length!==5||(g.scenario.id!==maJunIdentity&&g.scenario.id!==maJunShieldIdentity&&g.scenario.id!==maJunBaguaIdentity&&g.scenario.id!==maJunLionIdentity&&g.scenario.id!==maJunVineIdentity&&g.scenario.id!==maJunRescueIdentity)||
  !g.scenario.identity||JSON.stringify(g.scenario.identity.roles)!==JSON.stringify(["主公","忠臣","内奸","反贼","反贼"])||
  g.scenario.baseRange!==1||g.scenario.initialHand!==4||g.scenario.drawCount!==2||g.scenario.attackLimit!==1||
  !g.scenario.seats.every((seat,i)=>seat.team===i&&seat.maxHp===4&&!seat.general)||g.scenario.training||g.scenario.contest||g.scenario.rulePack!==undefined||g.result!==null||g.draft||
  g.turn.phase!=="play"||g.turn.seat!==actor||!nat(g.turn.number)||g.turn.number===0)return null;
 const list=g.scenario.identity.generals,p=g.players[actor];
 if(list.length!==roster.length+1||!ma(list.at(-1))||JSON.stringify(list.slice(0,-1))!==JSON.stringify(roster))return null;
 if(!p||!ma(p.general)||p.life!=="alive"||p.hp<=0||!has(p,jingxieKey)||g.players.filter(t=>(t.general as Versioned|undefined)?.versionKey===maJunVersion).length!==1||list.filter(v=>(v as Versioned).versionKey===maJunVersion).length!==1||list.filter(v=>ma(v)).length!==1||list.some(v=>(v as Versioned).versionKey!==undefined&&(v as Versioned).versionKey!==maJunVersion))return null;
 let r:Registry;try{r=jingxieRegistry(g.scenario.cards);}catch{return null;}
 if(!validOverlay(r,s,g.revision,5))return null;
 const zones=board(g);if(!zones)return null;
 const allowed=r.profiles.filter(x=>(zones[x.card]===3+4*actor||zones[x.card]===4+4*actor)&&!s.entries.some(e=>e.card===x.card)).map(x=>x.card);
 return {r,zones,allowed};
}
export type JingxieScope="all"|"crossbow"|"crossbow-shield"|"crossbow-shield-bagua"|"crossbow-shield-bagua-lion"|"crossbow-shield-bagua-lion-vine";
const scoped=(ids:readonly CardId[],scope:JingxieScope)=>scope==="crossbow"?ids.filter(id=>id===135||id===136):scope==="crossbow-shield"?ids.filter(id=>id===135||id===136||id===150):scope==="crossbow-shield-bagua"?ids.filter(id=>id===135||id===136||id===148||id===149||id===150):scope==="crossbow-shield-bagua-lion"?ids.filter(id=>id===135||id===136||id===148||id===149||id===150||id===153):scope==="crossbow-shield-bagua-lion-vine"?ids.filter(id=>id===135||id===136||id===148||id===149||id===150||id===151||id===152||id===153):ids;
export type JingxieTicket=Readonly<{kind:"jingxie-present";owner:number;turn:number;openRevision:number;ids:readonly CardId[];scope:JingxieScope}>;
export type JingxiePlan=Readonly<{ticket:JingxieTicket;options:readonly Option[]}>;
export function jingxieChoices(g:Game,s:Overlay,scope:JingxieScope="all"):readonly CardId[]{
 const q=g.prompt;return q?.kind==="play"?scoped(authority(g,s,q.actor)?.allowed??[],scope):[];
}
/** This function runs only when the host sees the exact revision-stamped
 * activation command at the ordinary play boundary. Ticket is server data;
 * caller must never accept a ticket sent by a player. No Game mutation. */
export function planJingxie(g:Game,s:Overlay,a:Action,scope:JingxieScope="all"):JingxiePlan|null{
 if(a.type!=="activate"||a.name!==jingxieKey||a.at!==g.revision||g.prompt?.kind!=="play"||g.prompt.actor!==a.actor)return null;
 const host=authority(g,s,a.actor),allowed=scoped(host?.allowed??[],scope);if(!host||!allowed.length)return null;
 const ticket:JingxieTicket=Object.freeze({kind:"jingxie-present",owner:a.actor,turn:g.turn.number,openRevision:g.revision,ids:Object.freeze(allowed.slice()),scope});
 const options:Option[]=[...ticket.ids.map(id=>({card:id,label:g.scenario.cards[id].name+" · "+g.scenario.cards[id].suit+g.scenario.cards[id].rank,steps:[]})),{label:"取消",steps:[]}];
 return {ticket,options};
}
export type JingxieResolution=Readonly<{kind:"decline";overlay:Overlay}|{kind:"upgrade";overlay:Overlay;receipt:Issued;reveal:{actor:number;card:number}}>;
/** A later actual pick boundary, exactly one revision after activation.
 * Confirm with a normal choose index. Rule/profile and current physical
 * zone are recomputed by the host, not provided in the answer. The output
 * is a proposed atomic reveal/overlay receipt to record in a future kernel.
 * Do not emit it as a real skill event or treat it as enabled gameplay yet. */
export function resolveJingxie(g:Game,s:Overlay,t:JingxieTicket,a:Action,scope:JingxieScope="all"):JingxieResolution|null{
 const q=g.prompt;if(!t||t.scope!==scope||t.kind!=="jingxie-present"||a.type!=="choose"||!nat(a.index)||a.actor!==t.owner||a.at!==g.revision||
   !nat(t.openRevision)||g.revision!==t.openRevision+1||g.turn.number!==t.turn||q?.kind!=="pick"||q.actor!==t.owner||q.keji)return null;
 const host=authority(g,s,a.actor);if(!host||!Array.isArray(t.ids)||!t.ids.length||!exact(t.ids,scoped(host.allowed,scope))||q.options.length!==t.ids.length+1||
   q.options.slice(0,-1).some((o,i)=>o.card!==t.ids[i])||q.options.at(-1)?.card!==undefined||a.index>t.ids.length)return null;
 if(a.index===t.ids.length)return {kind:"decline",overlay:s};
 const card=t.ids[a.index],p=host.r.profiles.find(x=>x.card===card);if(!p)return null;
 const receipt:Issued={card,profile:p.id,source:jingxieKey,issuer:t.owner,at:g.revision+1};
 const overlay=grantPresented(host.r,s,{revision:g.revision+1,zones:host.zones,seats:5,owner:t.owner,skill:jingxieKey},receipt);
 if(!overlay)return null;return {kind:"upgrade",overlay,receipt,reveal:{actor:t.owner,card}};
}
