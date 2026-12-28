// Extracted from #60. Require consent before revealing the attacker's hand.
import {kuai,jianxiang,shenshi,owns,recommendTargets,counselTargets,yinSource} from "./kuai-binding.ts";
import type {Window,Seat} from "./kuai-binding.ts";
import type {Game,Player,Option,Use} from "../model.ts";
import {has,publicName} from "../rules.ts";
import {emit,pick} from "../zones.ts";
import {drawN,label,omit,wounds,owned} from "./jobs.ts";
import {hand,gear,delay,stored,attached,table} from "../movement.ts";
import {canGift} from "../ruleset/permissions.ts";
type Skill=typeof jianxiang;
type Stage =
  {stage:"recommend"|"yang"|"yin"|"reward"|"rewardDraw";target:number;card?:number}|
  {stage:"inspectYin"|"close"|"offerYin";target?:number}|
  {stage:"retain";card:number;receiver:number;turn:number;lost:boolean};
export type H4B2Step={kind:"h4b2";actor:number}&Stage;
const job=(actor:number,s:Stage):H4B2Step=>({kind:"h4b2",actor,...s});
const row=(p:Player):Seat=>({seat:p.seat,alive:p.life==="alive",hand:p.hand,equipment:Object.values(p.equipment),delays:p.delays.map(d=>d.card)});
const rows=(g:Game)=>g.players.map(row);
function win(g:Game,p:Player,s:Skill):Window {
  return {versionKey:p.general?.versionKey??"",skills:has(p,s.key)?[s.key]:[],mode:g.scenario.identity?"identity":"other",
    owner:p.seat,actor:g.turn.seat,phase:g.turn.phase,revision:g.revision,alive:p.life==="alive"&&g.result===null,revealed:!p.concealed&&!g.draft};
}
function pub(g:Game,p:Player,s:Skill,branchId:string){
  if(!owns(win(g,p,s),s))throw Error("Invalid H4B2 owner");
  emit(g,{type:"skill",actor:p.seat,name:s.title,origin:{versionKey:s.versionKey,skillId:s.id,sourceId:"printed",branchId}});
}
const handGift=(g:Game,p:Player)=>owned(p).filter(c=>canGift(g,p.seat,c));
export function h4b2Active(g:Game,p:Player){
  if(p.general?.versionKey!==kuai)return [];
  return [
    ...(handGift(g,p).length&&counselTargets(win(g,p,shenshi),!!p.yin,g.turn.flags.includes(shenshi.key),rows(g)).length?[shenshi.key]:[]),
  ];
}
export function h4b2Menu(g:Game,actor:number,name:string){
  const p=g.players[actor],opts:Option[]=[];
  if(name===shenshi.key)for(const target of counselTargets(win(g,p,shenshi),!!p.yin,g.turn.flags.includes(shenshi.key),rows(g)))
    for(const card of handGift(g,p))opts.push({target,card,label:label(g,card)+" → "+publicName(g.players[target]),steps:[job(actor,{stage:"yang",target,card})]});
  else return false;
  if(!opts.length)throw Error("Expired H4B2 action");
  pick(g,actor,"审时 · 阳",[...opts,omit]);return true;
}
export function h4b2Start(g:Game,p:Player){
  if(g.players.some(t=>t.general?.versionKey===kuai))g.stack.push(job(p.seat,{stage:"close"}));
}
export function h4b2Target(g:Game,u:Use,t:Player){
  if(t.general?.versionKey!==kuai || u.advised)return false;
  const list=recommendTargets(win(g,t,jianxiang),u.actor,t.seat,rows(g));
  if(!list.length)return false;
  g.stack.push({kind:"target",use:{...u,advised:true}});
  pick(g,t.seat,"荐降",[...list.map(target=>({target,label:publicName(g.players[target]),steps:[job(t.seat,{stage:"recommend",target})]})),omit]);return true;
}
export function h4b2Damage(g:Game,p:Player,source:number|null,actual:number){
  if(p.general?.versionKey===kuai && source!==null&&handGift(g,p).length&&yinSource(win(g,p,shenshi),!!p.yin,source,actual,rows(g)))
    g.stack.push(job(p.seat,{stage:"offerYin",target:source}));
}
export function h4b2Move(g:Game,id:number,src:number,dst:number){
  for(const p of g.players){
    if(!p.h4gift)continue;
    p.h4gift=p.h4gift.map(r=>{
      if(r.card!==id||r.lost)return r;
      const own=[hand(r.receiver),gear(r.receiver),delay(r.receiver),stored(r.receiver),attached(r.receiver)];
      return (own.includes(src)||src===table)&&dst!==table&&!own.includes(dst)?{...r,lost:true}:r;
    });
  }
}
export function h4b2Step(g:Game,e:H4B2Step){
  const p=g.players[e.actor],actor=e.actor;
  if(e.stage==="close"){
    for(const t of g.players){
      const receipts=t.h4gift?.filter(r=>r.turn===g.turn.number)??[];
      if(!receipts.length)continue;
      delete t.h4gift;
      for(const r of [...receipts].reverse())g.stack.push(job(t.seat,{stage:"retain",...r}));
    }return;
  }
  if(p.life!=="alive"||g.result!==null)return;
  switch(e.stage){
    case "recommend":{
      if(!owns(win(g,p,jianxiang),jianxiang))break;
      pub(g,p,jianxiang,"base");g.stack.push(drawN(e.target,1));break;
    }
    case "retain":{
      if(!e.lost&&e.turn===g.turn.number&&owns(win(g,p,shenshi),shenshi)&&g.players[e.receiver].life==="alive"&&owned(g.players[e.receiver]).includes(e.card)&&p.hand.length<4){
        pub(g,p,shenshi,"retain");g.stack.push(drawN(actor,4-p.hand.length));
      }break;
    }
    case "yang":{
      if(e.card===undefined||!handGift(g,p).includes(e.card)||!counselTargets(win(g,p,shenshi),!!p.yin,g.turn.flags.includes(shenshi.key),rows(g)).includes(e.target))throw Error("Expired yang");
      p.yin=true;g.turn.flags.push(shenshi.key);pub(g,p,shenshi,"yang");
      g.stack.push({...wounds(actor,e.target),counsel:true},{kind:"gift",actor,target:e.target,cards:[e.card]});break;
    }
    case "rewardDraw":{
      const n=4-g.players[e.target].hand.length;if(n>0){pub(g,p,shenshi,"reward");g.stack.push(drawN(e.target,n));}break;
    }
    case "reward":{
      if(g.players[e.target].life!=="dead")break;
      const opts=g.players.filter(t=>t.life==="alive"&&t.hand.length<4).map(t=>({target:t.seat,label:publicName(t),steps:[job(actor,{stage:"rewardDraw",target:t.seat})]}));
      if(opts.length)pick(g,actor,"审时 · 赏功",[...opts,omit]);break;
    }
    case "offerYin":{
      if(e.target!==undefined && handGift(g,p).length && yinSource(win(g,p,shenshi),!!p.yin,e.target,1,rows(g)))
        pick(g,actor,"审时 · 阴",[{label:"查看并赠牌",steps:[{...e,stage:"inspectYin"}]},omit]);
      break;
    }
    case "inspectYin":{
      const target=e.target!;if(!yinSource(win(g,p,shenshi),!!p.yin,target,1,rows(g)))break;
      const t=g.players[target],opts=handGift(g,p).map(card=>({card,label:label(g,card),steps:[job(actor,{stage:"yin",target,card})]}));
      if(opts.length)pick(g,actor,"审时 · 阴 · 对方手牌 "+t.hand.map(c=>label(g,c)).join("、"),opts);break;
    }
    case "yin":{
      if(e.card===undefined||!handGift(g,p).includes(e.card)||!p.yin)throw Error("Expired yin");
      p.yin=false;pub(g,p,shenshi,"yin");p.h4gift=[...p.h4gift??[],{card:e.card,receiver:e.target,turn:g.turn.number,lost:false}];
      g.stack.push({kind:"gift",actor,target:e.target,cards:[e.card]});break;
    }
  }
}
