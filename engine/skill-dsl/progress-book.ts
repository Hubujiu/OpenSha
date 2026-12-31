import type {skillProgress} from "../../content/skill-progress.ts";
type Grant=Extract<typeof skillProgress[number],{grant:unknown}>;
export type GrantedOrigin={versionKey:Grant["versionKey"];
  skillId:Grant["grant"]["key"] extends `${string}/${infer I}`?I:never;sourceId:"derived";branchId:"base"};
export type ConversionKey=Extract<typeof skillProgress[number],{watch:"conversion"}>["key"];
import {progressPrograms} from "./installed.ts";
import type {Conversion,Discount,Growth,Recovery} from "./progress.ts";

const recoveries=new Map<string,Recovery>(),growths=new Map<string,Growth>();
const forms=new Map<string,Conversion>(),discounts=new Map<string,Discount>();
const byKey=new Map<string,Conversion>(),byChoice=new Map<number,Conversion>();
const wire=new Map<number,{kind:"play"|"respond";via:ConversionKey}>();
for(const a of progressPrograms){
  if(a.watch==="healed")recoveries.set(a.versionKey,a);
  else if(a.watch==="conversion"){
    forms.set(a.versionKey,a);byKey.set(a.key,a);byChoice.set(a.wire.choice,a);
    wire.set(a.wire.play,Object.freeze({kind:"play",via:a.key as ConversionKey}));
    wire.set(a.wire.reply,Object.freeze({kind:"respond",via:a.key as ConversionKey}));
  }else if("grant" in a)growths.set(a.versionKey,a);
  else discounts.set(a.versionKey,a);
}
export const recoveryFor=(v?:string)=>recoveries.get(v??"");
export const growthFor=(v?:string)=>growths.get(v??"");
export function grantedOrigin(versionKey:string,grant:Growth["grant"]):GrantedOrigin{
  if(growthFor(versionKey)?.grant!==grant)throw Error("Unregistered skill grant");
  return {versionKey,skillId:grant.key.slice(versionKey.length+1),sourceId:grant.origin,branchId:"base"} as GrantedOrigin;
}
export const promotionFor=(v?:string)=>discounts.get(v??"");
export const conversionFor=(v?:string)=>forms.get(v??"");
export const tagged=(n:number)=>byChoice.get(n);
export function conversionKey(key:string){
  const rule=byKey.get(key);
  if(!rule)throw Error("Unknown conversion source");
  return rule;
}
export function wireCode(kind:"play"|"respond",via:string|undefined){
  if(!via)return kind==="play"?2:6;
  const tags=conversionKey(via).wire;
  return kind==="play"?tags.play:tags.reply;
}
export function decodeTag(tag:unknown){
  return typeof tag==="number"?wire.get(tag):undefined;
}
export type PaymentTrack={owner:number;program:number;uses:number;discount:number};
export function discountFor(a:Conversion){
  const b=promotionFor(a.versionKey);
  return b?.require[2]===a.key?b:undefined;
}
export function trackFor(rows:readonly PaymentTrack[]|undefined,owner:number,a:Conversion){
  return rows?.find(row=>row.owner===owner&&row.program===a.id);
}
export function discounted(a:Conversion,row:PaymentTrack|undefined){
  const b=discountFor(a);
  return !!b&&row?.program===a.id&&row.discount===b.id&&row.uses>=b.require[1];
}
export function price(a:Conversion,awake:boolean){
  return awake?discountFor(a)?.override[1]??a.cost[1]:a.cost[1];
}
export function formsOf(a:Conversion,awake:boolean,owned:readonly number[],basic:(i:number)=>boolean){
  const n=price(a,awake);
  if(n===1)return owned.filter(basic).map(i=>[i]);
  // Canonical descending positions distinguish the two paid cards from a
  // weapon using this same pair. The wire source remains mandatory.
  return owned.flatMap((i,k)=>owned.slice(k+1).filter(j=>basic(i)||basic(j)).map(j=>[j,i]));
}
export function paidForm(a:Conversion,awake:boolean,owned:readonly number[],costs:readonly number[],
  basic:(i:number)=>boolean){
  return costs.length===price(a,awake)&&costs.length===new Set(costs).size&&costs.every(id=>owned.includes(id))&&costs.some(basic);
}
export const actualRecovery=(phase:string,owner:number,actor:number,turn:number,amount:number)=>
  phase==="play"&&owner===actor&&turn>0&&amount>0;
export const earned=(count:number,threshold:number,prepare:boolean)=>count>=threshold&&prepare;
export const newBeneficiary=(marked:readonly number[],patient:number,selected:boolean,drew:boolean)=>
  selected&&drew&&!marked.includes(patient)?[...marked,patient]:[...marked];
export const eligibleRecipient=(life:number,hp:number,cap:number)=>life===0&&hp<cap;
export const equipmentExit=(origin:number,destination:number,slot:number)=>origin===slot&&origin!==destination;
