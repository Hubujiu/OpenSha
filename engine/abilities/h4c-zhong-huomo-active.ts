import type {Game,Action,Prompt,Use,DamageEffect} from "../model.ts";
import {emit} from "../zones.ts";
import {huomoSkill} from "./h4c-zhong-binding.ts";
import {prepareHuomo,isHuomoSlash,moveHuomoCostOnFork} from "./h4c-zhong-huomo-model.ts";
export type HuomoReceipt={actor:number;target:number;cost:number;name:"杀"|"火杀"|"雷杀";turn:number;token:number;src:number};
export type HuomoHit={token:number;source:number;target:number;amount:number;index:number};
export function openHuomoSlash(before:Game,g:Game,a:Extract<Action,{type:"play"}>,q:Prompt):Use{
  if(a.via!==huomoSkill.key||!isHuomoSlash(a.as)||a.materials||a.extra?.length||a.target===null||g.huomoActive)
    throw Error("Invalid active Huomo virtual slash");
  const plan=prepareHuomo(before,a.actor,a.card,a.as,a.at);
  if(!plan)throw Error("Unverified Huomo source");
  const price=moveHuomoCostOnFork(g,plan,q);
  if(!price)throw Error("Unverified Huomo price");
  const receipt:HuomoReceipt={actor:a.actor,target:a.target,cost:a.card,name:a.as,turn:g.turn.number,token:a.at,src:price.src};
  g.huomoActive=receipt;g.huomoIssued=[receipt];
  const display=g.scenario.cards.findIndex(c=>c.name===a.as);
  if(display<0)throw Error("Missing display face for Huomo");
  emit(g,{type:"skill",actor:a.actor,name:"活墨",origin:{versionKey:"msgs-2593-classic",skillId:huomoSkill.id,sourceId:"printed",branchId:a.as==="火杀"?"fire":a.as==="雷杀"?"thunder":"slash"}});
  // Legacy card field is only a presentation face-anchor for virtual Uses.
  // Neither this anchor nor the separately paid card is a physical material.
  return {actor:a.actor,card:display,target:a.target,as:a.as,materials:[],virtual:price.virtual,huomoToken:receipt.token};
}
export function closeHuomoSlash(g:Game,token:number){
  if(g.huomoActive?.token!==token)throw Error("Missing Huomo close witness");
  g.huomoClosed=[...g.huomoClosed??[],token];delete g.huomoActive;
}
export function recordHuomoDamage(g:Game,e:DamageEffect,amount:number){
  if(e.huomoToken===undefined)return;
  const h=g.huomoActive;
  if(!h||h.token!==e.huomoToken||e.source!==h.actor||e.card!==undefined||e.materials?.length!==0)throw Error("Invalid virtual Huomo damage source");
  g.huomoHits=[...g.huomoHits??[],{token:h.token,source:h.actor,target:e.target,amount,index:g.changes[e.target].length-1}];
}
