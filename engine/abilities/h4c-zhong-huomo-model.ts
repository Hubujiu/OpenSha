import type {Game,Prompt,Player} from "../model.ts";
import {isBlack} from "../cards.ts";
import {detach} from "../zones.ts";
import {deck,hand,gear,move} from "../movement.ts";
import {has} from "./loadout.ts";
import {zhongHero,huomoSkill} from "./h4c-zhong-binding.ts";

export type HuomoName="杀"|"火杀"|"雷杀"|"闪"|"桃"|"酒";
export type HuomoVirtual={kind:"huomo-virtual";actor:number;name:HuomoName;family:"基本";suit:null;rank:null;materials:readonly [];source:typeof huomoSkill.key};
export const isHuomoSlash=(name:string|undefined):name is "杀"|"火杀"|"雷杀"=>name==="杀"||name==="火杀"||name==="雷杀";
export type HuomoActiveName="杀"|"火杀"|"雷杀"|"桃"|"酒";
export const isHuomoActive=(name:string|undefined):name is HuomoActiveName=>isHuomoSlash(name)||name==="桃"||name==="酒";
export type HuomoPlan={actor:number;cost:number;revision:number;turn:number;prompt:Prompt["kind"];name:HuomoName;virtual:HuomoVirtual};
export const huomoBudget=(actor:number,name:HuomoName)=>"huomo/"+actor+"/"+(name.endsWith("杀")?"杀":name);
function ready(g:Game,p:Player,q:Prompt|null=g.prompt){
  return !!g.scenario.identity && !g.scenario.contest && !g.scenario.training && !g.draft && g.result===null &&
    (p?.life==="alive" || (p?.life==="dying"&&q?.kind==="rescue"&&q.actor===p.seat&&q.target===p.seat)) && p.general?.versionKey===zhongHero.versionKey && has(p,huomoSkill.key);
}
function demand(q:Prompt,actor:number):HuomoName[]{
  if(q.actor!==actor)return [];
  if(q.kind==="play")return ["杀","火杀","雷杀","桃","酒"];
  if(q.kind==="evade")return ["闪"];
  if(q.kind==="borrow")return ["杀","火杀","雷杀"];
  if(q.kind==="rescue")return q.target===actor?["桃","酒"]:["桃"];
  // A pure 打出 is not 使用. No speculative demand in other prompts.
  return [];
}
function paySource(g:Game,p:Player,cost:number){
  const card=g.scenario.cards[cost];
  if(!card||card.family==="基本"||!isBlack(card))return undefined;
  if(p.hand.includes(cost))return hand(p.seat);
  if(Object.values(p.equipment).includes(cost))return gear(p.seat);
  return undefined;
}
// Potential face names at the current prompt. This does not grant ordinary
// card legality (targets, attack budget, healing, etc.); no Action is registered.
export function huomoForms(g:Game,actor:number,cost:number,q:Prompt|null=g.prompt):HuomoName[]{
  const p=g.players[actor];
  if(!q||g.huomoActive||!ready(g,p,q)||paySource(g,p,cost)===undefined)return [];
  return demand(q,actor).filter(name=>!g.turn.flags.includes(huomoBudget(actor,name)));
}
export function prepareHuomo(g:Game,actor:number,cost:number,name:HuomoName,revision:number):HuomoPlan|undefined{
  if(revision!==g.revision||!g.prompt||!huomoForms(g,actor,cost).includes(name))return;
  return {actor,cost,name,revision,turn:g.turn.number,prompt:g.prompt.kind,
    virtual:{kind:"huomo-virtual",actor,name,family:"基本",suit:null,rank:null,materials:[],source:huomoSkill.key}};
}
// Isolated payment model. The caller must already have authorized the virtual
// use in the ordinary rules; do not wire this until that new path is certified.
// The physical card is the separate price; no table/subcard/printed use event.
export function moveHuomoCost(g:Game,plan:HuomoPlan){
  const fresh=prepareHuomo(g,plan.actor,plan.cost,plan.name,plan.revision);
  if(!fresh||JSON.stringify(fresh)!==JSON.stringify(plan))return;
  return executePrice(g,plan);
}
function executePrice(g:Game,plan:HuomoPlan){
  const p=g.players[plan.actor],src=paySource(g,p,plan.cost)!;
  const start=g.transfers.length;
  const actual=detach(g,p,plan.cost);
  if(actual!==src)throw Error("Huomo payment source changed");
  move(g,plan.cost,src,deck);
  g.drawPile.push(plan.cost);
  g.turn.flags.push(huomoBudget(plan.actor,plan.name));
  return {virtual:plan.virtual,payment:plan.cost,src,start,end:g.transfers.length,turn:g.turn.number};
}

export function moveHuomoCostOnFork(g:Game,plan:HuomoPlan,q:Prompt){
  const p=g.players[plan.actor];
  if(g.revision!==plan.revision+1||g.prompt!==null||!["play","evade","rescue","borrow"].includes(q.kind)||q.actor!==plan.actor||
    plan.prompt!==q.kind||plan.turn!==g.turn.number||q.kind==="play"&&(g.turn.seat!==plan.actor||!isHuomoActive(plan.name))||
    g.huomoActive||!ready(g,p,q)||paySource(g,p,plan.cost)===undefined||!demand(q,p.seat).includes(plan.name)||
    g.turn.flags.includes(huomoBudget(p.seat,plan.name))||
    JSON.stringify(plan.virtual)!==JSON.stringify({kind:"huomo-virtual",actor:plan.actor,name:plan.name,family:"基本",suit:null,rank:null,materials:[],source:huomoSkill.key}))return;
  return executePrice(g,plan);
}
