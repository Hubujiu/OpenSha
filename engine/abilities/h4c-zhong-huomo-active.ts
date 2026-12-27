import type {Game,Action,Prompt,Use,DamageEffect} from "../model.ts";
import {emit} from "../zones.ts";
import {huomoSkill} from "./h4c-zhong-binding.ts";
import type {HuomoName} from "./h4c-zhong-huomo-model.ts";
import {prepareHuomo,isHuomoSlash,isHuomoActive,moveHuomoCostOnFork} from "./h4c-zhong-huomo-model.ts";
export type HuomoReceipt={actor:number;target:number;cost:number;name:HuomoName;mode:"active"|"evade"|"rescue"|"borrow";need:number;turn:number;token:number;src:number};
export type HuomoHit={token:number;source:number;target:number;amount:number;index:number};
export function openHuomoUse(before:Game,g:Game,a:Extract<Action,{type:"play"|"respond"}>,q:Prompt):Use{
  if(a.via!==huomoSkill.key||a.materials||g.huomoActive)throw Error("Invalid Huomo virtual use");
  let mode:HuomoReceipt["mode"],target:number,need=0,name:HuomoName;
  if(a.type==="play"&&q.kind==="play"&&isHuomoActive(a.as)&&!a.extra?.length&&(isHuomoSlash(a.as)?a.target!==null:a.target===null)){
    mode="active";target=a.target??a.actor;name=a.as;
  }else if(a.type==="respond"&&q.kind==="evade"&&a.as==="闪"){
    mode="evade";target=q.actor;need=q.attack.needed??1;name=a.as;
  }else if(a.type==="respond"&&q.kind==="borrow"&&isHuomoSlash(a.as)){
    mode="borrow";target=q.target;name=a.as;
  }else if(a.type==="respond"&&q.kind==="rescue"&&(a.as==="桃"||a.as==="酒"&&q.target===a.actor)){
    mode="rescue";target=q.target;name=a.as;
  }else throw Error("Unsupported Huomo timing or target");
  const plan=prepareHuomo(before,a.actor,a.card,name,a.at);
  if(!plan)throw Error("Unverified Huomo source");
  const price=moveHuomoCostOnFork(g,plan,q);
  if(!price)throw Error("Unverified Huomo price");
  const receipt:HuomoReceipt={actor:a.actor,target,cost:a.card,name,mode,need,turn:g.turn.number,token:a.at,src:price.src};
  g.huomoActive=receipt;g.huomoIssued=[receipt];
  const display=g.scenario.cards.findIndex(c=>c.name===name);
  if(display<0)throw Error("Missing display face for Huomo");
  emit(g,{type:"skill",actor:a.actor,name:"活墨",origin:{versionKey:"msgs-2593-classic",skillId:huomoSkill.id,sourceId:"printed",branchId:name==="火杀"?"fire":name==="雷杀"?"thunder":name==="桃"?"peach":name==="酒"?"wine":name==="闪"?"evade":"slash"}});
  return {actor:a.actor,card:display,target:a.type==="play"?a.target:target,as:name,materials:[],virtual:price.virtual,huomoToken:receipt.token,...(mode==="rescue"?{rescuing:true}:{})};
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

export type HuomoEffect={token:number;actor:number;target:number;kind:"heal"|"wine"|"evade";amount:number;index:number};
export function recordHuomoEffect(g:Game,u:Use,target:number,kind:"heal"|"wine"|"evade",amount:number,index:number){
  if(!u.virtual)return;
  const h=g.huomoActive;
  if(!h||h.token!==u.huomoToken||h.actor!==u.actor||h.target!==target||(kind==="heal"?!(h.name==="桃"||h.mode==="rescue"&&h.name==="酒"):kind==="evade"?h.mode!=="evade"||h.name!=="闪":h.mode!=="active"||h.name!=="酒")||
    u.materials?.length!==0||u.virtual.suit!==null||u.virtual.rank!==null)throw Error("Invalid virtual Huomo basic effect");
  if(g.huomoResolved!==undefined)throw Error("Repeated Huomo basic effect");
  g.huomoResolved=h.token;
  g.huomoEffects=[...g.huomoEffects??[],{token:h.token,actor:h.actor,target,kind,amount,index}];
}
