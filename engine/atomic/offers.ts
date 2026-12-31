import { enqueueEffects, replaceEffect } from "./stack.ts";
import {atom} from "./commands.ts";
import type {Game,Option,Player} from "../model.ts";
import type {Offer} from "../skill-dsl/offers.ts";
import {attackName,offerCharge,branchOf,distinctFamily,inspected,offerAt,offerById,offerFor,offersFor,rangeFlag} from "../skill-dsl/offer-book.ts";
import {inIdentityPool} from "../../content/identity-pool.ts";
import {has} from "../abilities/loadout.ts";
import {label,omit,owned,targetOption} from "../abilities/jobs.ts";
import {cost,payment} from "../abilities/payment.ts";
import {canDuel,publicName,seatOrder,threatens} from "../rules.ts";
import {allowed,canTake} from "../ruleset/permissions.ts";
import {forbidden} from "../abilities/filters.ts";
import {applyLoss,discardOwned,applyFlag,announceSkill,applyDraw} from "./apply.ts";
import {commit} from "../use.ts";
import {statusChange} from "../status.ts";
import {emit,pick} from "../zones.ts";

export type OfferTicket={source:number;target:number;turn:number;cost:number};
export type OfferReceipt=OfferTicket&{branch:number;gear:number;drawStart:number;drawEnd:number;drawAvailable:number;drawn:number;hitIndex:number};
export type OfferDecision={actor:number;target:number;skill:string;shown:number[];turn:number};
export type OfferStep={kind:"offer";id:number;actor:number;target:number;cards:number[];turn:number}&(
  {stage:"choose"|"pay"|"open"|"ask"|"select"|"confirm"}|
  {stage:"show"|"reply"|"paid"|"inspect";card:number|null});

function ready(g:Game,p:Player,a:Offer){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&p.life==="alive"&&p.general?.versionKey===a.versionKey&&
    has(p,a.key)&&!(a.limit==="phase"&&g.turn.flags.includes(a.key));
}
function pool(g:Game,p:Player,a:Offer){
  if(a.spend==="hp"||a.spend==="none")return [];
  return p.hand.filter(i=>a.spend==="show"||
    (a.spend==="handSet"||offerCharge(a,"price",g.scenario.cards[i]))&&
    canTake(g,p.seat,p.seat,false,i));
}
function targets(g:Game,p:Player,a:Offer){
  return g.players.filter(t=>t.life==="alive"&&(a.target==="woundedSet"?t.hp<t.maxHp:t!==p&&
    (a.target==="other"||a.target==="rangeOwned"&&owned(t).some(i=>canTake(g,t.seat,t.seat,false,i))&&threatens(g,p,t.seat)||
      a.target==="otherHand"&&t.hand.length)));
}
function readyAction(g:Game,p:Player,a:Offer){
  return a.when==="action"&&ready(g,p,a)&&g.turn.phase==="play"&&g.turn.seat===p.seat&&
    !p.concealed&&!g.offerDecision&&!g.inspection&&targets(g,p,a).length>0&&
    (a.spend==="hp"||pool(g,p,a).length>0);
}
export function activeOffers(g:Game,p:Player){
  return offersFor(p.general?.versionKey).filter(a=>readyAction(g,p,a)).map(a=>a.key);
}
function start(g:Game,a:Offer,actor:number,target=-1):OfferStep{
  return {kind:"offer",id:a.id,actor,target,cards:[],stage:"choose",turn:g.turn.number};
}
function choose(g:Game,a:Offer,e:OfferStep){
  const {actor,cards}=e,p=g.players[actor],seats=targets(g,p,a),ids=pool(g,p,a);
  if(!readyAction(g,p,a)||new Set(cards).size!==cards.length||cards.some(i=>!ids.includes(i)))throw Error("Invalid offer prefix");
  const options:Option[]=[];
  let caption=a.caption;
  if(a.spend==="handSet"){
    if(cards.length)for(const t of seats)options.push({label:"指定 "+(t.seat+1)+" 号",priority:2,
      steps:[{...e,stage:"pay",target:t.seat}],target:t.seat});
    for(const card of ids)if(!cards.includes(card))options.push({label:label(g,card),priority:1,card,
      steps:[{...e,stage:"choose",cards:[...cards,card]}]});
    options.push({label:"取消",steps:[]});
    caption="已选"+cards.length+"张，"+caption;
  }else if(a.spend==="attack"&&!cards.length){
    for(const card of ids)options.push({card,label:label(g,card),steps:[{...e,stage:"choose",cards:[card]}]});
    options.push(omit);
  }else{
    if(a.spend==="attack")caption="选择目标";
    for(const t of seats){
      const step:OfferStep={...e,stage:"pay",target:t.seat};
      options.push(a.spend==="hp"?targetOption(t,[step]):{target:t.seat,label:publicName(t),steps:[step]});
    }
    options.push(omit);
  }
  pick(g,actor,a.title+" · "+caption,options);
}
export function activateOffer(g:Game,actor:number,key:string){
  const a=offerFor(key);if(!a||a.when!=="action")return false;
  choose(g,a,start(g,a,actor));return true;
}

function endReady(g:Game,p:Player,target:number,a:Offer){
  return a.when==="otherEnd"&&ready(g,p,a)&&inIdentityPool(g.scenario,a.versionKey)&&
    p.seat!==target&&g.turn.seat===target&&g.turn.phase==="end"&&g.players[target]?.life==="alive";
}
export function queueEndOffers(g:Game){
  const target=g.turn.seat;
  for(let i=g.players.length-1;i>=0;i--){
    const p=g.players[i],a=offerAt("otherEnd",p.general?.versionKey);
    if(a&&endReady(g,p,target,a))enqueueEffects(g,{...start(g,a,p.seat,target),stage:"open"});
  }
}
function openEnd(g:Game,a:Offer,e:OfferStep){
  const {actor,target}=e,p=g.players[actor];
  if(g.offerCost||!endReady(g,p,target,a))return;
  const options:Option[]=pool(g,p,a).map(card=>({label:label(g,card),card,priority:1,
    steps:[{...e,stage:"pay",cards:[card]}]}));
  if(options.length)pick(g,actor,a.title,[...options,{label:"放弃",steps:[{...e,stage:"pay",cards:[]}]}]);
}

function hitSource(g:Game,actor:number,a:Offer){
  const e=g.stack.at(-1);
  return a.when==="afterDamage"&&ready(g,g.players[actor],a)&&!g.offerDecision&&e?.kind==="afterDamage"&&
    e.actor===actor&&e.amount>0&&!e.reaction&&!("offerDone" in e)&&e.source!=null&&
    g.players[e.source]?.life==="alive"?e.source:undefined;
}
export function damageOffer(g:Game){
  const hit=g.stack.at(-1);
  if(g.prompt||hit?.kind!=="afterDamage")return;
  const actor=hit.actor,p=g.players[actor],a=offerAt("afterDamage",p.general?.versionKey);
  if(!a)return;
  const target=hitSource(g,actor,a);
  if(target==null||!p.hand.length)return;
  const e=start(g,a,actor,target);
  const options:Option[]=p.hand.map(card=>({label:label(g,card),priority:1,card,steps:[{...e,stage:"show",card}]}));
  pick(g,actor,a.title+" · "+a.caption,[...options,{label:"放弃",priority:0,steps:[{...e,stage:"show",card:null}]}]);
}

function validGroup(g:Game,a:Offer,actor:number,seats:number[]){
  const frame=g.stack.at(-1),p=g.players[actor];
  return a.when==="ownerEnd"&&ready(g,p,a)&&g.turn.phase==="end"&&g.turn.seat===actor&&
    frame?.kind==="phaseBody"&&frame.phase==="end"&&!g.turn.skipped.includes("end")&&!g.turn.flags.includes(a.key)&&
    new Set(seats).size===seats.length&&seats.every(i=>g.players[i]?.life==="alive"&&g.players[i].hp<g.players[i].maxHp);
}
function group(g:Game,a:Offer,e:OfferStep){
  const {actor,cards:seats}=e;
  if(!validGroup(g,a,actor,seats))throw Error("Invalid closing selection");
  if(e.stage==="confirm"){
    applyFlag(g,atom.flag(a.key));
    if(seats.length)settle(g,a,e,null);
    return;
  }
  const options=targets(g,g.players[actor],a).filter(t=>!seats.includes(t.seat))
    .map(t=>targetOption(t,[{...e,stage:"select",cards:[...seats,t.seat]}]));
  if(!options.length&&!seats.length)return;
  if(seats.length)options.push({label:"确认",priority:2,steps:[{...e,stage:"confirm"}]});
  pick(g,actor,a.title+" · "+a.caption,[...options,{label:"放弃",steps:[{...e,stage:"confirm",cards:[]}]}]);
}

function viewed(g:Game){
  const w=g.inspection;
  if(!w||w.actor!==g.turn.seat||w.turn!==g.turn.number||g.turn.phase!=="play"||
    g.stack.length!==w.depth||g.stack.at(-1)?.kind!=="resume"||g.prompt)return;
  return w;
}
export function resumeOffer(g:Game){
  const w=viewed(g);
  if(w){
    const a=offerById(w.id),{actor,target}=w,t=g.players[target];
    const cards=inspected(actor,g.turn.seat,g.players[actor].life==="alive"&&t.life==="alive",t.hand);
    if(!cards.length){delete g.inspection;return;}
    const e=start(g,a,actor,target),slash=cards.some(id=>g.scenario.cards[id].name==="闪");
    const options:Option[]=slash?[{label:"使用杀",steps:[{...e,stage:"inspect",card:null}]}]:
      cards.filter(id=>canTake(g,actor,target,false,id)).map(card=>({label:label(g,card),card,steps:[{...e,stage:"inspect",card}]}));
    if(!options.length){delete g.inspection;return;}
    pick(g,actor,a.title+" · "+(slash?cards.map(id=>label(g,id)).join("、"):"弃置一张手牌"),options);
  }else{
    const actor=g.turn.seat,a=offerAt("ownerEnd",g.players[actor].general?.versionKey);
    if(a&&validGroup(g,a,actor,[]))group(g,a,{...start(g,a,actor),stage:"select"});
  }
}

// The hand used for a price is public before the answer. Delayed tricks
// share a family with ordinary tricks only for this comparison.
const family=(g:Game,id:number)=>["基本","锦囊","延时","装备"].indexOf(g.scenario.cards[id].family??"");
export function replies(g:Game,viewer:number){
  const w=g.offerDecision;
  if(!w||g.result!==null||w.turn!==g.turn.number||w.target!==viewer||g.players[viewer]?.life!=="alive")return;
  const spent=w.shown.map(id=>family(g,id));
  return g.players[viewer].hand.filter(id=>distinctFamily(spent,family(g,id))&&canTake(g,viewer,viewer,false,id));
}
function requestFamily(g:Game,a:Offer,e:OfferStep){
  const {actor,target,cards}=e;
  g.offerDecision={actor,target,skill:a.key,shown:[...cards],turn:g.turn.number};
  if(a.spend==="show")emit(g,{type:"reveal",actor,card:cards[0]});
  else payment(g,cost(actor,a.title,cards));
}
export function chargeFamily(g:Game,a:Offer,actor:number,revision:number,target:number,cards:number[]|null){
  if(!cards?.length||a.spend!=="handSet"||g.prompt||revision!==g.revision||!readyAction(g,g.players[actor],a)||
    actor===target||g.players[target]?.life!=="alive"||new Set(cards).size!==cards.length)return false;
  const ids=pool(g,g.players[actor],a);
  if(cards.some(id=>!ids.includes(id)))return false;
  if(a.limit==="phase")applyFlag(g,atom.flag(a.key));
  requestFamily(g,a,{...start(g,a,actor,target),cards});
  return true;
}
export function showPrice(g:Game,a:Offer,actor:number,revision:number,card:number|null){
  const frame=g.stack.at(-1),target=hitSource(g,actor,a),p=g.players[actor];
  if(g.prompt||revision!==g.revision||target==null||frame?.kind!=="afterDamage"||!p.hand.length||
    card!==null&&!p.hand.includes(card))return false;
  replaceEffect(g,g.stack.length-1,{...frame,offerDone:true});
  if(card===null)return false;
  requestFamily(g,a,{...start(g,a,actor,target),cards:[card]});
  return true;
}
export function answerFamily(g:Game,viewer:number,revision:number,card:number|null){
  const e=g.offerDecision,options=replies(g,viewer);
  if(!e||g.prompt||g.revision!==revision||!options||card!==null&&!options.includes(card))return false;
  const a=offerFor(e.skill);
  if(!a||a.response!=="otherFamily")return false;
  delete g.offerDecision;
  if(card!==null)payment(g,cost(viewer,a.title,[card]));
  settle(g,a,{...start(g,a,e.actor,viewer),cards:e.shown},card);
  return true;
}
function familyMenu(g:Game,a:Offer,e:OfferStep){
  const w=g.offerDecision,ids=replies(g,e.target);
  if(!w||!ids||w.skill!==a.key)throw Error("Missing family reply");
  const options:Option[]=ids.map(card=>({label:label(g,card),priority:2,card,steps:[{...e,stage:"reply",card}]}));
  options.push({label:a.alternative.replace("{n}",String(w.shown.length)),priority:1,steps:[{...e,stage:"reply",card:null}]});
  pick(g,e.target,a.title+" · 选择后果",options);
}

function pay(g:Game,a:Offer,e:OfferStep){
  const {actor,target,cards}=e,p=g.players[actor];
  if(a.spend==="handSet"){
    if(!chargeFamily(g,a,actor,g.revision,target,cards))throw Error("Invalid hand price");
    return familyMenu(g,a,e);
  }
  if(a.when==="otherEnd"){
    if(g.offerCost||!endReady(g,p,target,a))throw Error("Expired payment");
    if(!cards.length)return;
  }else if(!readyAction(g,p,a)||!targets(g,p,a).some(t=>t.seat===target))throw Error("Invalid offer target");
  if(a.spend==="hp"){
    if(cards.length||g.stack.at(-1)?.kind!=="resume"||g.contest||g.inspection)throw Error("Invalid inspection frame");
    g.inspection={actor,target,id:a.id,turn:g.turn.number,depth:g.stack.length};
  }else if(cards.length!==1||!pool(g,p,a).includes(cards[0]))throw Error("Invalid offer price");
  if(a.limit==="phase")applyFlag(g,atom.flag(a.key));
  if(a.spend==="hp")return applyLoss(g,atom.loseHp(actor,1));
  if(a.when==="otherEnd")g.offerCost={source:actor,target,turn:g.turn.number,cost:cards[0]};
  enqueueEffects(g,{...e,stage:"ask"},atom.discard(actor,cards[0]));
}
function ticket(g:Game,a:Offer,e:OfferStep){
  const w=g.offerCost;
  if(!w||w.turn!==g.turn.number||e.turn!==w.turn||w.source!==e.actor||w.target!==e.target||e.cards.length!==1||w.cost!==e.cards[0]||
    !endReady(g,g.players[w.source],w.target,a))throw Error("Expired response ticket");
  return w;
}
function replyCards(g:Game,a:Offer,e:OfferStep){
  const t=g.players[e.target];
  if(a.when==="otherEnd")ticket(g,a,e);
  return owned(t).filter(id=>offerCharge(a,"reply",g.scenario.cards[id])&&
    canTake(g,t.seat,t.seat,false,id));
}
function ask(g:Game,a:Offer,e:OfferStep){
  const forced=a.response==="forceOwned",ids=replyCards(g,a,e);
  if(!ids.length){
    if(forced)settle(g,a,e,null);
    else enqueueEffects(g,{...e,stage:"reply",card:null});
    return;
  }
  const options:Option[]=ids.map(card=>({...(forced?{card,label:label(g,card)}:{label:label(g,card),card,priority:1}),
    steps:[{...e,stage:"reply",card}]}));
  if(!forced)options.push({label:a.alternative,steps:[{...e,stage:"reply",card:null}]});
  pick(g,e.target,a.title+" · "+(forced?"必须弃置一张牌":a.caption),options);
}
function settle(g:Game,a:Offer,e:OfferStep,card:number|null){
  const {actor,target,cards}=e,p=g.players[actor],t=g.players[target];
  const receipt=a.when==="otherEnd"?ticket(g,a,e):null;
  const hasDodge=a.response==="inspect"&&t.hand.some(i=>g.scenario.cards[i].name==="闪");
  if(a.response==="inspect"){
    const w=viewed(g);
    if(!w||w.id!==a.id||actor!==w.actor||target!==w.target||hasDodge!==(card===null)||
      card!==null&&(!t.hand.includes(card)||!canTake(g,actor,target,false,card)))throw Error("Invalid inspected hand");
    delete g.inspection;
  }
  const index=branchOf(a,{
    replyAttack:card!==null&&attackName(g.scenario.cards[card].name),
    higherHp:card!==null&&p.hp>t.hp,canDuel:card!==null&&p.life==="alive"&&canDuel(t),
    noReply:card===null,hasDodge,
  });
  const [, ...ops]=a.cases[index];
  let anchor=cards[0];
  for(const op of ops){
    switch(op[0]){
      case "announce":
        announceSkill(g,atom.announce(actor,a.title,{versionKey:a.versionKey,skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed",branchId:op[1]}));
        break;
      case "turnOver":
        statusChange(g,target,"turnTarget",actor);break;
      case "draw":{
        const n=op[2]==="priceCount"?cards.length:op[2];
        if(op[1]==="each"){
          for(const seat of seatOrder(g,actor).reverse())if(cards.includes(seat))
            enqueueEffects(g,atom.draw(seat,n,["distribution",a.id]));
        }else{
          const drawStart=g.transfers.length,drawAvailable=g.drawPile.length+g.discardPile.length;
          const receiver=op[1]==="source"?actor:target;
          applyDraw(g,atom.draw(receiver,n));
          if(receipt){
            const drawEnd=g.transfers.length,drawn=g.transfers.slice(drawStart,drawEnd).filter(m=>m.src===0&&m.dst===3+4*receiver).length;
            g.offerProof={...receipt,branch:1,gear:card!+1,drawStart,drawEnd,drawAvailable,drawn,hitIndex:0};
          }
        }
        break;
      }
      case "heal":enqueueEffects(g,atom.heal(actor,op[1]));break;
      case "damage":
        if(receipt)g.offerProof={...receipt,branch:2,gear:0,drawStart:0,drawEnd:0,drawAvailable:0,drawn:0,hitIndex:g.changes[target].length};
        enqueueEffects(g,atom.damage(actor,target,op[1],"normal",false));break;
      case "distanceOne":{
        applyFlag(g,atom.flag(rangeFlag(actor,target,g.turn.number)));
        anchor=g.scenario.cards.findIndex(c=>c.name==="杀");
        const face=g.scenario.cards[anchor];
        if(anchor<0||!allowed(g,actor,"@canUse",face)||forbidden(g,p,t,face,[]))return;
        break;
      }
      case "virtual":commit(g,{actor,target,card:anchor,as:op[1],materials:[]},false);break;
      case "discardViewed":
        discardOwned(g,target,card!);break;
    }
  }
  if(receipt)delete g.offerCost;
}
export function runOffer(g:Game,e:OfferStep){
  const a=offerById(e.id);
  if(g.players[e.actor]?.general?.versionKey!==a.versionKey||e.turn!==g.turn.number)
    throw Error("Foreign offer");
  switch(e.stage){
    case "open":return openEnd(g,a,e);
    case "choose":return choose(g,a,e);
    case "pay":return pay(g,a,e);
    case "ask":return ask(g,a,e);
    case "show":
      if(showPrice(g,a,e.actor,g.revision,e.card))familyMenu(g,a,e);
      return;
    case "select":case "confirm":return group(g,a,e);
    case "reply":
      if(a.response==="otherFamily"){
        if(!answerFamily(g,e.target,g.revision,e.card))throw Error("Expired family reply");
        return;
      }
      if(e.card===null){
        if(a.response!=="equipment")throw Error("Mandatory payment");
        return settle(g,a,e,null);
      }
      if(!replyCards(g,a,e).includes(e.card))throw Error("Invalid payment");
      enqueueEffects(g,{...e,stage:"paid"},atom.discard(e.target,e.card));return;
    case "inspect":case "paid":return settle(g,a,e,e.card);
  }
}
