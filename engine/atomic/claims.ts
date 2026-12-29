import { enqueueEffects } from "./stack.ts";
import {suspend} from "./continuations.ts";
import {announceSkill,applyDraw,claimProcessing,discardOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Player,DamageEffect,Option} from "../model.ts";
import type {ClaimProgram,Reclaim,Contrast,Redirect} from "../skill-dsl/claims.ts";
import {reclaimFor,contrastFor,redirectFor,claimById,openingCounts,drawInterval,debitMeter,creditMeter,
  resolvingCards,claimSuits,suitBits,presentSuits,priceSuits,paymentCards,comparePaid,roundOpen,factionDelegate}
  from "../skill-dsl/claim-book.ts";
import {has} from "../abilities/loadout.ts";
import {label,targetOption} from "../abilities/jobs.ts";
import {pick} from "../zones.ts";

export type DamageTicket={owner:number;id:number;amount:number;source:number|null;index:number;cards:readonly number[]};
export type TicketUse={owner:number;id:number;reason:"accept"|"decline"|"empty"|"dead"|"suppressed"};
export type ClaimReceipt={owner:number;id:number;stage:string;choice:number;branch:string};
type Point={stage:"initial";value:number}|{stage:"offer";ticket:number}|
  {stage:"reclaim";ticket:number;cards:readonly number[];draw:number}|{stage:"decline";ticket:number}|
  {stage:"debitOffer"}|{stage:"debit"}|{stage:"pay";mask:number}|
  {stage:"targets";paid:readonly number[]}|{stage:"inspect";paid:readonly number[];target:number}|
  {stage:"suit";paid:readonly number[];target:number;suit:number}|{stage:"creditOffer"}|{stage:"credit"}|
  {stage:"redirect";hit:DamageEffect;target:number|null};
export type ClaimStep={kind:"claim";id:number;actor:number}&Point;
const step=(a:ClaimProgram,actor:number,e:Point):ClaimStep=>({kind:"claim",id:a.id,actor,...e});
const entitled=(g:Game,p:Player,a:ClaimProgram)=>!!g.scenario.identity&&!g.draft&&
  p.general?.versionKey===a.versionKey&&p.life==="alive"&&!p.concealed&&has(p,a.key);
const omit:Option={label:"放弃",steps:[]};
const otherHands=(g:Game,p:Player)=>g.players.filter(t=>t!==p&&t.life==="alive"&&t.hand.length);
const printed=(g:Game,p:Player)=>p.hand.map(id=>claimSuits.indexOf(g.scenario.cards[id].suit));
function announce(g:Game,a:ClaimProgram,owner:number,stage:string,choice:number,branch=""){
  if(!entitled(g,g.players[owner],a)||g.claimReceipt)throw Error("Invalid claim receipt");
  if(branch)announceSkill(g,atom.announce(owner,a.title,{versionKey:a.versionKey,
    skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed",branchId:branch}));
  g.claimReceipt={owner,id:a.id,stage,choice,branch,seq:g.sequence};
}
function holds(g:Game,owner:number,id:number){
  const t=g.pendingTickets?.find(r=>r.owner===owner&&r.id===id);
  if(!t)throw Error("Unknown damage ticket");
  return t;
}
export function issueTicket(g:Game,e:DamageEffect,index:number,amount:number){
  const owner=e.target;
  if(!reclaimFor(g.players[owner].general?.versionKey))return;
  const id=g.revision*1024+index;
  if(index>=1024||!Number.isSafeInteger(id)||g.pendingTickets?.some(r=>r.id===id&&r.owner===owner))
    throw Error("Duplicate damage index");
  const cards=resolvingCards(e.materials??(e.card==null?[]:[e.card]),g.resolving);
  if(new Set(cards).size!==cards.length)throw Error("Repeated injury material");
  const ticket={owner,id,index,amount,source:e.source,cards};
  g.pendingTickets=[...g.pendingTickets??[],ticket];(g.issuedTickets??=[]).push(ticket);
  return id;
}
function consumeTicket(g:Game,owner:number,id:number,reason:TicketUse["reason"]){
  const t=holds(g,owner,id);
  g.pendingTickets=g.pendingTickets!.filter(k=>k!==t);
  (g.usedTickets??=[]).push({owner,id,reason});
}
export function queueReclaim(g:Game,p:Player,ticket:number|undefined){
  if(ticket===undefined)return;
  const a=reclaimFor(p.general?.versionKey);
  if(!a)throw Error("Unbound damage ticket");
  holds(g,p.seat,ticket);
  enqueueEffects(g,step(a,p.seat,{stage:"offer",ticket}));
}
export function openMeters(g:Game){
  if(g.turn.number!==1||g.turn.phase!=="prepare")return;
  for(const p of g.players){
    const a=reclaimFor(p.general?.versionKey);
    if(!a||!entitled(g,p,a)||p.balance!==undefined)continue;
    pick(g,p.seat,a.title+" · 初始"+a.meter[0],openingCounts(a).map(value=>({
      label:"获得"+value+"个"+a.meter[0],priority:value,steps:[step(a,p.seat,{stage:"initial",value})]})));
    return;
  }
}
function claimMaterials(g:Game,a:Reclaim,p:Player,e:ClaimStep){
  const actor=p.seat,n=p.balance??0;
  if(!entitled(g,p,a)){
    if(e.stage==="offer"||e.stage==="reclaim")
      consumeTicket(g,actor,e.ticket,p.life==="alive"&&p.mountedSilence?"suppressed":"dead");
    return;
  }
  if(e.stage==="initial"){
    if(g.turn.number!==1||g.turn.phase!=="prepare"||p.balance!==undefined||!openingCounts(a).includes(e.value))
      throw Error("Invalid starting meter");
    p.balance=e.value;announce(g,a,actor,e.stage,e.value,e.value?a.initial[2]:"");openMeters(g);return;
  }
  if(p.balance===undefined)throw Error("Unopened meter");
  if(e.stage==="decline"){
    consumeTicket(g,actor,e.ticket,"decline");return;
  }
  if(e.stage==="offer"||e.stage==="reclaim"){
    const t=holds(g,actor,e.ticket),cards=resolvingCards(t.cards,g.resolving);
    const values=drawInterval(n,cards.length);
    if(e.stage==="offer"){
      if(!values.length){consumeTicket(g,actor,t.id,"empty");return;}
      const options=values.map<Option>(count=>({label:"获得结算牌并摸"+count+"张",priority:count+1,
        steps:[step(a,actor,{stage:"reclaim",ticket:t.id,cards,draw:count})]}));
      options.push({label:"放弃",steps:[step(a,actor,{stage:"decline",ticket:t.id})]});
      pick(g,actor,a.title+" · "+a.take[3],options);return;
    }
    if(!values.includes(e.draw)||e.cards.length!==cards.length||cards.some((k,i)=>e.cards[i]!==k))
      throw Error("Expired recovery or partial materials");
    consumeTicket(g,actor,t.id,"accept");announce(g,a,actor,e.stage,e.draw,a.draw[3]);
    enqueueEffects(g,step(a,actor,{stage:"debitOffer"}));
    for(const id of cards){claimProcessing(g,p.seat,id,"required");}
    if(e.draw)applyDraw(g,atom.draw(p.seat,e.draw));
    return;
  }
  const value=debitMeter(a,n);
  if(e.stage==="debitOffer"){
    if(value!==undefined)pick(g,actor,a.title+" · 移去"+a.meter[0],[
      {label:"移去"+a.debit[1]+"个",priority:1,steps:[step(a,actor,{stage:"debit"})]},omit]);
    return;
  }
  if(e.stage!=="debit"||value===undefined)throw Error("Unaffordable meter debit");
  p.balance=value;announce(g,a,actor,e.stage,0,a.debit[2]);
}

function discardGroup(g:Game,p:Player,ids:readonly number[]){
  if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!p.hand.includes(id)))throw Error("Invalid suit payment");
  for(const card of ids){
    discardOwned(g,p.seat,card,card===ids[0]);
  }
}
export function offerComparison(g:Game,p:Player){
  const a=contrastFor(p.general?.versionKey);
  if(!a||!entitled(g,p,a)||p.balance===undefined||g.turn.seat!==p.seat||g.turn.phase!=="play"||!otherHands(g,p).length)return false;
  const masks=priceSuits(a,p.balance,printed(g,p));
  if(!masks.length)return false;
  enqueueEffects(g,{kind:"resume"});
  pick(g,p.seat,a.title+" · "+a.pay[4],masks.map<Option>(mask=>({
    label:suitBits(mask).map(i=>claimSuits[i]).join(" "),priority:1,steps:[step(a,p.seat,{stage:"pay",mask})]
  })).concat([omit]));
  return true;
}
function compareSuits(g:Game,a:Contrast,p:Player,e:ClaimStep){
  const actor=p.seat,n=p.balance;
  if(!entitled(g,p,a)||g.turn.seat!==actor||g.turn.phase!=="play")return;
  if(n===undefined)throw Error("Unopened payment meter");
  if(e.stage==="pay"){
    const printedSuits=printed(g,p);
    if(!priceSuits(a,n,printedSuits).includes(e.mask)||!otherHands(g,p).length)
      throw Error("Invalid suit price");
    const paid=paymentCards(p.hand,printedSuits,e.mask);
    announce(g,a,actor,e.stage,e.mask,a.pay[5]);
    enqueueEffects(g,step(a,actor,{stage:"targets",paid}));discardGroup(g,p,paid);return;
  }
  if(e.stage==="targets"){
    const targets=otherHands(g,p);
    if(targets.length)pick(g,actor,a.title+" · "+a.inspect[2],targets.map(t=>targetOption(t,
      [step(a,actor,{stage:"inspect",paid:e.paid,target:t.seat})])));
    return;
  }
  if(e.stage==="inspect"||e.stage==="suit"){
    const t=g.players[e.target];
    if(!otherHands(g,p).includes(t))throw Error("Expired suit inspection");
    const suits=printed(g,t),choices=presentSuits(suits);
    if(e.stage==="inspect"){
      announce(g,a,actor,e.stage,e.target);
      pick(g,actor,a.title+" · "+a.inspect[5],choices.map(suit=>({
        label:claimSuits[suit]+" "+paymentCards(t.hand,suits,1<<suit).map(id=>label(g,id)).join("、"),
        priority:1,steps:[step(a,actor,{stage:"suit",paid:e.paid,target:t.seat,suit})]
      })));
      return;
    }
    if(!choices.includes(e.suit))throw Error("Expired inspected suit");
    const ids=paymentCards(t.hand,suits,1<<e.suit),amount=comparePaid(a,e.paid.length,ids.length);
    enqueueEffects(g,step(a,actor,{stage:"creditOffer"}));
    discardGroup(g,t,ids);announce(g,a,actor,e.stage,e.suit,amount?a.when[3]:"");
    if(amount)enqueueEffects(g,atom.damage(actor,t.seat,amount,"normal",false));
    return;
  }
  const meter=reclaimFor(p.general?.versionKey),value=creditMeter(a,n);
  const grant=meter&&entitled(g,p,meter)&&value!==undefined;
  if(e.stage==="creditOffer"){
    if(grant)pick(g,actor,a.title+" · 获得"+a.meter[0],[
      {label:"获得"+a.credit[1]+"个",priority:1,steps:[step(a,actor,{stage:"credit"})]},omit]);
    return;
  }
  if(e.stage!=="credit"||!grant)throw Error("Invalid meter credit");
  p.balance=value;announce(g,a,actor,e.stage,0,a.credit[2]);
}
function delegates(g:Game,p:Player,a:Redirect){
  if(!entitled(g,p,a)||p.role!=="主公"||!roundOpen(p.delegatedRound??0,g.turn.round))return [];
  const live=g.players.filter(t=>t.life==="alive").map(t=>t.seat);
  return factionDelegate(a,p.seat,live,g.players.map(t=>t.general?.faction??""));
}
export function offerDelegate(g:Game,hit:DamageEffect){
  const p=g.players[hit.target],a=redirectFor(p.general?.versionKey);
  if(!a)return false;
  const eligible=delegates(g,p,a);
  if(!eligible.length)return false;
  const options=eligible.map(target=>targetOption(g.players[target],[step(a,p.seat,{stage:"redirect",hit,target})]));
  options.push({label:"放弃",steps:[step(a,p.seat,{stage:"redirect",hit,target:null})]});
  pick(g,p.seat,a.title+" · "+a.select[4],options);return true;
}
function delegateHit(g:Game,a:Redirect,p:Player,e:ClaimStep){
  if(e.stage!=="redirect"||e.hit.target!==p.seat||e.hit.damage<=0)throw Error("Invalid intercepted damage");
  const eligible=delegates(g,p,a);
  if(!eligible.length||e.target!==null&&!eligible.includes(e.target))throw Error("Expired delegation");
  if(e.target!==null)p.delegatedRound=g.turn.round;
  announce(g,a,p.seat,e.stage,e.target===null?0:e.target+1,e.target===null?"":a.resume[2]);
  enqueueEffects(g,suspend.applyDamage({...e.hit,target:e.target??p.seat},"redirect"));
}

const stageOwner:Record<Point["stage"],ClaimProgram["claimKind"]>={
  initial:"reclaim",offer:"reclaim",reclaim:"reclaim",decline:"reclaim",debitOffer:"reclaim",debit:"reclaim",
  pay:"contrast",targets:"contrast",inspect:"contrast",suit:"contrast",creditOffer:"contrast",credit:"contrast",
  redirect:"redirect",
};
export function runClaim(g:Game,e:ClaimStep){
  const a=claimById(e.id),p=g.players[e.actor];
  if(!a||!p||p.general?.versionKey!==a.versionKey||stageOwner[e.stage]!==a.claimKind)
    throw Error("Foreign claim");
  switch(a.claimKind){
    case "reclaim":return claimMaterials(g,a,p,e);
    case "contrast":return compareSuits(g,a,p,e);
    case "redirect":return delegateHit(g,a,p,e);
  }
}
