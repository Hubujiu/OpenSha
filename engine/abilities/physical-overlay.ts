import type {Card,CardId,Slot} from "../cards.ts";

// Intentionally isolated from Game until the issuer, effective rule engine
// and formal replay have the same contract. Do not identify upgraded cards
// by display name or mutate Scenario.cards, even for a single physical copy.
type Equipment=Readonly<{name:string;suit:Card["suit"];rank:number;slot:Slot;value:number;consumable:boolean}>;
export type Profile=Readonly<{id:string;source:string;card:CardId;printed:Equipment;ruleKey:string;displayName:string;value:number}>;
export type Entry=Readonly<{card:CardId;profile:string;source:string;issuer:number;at:number}>;
export type Overlay=Readonly<{format:"physical-overlay/1";entries:readonly Entry[]}>;
export type Registry=Readonly<{profiles:readonly Profile[];deck:readonly Card[]}>;
// The caller supplies the actual, checked physical board (one location per
// id), and a host-issued exact event. These are never client menu parameters.
export type Issued=Readonly<{card:CardId;profile:string;source:string;issuer:number;at:number}>;
export type Authority=Readonly<{revision:number;zones:readonly number[];seats:number;owner:number;skill:string}>;
export const emptyOverlay=():Overlay=>({format:"physical-overlay/1",entries:[]});
const nat=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const key=(s:unknown):s is string=>typeof s==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,119}$/.test(s);
const zone=(seat:number)=>4+4*seat;
const samePrinted=(a:Equipment,b:Equipment)=>a.name===b.name&&a.suit===b.suit&&a.rank===b.rank&&a.slot===b.slot&&a.value===b.value&&a.consumable===b.consumable;
function equipment(card:Card|undefined):Equipment|null{
 if(!card||card.effect.kind!=="equipment"||card.family!=="装备")return null;
 return {name:card.name,suit:card.suit,rank:card.rank,slot:card.effect.slot,value:card.effect.value,consumable:!!card.effect.consumable};
}
const closedKeys=(o:object,keys:readonly string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function validProfile(deck:readonly Card[],p:Profile){
 const base=nat(p.card)?equipment(deck[p.card]):null;
 return !!base&&closedKeys(p,["id","source","card","printed","ruleKey","displayName","value"])&&
   !!p.printed&&closedKeys(p.printed,["name","suit","rank","slot","value","consumable"])&&key(p.id)&&key(p.source)&&key(p.ruleKey)&&typeof p.displayName==="string"&&p.displayName.trim().length>0&&
   p.displayName.length<=120&&nat(p.value)&&p.value>0&&p.value<=99&&samePrinted(base,p.printed);
}
/** Site-specific policy supplies exact physical IDs and the exact printed
 * signature of the pinned deck. A duplicate visible card name is no alias. */
export function registry(deck:readonly Card[],profiles:readonly Profile[]):Registry{
 if(!Array.isArray(deck)||!Array.isArray(profiles)||new Set(profiles.map(p=>p.id)).size!==profiles.length||
   profiles.some(p=>!p||!validProfile(deck,p)))throw Error("Invalid physical overlay registry");
 return Object.freeze({deck,profiles:Object.freeze(profiles.map(p=>Object.freeze({...p,printed:Object.freeze({...p.printed})})))});
}
function profileFor(r:Registry,id:unknown,card:number){
 const p=r.profiles.find(x=>x.id===id&&x.card===card);return p&&validProfile(r.deck,p)?p:null;
}
function validEntry(r:Registry,x:Entry,revision:number,seats:number){
 const p=x&&profileFor(r,x.profile,x.card);
 return !!p&&closedKeys(x,["card","profile","source","issuer","at"])&&x.source===p.source&&nat(x.card)&&nat(x.issuer)&&x.issuer<seats&&nat(x.at)&&x.at<=revision;
}
export function validOverlay(r:Registry,s:Overlay,revision:number,seats:number){
 return !!s&&closedKeys(s,["format","entries"])&&s.format==="physical-overlay/1"&&nat(revision)&&nat(seats)&&seats>0&&Array.isArray(s.entries)&&
   s.entries.every((e,i)=>validEntry(r,e,revision,seats)&&(i===0||s.entries[i-1].card<e.card));
}
/** Narrow issuance primitive: the actor currently owns this physical gear
 * and the explicitly approved source issued exactly this profile at this
 * revision. Different activation windows require a new authority contract.
 * This is not the complete Ma Jun skill or authorization on its own. */
function grantIn(r:Registry,s:Overlay,a:Authority,e:Issued,presented:boolean):Overlay|null{
 if(!a||!e||!validOverlay(r,s,a.revision,a.seats)||!nat(a.owner)||a.owner>=a.seats||!nat(e.card)||
   !nat(e.issuer)||e.issuer!==a.owner||e.at!==a.revision||e.source!==a.skill||a.zones.length!==r.deck.length||
   (a.zones[e.card]!==zone(a.owner)&&(!presented||a.zones[e.card]!==zone(a.owner)-1))||s.entries.some(x=>x.card===e.card))return null;
 const p=profileFor(r,e.profile,e.card);
 if(!p||p.source!==a.skill)return null;
 const next={card:e.card,profile:p.id,source:p.source,issuer:a.owner,at:a.revision};
 return {format:s.format,entries:[...s.entries,next].sort((x,y)=>x.card-y.card)};
}
/** Existing equipment-only authority remains unchanged. */
export function grant(r:Registry,s:Overlay,a:Authority,e:Issued):Overlay|null{return grantIn(r,s,a,e,false);}
/** Only a separately validated host presentation may authorize hand or
 * owned equipment. Not an unrestricted client entry point. */
export function grantPresented(r:Registry,s:Overlay,a:Authority,e:Issued):Overlay|null{return grantIn(r,s,a,e,true);}

/** Shape and registry validation are intentionally not proof of an issued
 * event. Save recovery must reconstruct the ledger from accepted replay. */
export function decodeOverlay(r:Registry,input:unknown,revision:number,seats:number):Overlay|null{
 if(!input||typeof input!=="object")return null;
 const value=input as Overlay;if(!validOverlay(r,value,revision,seats))return null;
 return {format:value.format,entries:value.entries.map(x=>({...x}))};
}
export type Effective=Readonly<{physicalId:CardId;printed:Card;card:Card;rule:Readonly<{kind:"printed";key:string}|{kind:"overlay";key:string}>;displayName:string;profile:string|null}>;
/** Unified effective-property/rule/display projection for future rule
 * consumers. The printed face remains the original object; effective card
 * retains suit, rank, slot and physical identity. Never dispatch a rule
 * on the displayName: the tagged rule key is authoritative. */
export function effective(r:Registry,s:Overlay,id:CardId,revision:number,seats:number):Effective{
 const base=nat(id)?r.deck[id]:undefined;
 if(!base||!validOverlay(r,s,revision,seats))throw Error("Invalid overlay lookup");
 const entry=s.entries.find(e=>e.card===id);
 if(!entry)return {physicalId:id,printed:base,card:base,rule:{kind:"printed",key:base.name},displayName:base.name,profile:null};
 const p=profileFor(r,entry.profile,id);
 if(!p||base.effect.kind!=="equipment")throw Error("Unknown physical overlay");
 return {physicalId:id,printed:base,card:{...base,effect:{...base.effect,value:p.value}},rule:{kind:"overlay",key:p.ruleKey},displayName:p.displayName,profile:p.id};
}
/** Reach consumes that same effective view, not the label or a guessed
 * replacement deck entry. The paid physical equipment is excluded. No
 * custom distance modifiers are added by this narrow base-range helper. */
export function weaponReach(r:Registry,s:Overlay,revision:number,seats:number,zones:readonly number[],owner:number,id:CardId|undefined,paid:readonly CardId[]=[],baseRange=1){
 if(!nat(baseRange)||baseRange===0||!nat(owner)||owner>=seats||zones.length!==r.deck.length||!validOverlay(r,s,revision,seats))throw Error("Invalid overlay range authority");
 if(id===undefined)return baseRange;
 const view=effective(r,s,id,revision,seats),e=view.card.effect;
 if(zones[id]!==zone(owner)||e.kind!=="equipment"||e.slot!=="weapon")throw Error("Weapon is not installed at this physical seat");
 return paid.includes(id)?baseRange:e.value;
}
