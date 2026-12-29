import {announceSkill,applyDraw,applyFlag} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Effect,Game,Option,Player} from "../model.ts";
import type {SetAction,SetProgram,RankUse} from "../skill-dsl/sets.ts";
import {exchangeFor,physicalRank,priceSize,rankFor,rankRelation,searchNumber,seatFits,
  selectedOrder,setAction,setById,setMenu,setReady,setsFor} from "../skill-dsl/set-book.ts";
import {catalogHero} from "../../content/hero-catalog.ts";
import {has} from "../abilities/loadout.ts";
import {label,omit,owned} from "../abilities/jobs.ts";
import {cost,pay,payment} from "../abilities/payment.ts";
import {printed} from "../abilities/filters.ts";
import {gainMatching} from "../abilities/pile-search.ts";
import {isBlack} from "../cards.ts";
import {publicName} from "../rules.ts";
import {listens,snapshot} from "../ruleset/core.ts";
import {canTake,decide} from "../ruleset/permissions.ts";
import {statusChange} from "../status.ts";
import {def,emit,pick} from "../zones.ts";

export type SetStep={kind:"setStep";id:number;actor:number;seq:number;cards:number[];targets:number[];next?:number}|
  {kind:"drawExchange";id:number;actor:number;owner:number;seq:number};

function bearer(g:Game,p:Player,a:SetProgram){
  const v=p?.general;
  if(!v||!g.scenario.identity||g.draft||g.result!==null||p.life==="dead"||v.versionKey!==a.versionKey||!has(p,a.key))return false;
  const expected=catalogHero(a.versionKey).general;
  return v.name===expected.name&&("revision" in v?v.revision:undefined)===expected.revision;
}
function announce(g:Game,actor:number,a:SetProgram,branchId:string){
  announceSkill(g,atom.announce(actor,a.title,{versionKey:a.versionKey,
    skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed",branchId}));
}
function pool(g:Game,p:Player,a:SetAction){
  if(!a.price)return [];
  const book=g.rules.rules;
  const checks=a.price[3]==="payable"?(["@canPay","@discardable"] as const).filter(q=>listens(book,q)):[];
  const view=checks.length?snapshot(g):undefined;
  return owned(p).filter(id=>canTake(g,p.seat,p.seat,false,id)&&
    checks.every(q=>decide(book,view!,q,p.seat,null,g.scenario.cards[id],1,0,1)));
}
function seats(g:Game,a:SetAction){
  const t=a.seats;if(!t)return [];
  const list=g.players.filter(p=>seatFits(t[1],p.life==="alive",Object.keys(p.equipment).length,p.linked,p.hp,p.maxHp)).map(p=>p.seat);
  return t[4]==="turn"?selectedOrder(g.players.length,g.turn.seat,list):list;
}
function active(g:Game,p:Player,a:SetAction){
  return g.turn.phase==="play"&&g.turn.seat===p.seat&&p.life==="alive"&&
    bearer(g,p,a)&&(!a.once||!g.turn.flags.includes(a.key));
}
export function activeSets(g:Game,p:Player){
  return setsFor(p.general?.versionKey).filter(a=>active(g,p,a)&&
    setReady(a,p.maxHp-p.hp,pool(g,p,a).length,seats(g,a).length)).map(a=>a.key);
}
type Cursor=Extract<SetStep,{kind:"setStep"}>;
function menu(g:Game,e:Cursor){
  const a=setById(e.id),p=g.players[e.actor];
  if(!p||a?.form!=="activate"||e.seq!==g.sequence||!active(g,p,a))return;
  return setMenu(a,p.maxHp-p.hp,pool(g,p,a),seats(g,a),e);
}
function select(g:Game,a:SetAction,e:Cursor){
  const m=menu(g,e),p=g.players[e.actor];
  if(!m)throw Error("Expired set choice");
  const {pickingCards,options,ready}=m;
  const state=e.cards.length,targets=e.targets.length;
  const n=priceSize(a,p.maxHp-p.hp);
  const title=pickingCards?a.price![4]+" "+state+(a.price![2]==="exact"?"/"+n:""):
    a.seats![5]+" "+targets+(a.seats![3]==="cards"?"/"+state:"");
  const choices:Option[]=options.map(next=>{
    const steps=[{...e,next}];
    if(pickingCards)return a.price![2]==="all"?{label:label(g,next),card:next,priority:ready?0:1,steps}:
      {card:next,label:label(g,next),steps};
    return {label:publicName(g.players[next]),target:next,priority:a.seats![3]==="cards"?1:ready?0:1,steps};
  });
  if(ready)choices.push({label:"确认",priority:2,steps:[e]});
  pick(g,e.actor,a.title+" · "+title,[...choices,omit]);
}
export function selectSet(g:Game,e:Extract<Effect,{kind:"selectSkill"}>){
  const a=setAction(e.name);if(!a)return false;
  if(e.cards.length||e.targets.length)throw Error("Unbound selection");
  select(g,a,{kind:"setStep",actor:e.actor,id:a.id,seq:g.sequence,cards:[],targets:[]});return true;
}
export function gainRank(g:Game,actor:number,n:number){
  return gainMatching(g,actor,id=>g.scenario.cards[id].rank===n);
}
// Choice consumption starts only after re-checking the whole price,
// including any cards and permission gates selected at an earlier pause.
export function commitSet(g:Game,e:Cursor){
  const a=setById(e.id);
  if(a?.form!=="activate"||e.next!==undefined||!menu(g,e)?.ready)return false;
  const {actor,cards}=e,p=g.players[actor],order=selectedOrder(g.players.length,actor,e.targets);
  const color=(black:boolean)=>cards.some(i=>isBlack(g.scenario.cards[i])===black);
  if(a.once)applyFlag(g,atom.flag(a.key));
  announce(g,actor,a,typeof a.cue==="string"?a.cue:a.cue[color(true)?1:2]);
  const after:Effect[]=[];
  for(const op of a.body){
    switch(op[0]){
      case "resetEach":
        for(const target of order)for(const edit of op[1]){
          const t=g.players[target];
          if(edit==="release"){
            statusChange(g,t,edit,1);
            emit(g,{type:"link",actor:target,active:false});
          }else if(t.faceDown){
            statusChange(g,t,edit,0);
            emit(g,{type:"flip",actor:target,active:false});
          }
        }
        break;
      case "each":
        for(const target of order){
          if(op[1]==="damage")after.push({kind:op[1],source:actor,target,damage:op[2],nature:op[3],spread:op[4]});
          else if(op[1]==="draw")after.push({kind:op[1],actor:target,count:op[2],distribution:a.id});
          else after.push({kind:op[1],actor:target,amount:op[2]});
        }
        break;
      case "priceColor":
        if(color(op[1]==="black"))after.push({kind:op[2],target:actor,amount:op[3]});
        break;
      case "searchRank":{
        const n=searchNumber(cards.map(i=>printed(g,p,i).rank),op[1]);
        payment(g,cost(actor,a.title,cards));gainRank(g,actor,n);return true;
      }
    }
  }
  if(a.price)payment(g,{...cost(actor,a.title,cards),after});
  else g.stack.push(...after.reverse());
  return true;
}

export function offerExchange(g:Game){
  const actor=g.turn.seat,t=g.players[actor];
  if(g.turn.phase!=="end"||t.life!=="alive")return;
  for(const p of g.players){
    const a=exchangeFor(p.general?.versionKey);
    if(a&&bearer(g,p,a)&&p.life==="alive"&&t.hand.length<a.threshold&&!g.turn.flags.includes(a.key)){
      pick(g,actor,a.title+" · "+a.prompt,[{label:"发动",priority:1,steps:[
        {kind:"drawExchange",id:a.id,actor,owner:p.seat,seq:g.sequence} ]},omit]);return;
    }
  }
}
export function runSet(g:Game,e:SetStep){
  const a=setById(e.id),{actor}=e;
  if(e.kind==="drawExchange"){
    const p=g.players[e.owner],t=g.players[actor];
    if(!p||a?.form!=="close"||!bearer(g,p,a)||g.turn.phase!=="end"||e.seq!==g.sequence||
        g.turn.seat!==actor||p.life!=="alive"||t.life!=="alive"||t.hand.length>=a.threshold||g.turn.flags.includes(a.key))
      throw Error("Expired hand exchange");
    applyFlag(g,atom.flag(a.key));announce(g,p.seat,a,a.cues[Number(p!==t)]);
    const depth=g.stack.length;
    applyDraw(g,atom.draw(t.seat,a.body[0][1]));
    if(t!==p&&t.hand.length){
      const cards=t.hand.slice();
      // Draw reactions take priority over both sides of the exchange.
      g.stack.splice(depth,0,{...pay(p.seat,a.title,cards.length,[],a.body[2][1]==="owned"),to:actor,returnId:a.id},
        {kind:"gift",actor,target:p.seat,cards});
    }
    return;
  }
  if(e.next===undefined){
    if(!commitSet(g,e))throw Error("Incomplete set confirmation");
    return;
  }
  const m=menu(g,e);
  if(a?.form!=="activate"||!m||!m.options.includes(e.next))throw Error("Unbound selection member");
  const {next,...rest}=e;
  select(g,a,{...rest,...m.pickingCards?{cards:[...e.cards,next]}:{targets:[...e.targets,next]}});
}

export function rankFree(g:Game,p:Player,cost?:number|readonly number[]){
  const a=rankFor(p.general?.versionKey);if(!a||!bearer(g,p,a))return false;
  const id=typeof cost==="number"?cost:cost?.length===1?cost[0]:undefined;
  return id!==undefined&&rankRelation(a,g.atlasRank,g.scenario.cards[id]?.rank).unlimited;
}
export type RankState={versionKey:string;actor:number;previous?:number;lastUseSeq?:number};
export function accountRank(g:Game,s:RankState,seq:number,n:number|undefined){
  const p=g.players[s.actor],event=g.events.at(-1),a=rankFor(s.versionKey);
  if(!a||!p||!bearer(g,p,a)||!event||event.seq!==seq||seq!==g.sequence||
    (event.type!=="play"&&!(event.type==="respond"&&def(g,event).effect.kind===a.reply))||
    event.actor!==s.actor||seq<=(s.lastUseSeq??-1))return;
  const result=rankRelation(a,s.previous,n);
  s.lastUseSeq=seq;s.previous=physicalRank(n)?n:undefined;
  if(result.draw||result.unlimited)announce(g,p.seat,a,a.cues[result.draw?(result.unlimited?2:1):0]);
  if(result.draw)for(const op of a.body)if(op[0]==="divisor")g.stack.push(atom.draw(p.seat,op[2]));
  return result;
}
export function recordRank(g:Game,p:Player,costs:readonly number[]){
  const a:RankUse|undefined=rankFor(p.general?.versionKey);if(!a)return;
  const s:RankState={actor:p.seat,versionKey:a.versionKey,previous:g.atlasRank};
  const n=costs.length===1?g.scenario.cards[costs[0]]?.rank:undefined;
  if(accountRank(g,s,g.sequence,n))g.atlasRank=s.previous??0;
}
