import type {Game,Action,Prompt,Use,DamageEffect} from "../model.ts";
import {emit} from "../zones.ts";
import {huomoSkill} from "./h4c-zhong-binding.ts";
import type {HuomoActiveName} from "./h4c-zhong-huomo-model.ts";
import {prepareHuomo,isHuomoSlash,isHuomoActive,moveHuomoCostOnFork} from "./h4c-zhong-huomo-model.ts";
export type HuomoReceipt={actor:number;target:number;cost:number;name:HuomoActiveName;turn:number;token:number;src:number};
export type HuomoHit={token:number;source:number;target:number;amount:number;index:number};
export function openHuomoActive(before:Game,g:Game,a:Extract<Action,{type:"play"}>,q:Prompt):Use{
  if(a.via!==huomoSkill.key||!isHuomoActive(a.as)||a.materials||a.extra?.length||(isHuomoSlash(a.as)?a.target===null:a.target!==null)||g.huomoActive)
    throw Error("Invalid active Huomo virtual use");
  const plan=prepareHuomo(before,a.actor,a.card,a.as,a.at);
  if(!plan)throw Error("Unverified Huomo source");
  const price=moveHuomoCostOnFork(g,plan,q);
  if(!price)throw Error("Unverified Huomo price");
  const receipt:HuomoReceipt={actor:a.actor,target:a.target??a.actor,cost:a.card,name:a.as,turn:g.turn.number,token:a.at,src:price.src};
  g.huomoActive=receipt;g.huomoIssued=[receipt];
  const display=g.scenario.cards.findIndex(c=>c.name===a.as);
  if(display<0)throw Error("Missing display face for Huomo");
  emit(g,{type:"skill",actor:a.actor,name:"活墨",origin:{versionKey:"msgs-2593-classic",skillId:huomoSkill.id,sourceId:"printed",branchId:a.as==="火杀"?"fire":a.as==="雷杀"?"thunder":a.as==="桃"?"peach":a.as==="酒"?"wine":"slash"}});
  // Legacy card field is only a presentation face-anchor for virtual Uses.
  // Neither this anchor nor the separately paid card is a physical material.
  return {actor:a.actor,card:display,target:a.target,as:a.as,materials:[],virtual:price.virtual,huomoToken:receipt.token};
}
export function closeHuomoSlash(g:Game,token:number){
  if(g.huomoActive?.token!==token)throw Error("Missing Huomo close witness");
  if(!isHuomoSlash(g.huomoActive.name)&&g.result===null&&g.huomoResolved!==token)throw Error("Missing Huomo basic effect resolution");
  delete g.huomoResolved;
  g.huomoClosed=[...g.huomoClosed??[],token];delete g.huomoActive;
}
export function recordHuomoDamage(g:Game,e:DamageEffect,amount:number){
  if(e.huomoToken===undefined)return;
  const h=g.huomoActive;
  if(!h||!isHuomoSlash(h.name)||h.token!==e.huomoToken||e.source!==h.actor||e.card!==undefined||e.materials?.length!==0)throw Error("Invalid virtual Huomo damage source");
  g.huomoHits=[...g.huomoHits??[],{token:h.token,source:h.actor,target:e.target,amount,index:g.changes[e.target].length-1}];
}

export type HuomoEffect={token:number;actor:number;target:number;kind:"heal"|"wine";amount:number;index:number};
export function recordHuomoEffect(g:Game,u:Use,target:number,kind:"heal"|"wine",amount:number,index:number){
  if(!u.virtual)return;
  const h=g.huomoActive;
  if(!h||h.token!==u.huomoToken||h.actor!==u.actor||h.target!==target||h.name!==(kind==="heal"?"桃":"酒")||
    u.materials?.length!==0||u.virtual.suit!==null||u.virtual.rank!==null)throw Error("Invalid virtual Huomo basic effect");
  if(g.huomoResolved!==undefined)throw Error("Repeated Huomo basic effect");
  g.huomoResolved=h.token;
  g.huomoEffects=[...g.huomoEffects??[],{token:h.token,actor:h.actor,target,kind,amount,index}];
}
