import {announceSkill,applyDraw,applyFlag,applyHeal,applyGift,applyTake,recoverDiscard} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Action,Game,Option,Phase,Player} from "../model.ts";
import type {GiftAction,GiftClose,GiftProgram,GiftRequest} from "../skill-dsl/gifts.ts";
import {absentNames,exactGift,giftById,giftClose,giftFlag,giftFor,giftKey,giftPhase,giftStart,hasSum,payRanks,refillCount,useCredit} from "../skill-dsl/gift-book.ts";
import {has} from "../abilities/loadout.ts";
import {label,omit,owned,targetOption} from "../abilities/jobs.ts";
import {canGift,canTake} from "../ruleset/permissions.ts";
import {gear,hand,table,trash} from "../movement.ts";
import {emit,pick} from "../zones.ts";
import {publicName,legalActions,sameAction} from "../rules.ts";
import {commit} from "../use.ts";

export type GiftMark={program:number;owner:number;id:number;target:number;turn:number;seq:number};
type Stage=
  {stage:"cards";cards:number[]}|
  {stage:"target";cards:number[];target:number}|
  {stage:"view";target:number}|
  {stage:"gift"|"send";target:number;cards:number[]}|
  {stage:"refill";target:number;cards:number[];yes:boolean}|
  {stage:"obtain";target:number;card:number|null}|
  {stage:"reveal";target:number}|
  {stage:"exact";giver:number;target:number;cards:number[];count:number;seq:number;depth:number}|
  {stage:"return";card:number|null}|
  {stage:"use";actor:number;card:number;action:Action|null};
export type GiftStep={kind:"donate";id:number;owner:number}&Stage;
const step=(a:GiftProgram,owner:number,s:Stage):GiftStep=>({kind:"donate",id:a.id,owner,...s});
function available(g:Game,p:Player,a:GiftProgram){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&p.life==="alive"&&
    p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function announce(p:Player,a:GiftProgram){
  const versionKey=a.versionKey,skillId=a.key.slice(versionKey.length+1);
  return atom.announce(p.seat,a.title,{versionKey,skillId,sourceId:"printed",branchId:a.cue});
}
const recipients=(g:Game,p:Player)=>g.players.filter(t=>p!==t&&t.life==="alive");
const giftable=(g:Game,p:Player)=>owned(p).filter(id=>canGift(g,p.seat,id));
const names=(g:Game,cards:readonly number[])=>cards.map(i=>g.scenario.cards[i].name);
const ranks=(g:Game,cards:readonly number[])=>cards.map(i=>g.scenario.cards[i].rank);
const unique=(ids:readonly number[])=>new Set(ids).size===ids.length;
function deliver(g:Game,p:Player,t:Player,cards:number[],batch=false){
  const pool=giftable(g,p);
  if(p===t||p.life!=="alive"||t.life!=="alive"||!cards.length||!unique(cards)||!cards.every(i=>pool.includes(i)))
    throw Error("Expired gift material");
  applyGift(g,atom.gift(p.seat,t.seat,cards),batch?"batch":"each");
}
export function startingGifts(g:Game){
  for(const p of g.players){
    const a=giftStart(p.general?.versionKey);
    if(!a||!available(g,p,a))continue;
    announceSkill(g,announce(p,a));
    for(const [op] of a.body)if(op==="draw")applyDraw(g,atom.draw(p.seat,p.maxHp));
  }
}

function pool(g:Game,p:Player,a:GiftAction){
  if(a.payment[0]==="rankSum")return giftable(g,p);
  return p.hand.filter(i=>{
    const e=g.scenario.cards[i].effect;
    return canGift(g,p.seat,i)&&(a.payment[0]!=="single"||e.kind==="attack"&&e.aim==="other");
  });
}
function targets(g:Game,p:Player,a:GiftAction){
  return recipients(g,p).filter(t=>!g.turn.flags.includes(giftFlag(a,t.seat)));
}
export function activeGift(g:Game,p:Player){
  const a=giftFor(p.general?.versionKey);
  if(!a||!available(g,p,a)||g.turn.seat!==p.seat||g.turn.phase!=="play"||!targets(g,p,a).length)return;
  const cards=pool(g,p,a);
  if(a.target==="inspectOther"||(a.payment[0]==="rankSum"?hasSum(ranks(g,cards),a.payment[2]):cards.length))return a.key;
}
export function activateGift(g:Game,owner:number,name:string){
  const a=giftKey(name),p=g.players[owner];
  if(!a)return false;
  if(activeGift(g,p)!==name)throw Error("Expired gift action");
  if(a.target==="inspectOther"){
    const choices:Option[]=targets(g,p,a).map(t=>({
      label:publicName(t),target:t.seat,steps:[step(a,owner,{stage:"view",target:t.seat})]}));
    pick(g,owner,a.title+" · 查看手牌",[...choices,omit]);
  }else cardsMenu(g,p,a,[]);
  return true;
}

function cardsMenu(g:Game,p:Player,a:GiftAction,cards:number[]){
  const all=pool(g,p,a);
  if(a.target!=="other"||activeGift(g,p)!==a.key||!unique(cards)||!cards.every(id=>all.includes(id)))
    throw Error("Invalid gift selection");
  const available=all.filter(id=>!cards.includes(id));
  const sum=a.payment[0]==="rankSum";
  const left=sum?a.payment[2]-ranks(g,cards).reduce((v,n)=>v+n,0):1-cards.length;
  if(left<0)throw Error("Excess gift");
  if(left===0){
    const opts=targets(g,p,a).map(t=>targetOption(t,[step(a,p.seat,{stage:"target",cards,target:t.seat})]));
    pick(g,p.seat,a.title+" · 交给",[...opts,omit]);
    return;
  }
  const payable=sum?payRanks(ranks(g,available),left):available.map(()=>true);
  const opts=available.filter((_,j)=>payable[j]).map(card=>({
    label:label(g,card),card,steps:[step(a,p.seat,{stage:"cards",cards:[...cards,card]})]}));
  if(!opts.length)throw Error("Unpayable prefix");
  pick(g,p.seat,a.title+" · "+(sum?"还需 "+left:"杀"),[...opts,omit]);
}
function commitGift(g:Game,p:Player,a:GiftAction,t:Player,cards:number[]){
  if(a.target!=="other"||!targets(g,p,a).includes(t)||activeGift(g,p)!==a.key||!unique(cards)||
    cards.some(id=>!pool(g,p,a).includes(id))||(a.payment[0]==="rankSum"?
    ranks(g,cards).reduce((sum,r)=>sum+r,0)!==a.payment[2]:cards.length!==1))throw Error("Invalid gift payment");
  const flag=giftFlag(a,t.seat);
  applyFlag(g,atom.flag(flag));
  announceSkill(g,announce(p,a));
  deliver(g,p,t,cards,a.delivery==="batch");
  if(a.reward[0]==="heal")applyHeal(g,atom.heal(t.seat,a.reward[2]));
  else{
    const marks=(g.giftMarks??[]).filter(m=>!cards.includes(m.id));
    for(const id of cards)marks.push({program:a.id,owner:p.seat,id,target:t.seat,turn:g.turn.number,seq:g.sequence});
    g.giftMarks=marks;
  }
}

// A liability ends at the first departure from the recipient's hand,
// including a discard, reply or later transfer. Only physical play earns it.
export function followGifts(g:Game){
  // Terminal cleanup can still remove a marked card. available() prevents
  // new rewards after the result has been declared.
  if(!g.giftMarks?.length)return;
  const pending:GiftMark[]=[],rewards:{p:Player;n:number;id:number}[]=[];
  for(const m of g.giftMarks){
    const a=giftById(m.program),p=g.players[m.owner],t=g.players[m.target];
    if(a.trigger!=="activate"||a.reward[0]!=="trackUse"||a.versionKey!==p.general?.versionKey)
      throw Error("Invalid gift tracker");
    const move=g.transfers.find(x=>x.id===m.id&&x.src===hand(m.target));
    const play=g.events.find(e=>e.seq>m.seq&&e.type==="play"&&e.actor===m.target&&e.card===m.id);
    const result=useCredit(!!move,move?.dst===table,!!play,play?.type==="play"&&!play.as,t.hand.includes(m.id));
    if(result==="keep")pending.push(m);
    if(result==="reward"&&available(g,p,a))rewards.push({p,n:a.reward[3][2],id:m.id});
  }
  g.giftMarks=pending;
  for(const {p,n,id} of rewards){
    const start=g.transfers.length;
    applyDraw(g,atom.draw(p.seat,n));
    (g.giftRewards??=[]).push({id,owner:p.seat,start,stop:g.transfers.length});
  }
}
export function expireGifts(g:Game){
  if(g.giftMarks)g.giftMarks=g.giftMarks.filter(m=>m.target!==g.turn.seat||g.turn.number<=m.turn);
}

function inspection(g:Game,p:Player,a:GiftAction,t:Player,cards:number[]){
  if(a.target!=="inspectOther"||t===p||t?.life!=="alive"||!g.turn.flags.includes(a.key)||
     g.turn.phase!=="play"||g.turn.seat!==p.seat)throw Error("Expired inspection");
  const hand=t.hand.slice();
  const mask=absentNames(names(g,p.hand),names(g,hand));
  const eligible=p.hand.filter((id,i)=>mask[i]&&canGift(g,p.seat,id));
  if(!unique(cards)||cards.some(i=>!eligible.includes(i)))throw Error("Gift name mismatch");
  return {hand,eligible};
}
function offered(g:Game,p:Player,a:GiftAction,t:Player,cards:number[]){
  const {eligible,hand}=inspection(g,p,a,t,cards),target=t.seat;
  const options:Option[]=eligible.filter(id=>!cards.includes(id)).map(card=>({
    label:label(g,card),card,steps:[step(a,p.seat,{stage:"gift",target,cards:[...cards,card]})]}));
  const send=(ids:number[])=>step(a,p.seat,{stage:"send",target,cards:ids});
  options.push({label:cards.length?"交给对方 "+cards.length+" 张":"不给牌",steps:[send(cards)]});
  if(cards.length)options.push({label:"放弃赠牌",steps:[send([])]});
  pick(g,p.seat,a.title+" · 对方手牌 "+hand.map(id=>label(g,id)).join(" "),options);
}
function action(g:Game,p:Player,a:GiftAction,e:GiftStep){
  switch(e.stage){
    case "cards":return cardsMenu(g,p,a,e.cards);
    case "target":return commitGift(g,p,a,g.players[e.target],e.cards);
    case "view":{
      const t=g.players[e.target];
      if(a.target!=="inspectOther"||activeGift(g,p)!==a.key||!targets(g,p,a).includes(t))throw Error("Invalid viewer");
      announceSkill(g,announce(p,a));
      applyFlag(g,atom.flag(giftFlag(a,t.seat)));
      return offered(g,p,a,t,[]);
    }
    case "gift":return offered(g,p,a,g.players[e.target],e.cards);
    case "send":{
      const t=g.players[e.target];
      inspection(g,p,a,t,e.cards);
      if(!e.cards.length)return;
      deliver(g,p,t,e.cards,a.delivery==="batch");
      const given=names(g,e.cards),count=refillCount(given,p.hand.length);
      pick(g,p.seat,a.title+" · 补牌",[true,false].map(yes=>({
        label:yes?"摸 "+count+" 张":"放弃",
        steps:[step(a,p.seat,{stage:"refill",target:t.seat,cards:e.cards,yes})]})));
      return;
    }
    case "refill":{
      if(a.reward[0]!=="refill"||!g.turn.flags.includes(a.key)||g.turn.seat!==p.seat||g.turn.phase!=="play")
        throw Error("Expired refill");
      const t=g.players[e.target];
      if(!t||p===t||t.life!=="alive"||!e.cards.length||!unique(e.cards)||!e.cards.every(i=>t.hand.includes(i)))
        throw Error("Invalid refill source");
      g.giftRefill=e.yes;
      const count=refillCount(names(g,e.cards),p.hand.length);
      if(e.yes&&count)applyDraw(g,atom.draw(p.seat,count));
      return;
    }
    default:throw Error("Invalid gift action");
  }
}

function candidate(g:Game,p:Player,t:Player,a:GiftRequest){
  if(t===p||t.life!=="alive"||!owned(t).length)return false;
  if(a.transfer[1]==="target"){
    const giver=giftable(g,t);
    if(!exactGift(a.transfer[3],p.hp,giver.length))return false;
  }
  return true;
}
export function requestGift(g:Game,phase:Phase){
  const p=g.players[g.turn.seat],a=giftPhase(phase,p.general?.versionKey);
  if(!a||!available(g,p,a)||p.hand.length<a.minimum)return;
  const opts:Option[]=[];
  for(const t of g.players){
    if(!candidate(g,p,t,a))continue;
    const target=t.seat;
    if(a.before[0]==="reveal")opts.push(targetOption(t,[step(a,p.seat,{stage:"reveal",target})]));
    else for(const card of [...(t.hand.length?[null]:[]),...Object.values(t.equipment)]){
      if(canTake(g,p.seat,target,true,card))opts.push(targetOption(t,[step(a,p.seat,{stage:"obtain",target,card})],
        1,(t.general?.name??target+1)+" · "+(card===null?"手牌":label(g,card))));
    }
  }
  if(opts.length)pick(g,p.seat,a.title,[...opts,omit]);
}
function exchange(g:Game,p:Player,a:GiftRequest,e:Extract<GiftStep,{stage:"exact"}>){
  const {cards,seq,giver,target,depth,count}=e,t=g.players[giver],r=g.players[target];
  const pool=giftable(g,t);
  if(g.sequence!==seq||g.stack.length!==depth||t.life!=="alive"||r.life!=="alive"||
     giver===target||p.seat!==(a.transfer[1]==="owner"?giver:target)||
     count!==exactGift(a.transfer[3],p.hp,pool.length)||cards.length>count||
     !unique(cards)||!cards.every(id=>pool.includes(id)))throw Error("Expired transfer");
  if(cards.length===count)return deliver(g,t,r,cards);
  pick(g,giver,a.title+" · 交给"+r.general?.name+" ("+(cards.length+1)+"/"+count+")",
    pool.filter(id=>!cards.includes(id)).map(card=>({
      label:label(g,card),card,steps:[{...e,cards:[...cards,card]}]})));
}
function respond(g:Game,p:Player,a:GiftRequest,e:GiftStep){
  if(g.turn.seat!==p.seat||g.turn.phase!==a.phase||g.turn.skipped.includes(a.phase))throw Error("Expired phase");
  if(e.stage==="exact")return exchange(g,p,a,e);
  if(e.stage!=="obtain"&&e.stage!=="reveal")throw Error("Missing transfer stage");
  const latest=g.events.at(-1),actor=p.seat,target=e.target,t=g.players[target];
  if(latest?.type!=="phase"||latest.phase!==a.phase||latest.actor!==actor||latest.seq!==g.sequence||
     latest.turn!==g.turn.number||e.stage!==a.before[0]||p.hand.length<a.minimum||!candidate(g,p,t,a))
    throw Error("Expired request");
  if(e.stage==="obtain"){
    const {card}=e;
    if(!(card===null?t.hand.length:Object.values(t.equipment).includes(card))||
       !applyTake(g,atom.take(actor,target,card,true),announce(p,a)))
      throw Error("Unauthorized hidden card");
  }else{
    announceSkill(g,announce(p,a));
    for(const card of p.hand)emit(g,{type:"reveal",actor,card});
  }
  const [from,to]=a.transfer[1]==="owner"?[p,t]:[t,p];
  const count=exactGift(a.transfer[3],p.hp,giftable(g,from).length);
  if(count)exchange(g,p,a,{kind:"donate",id:a.id,owner:actor,stage:"exact",giver:from.seat,
    target:to.seat,cards:[],count,seq:g.sequence,depth:g.stack.length});
}

// Record the discard reason exactly at the event site after its physical
// move. A response, recast or broken item in the discard pile is insufficient.
export function recordDiscard(g:Game,actor:number,card:number){
  if(actor!==g.turn.seat||!g.discardPile.includes(card)||!g.scenario.identity||
     !g.players.some(p=>giftClose(p.general?.versionKey)))return;
  const move=g.transfers.findLast(m=>m.id===card);
  if(!move||move.bottom||move.dst!==trash||move.src!==hand(actor)&&move.src!==gear(actor))return;
  const prev=g.returnHistory?.turn===g.turn.number?g.returnHistory.cards:[];
  if(!prev.includes(card))g.returnHistory={turn:g.turn.number,cards:[...prev,card]};
}
function returning(g:Game){
  if(g.prompt||g.turn.phase!=="end"||g.turn.skipped.includes("end")||
    g.players[g.turn.seat].life!=="alive"||g.returnHistory?.turn!==g.turn.number)return [];
  return g.returnHistory.cards.filter(id=>g.discardPile.includes(id));
}
export function returnGifts(g:Game){
  const cards=returning(g);
  if(!cards.length)return;
  for(const p of g.players){
    const a=giftClose(p.general?.versionKey);
    if(!a||!available(g,p,a))continue;
    const opts:Option[]=cards.map(card=>({label:label(g,card),card,steps:[step(a,p.seat,{stage:"return",card})]}));
    opts.push({label:"放弃",steps:[step(a,p.seat,{stage:"return",card:null})]});
    pick(g,p.seat,a.title+" · 归还弃牌",opts);
    return;
  }
}
function uses(g:Game,actor:number,card:number){
  if(g.turn.seat!==actor||!g.players[actor].hand.includes(card))return [];
  const actions=legalActions({...g,turn:{...g.turn,attacks:0},prompt:{kind:"play",actor}});
  return actions.filter(x=>x.type==="play"&&x.card===card&&!x.as&&!x.materials&&!x.via);
}
function resume(g:Game,p:Player,a:GiftClose,e:GiftStep){
  const actor=g.turn.seat;
  if(g.turn.phase!=="end"||g.turn.skipped.includes("end")||g.players[actor].life!=="alive")throw Error("Expired return");
  if(e.stage==="return"){
    const card=e.card;
    if(card===null)return;
    if(!returning(g).includes(card))throw Error("Invalid discard source");
    recoverDiscard(g,actor,card,"required");
    announceSkill(g,announce(p,a));
    const use=(action:Action|null)=>step(a,p.seat,{stage:"use",actor,card,action});
    const opts:Option[]=uses(g,actor,card).map(action=>({
      label:action.type==="play"?[label(g,action.card),action.target,action.extra].join(" "):"",steps:[use(action)]}));
    pick(g,actor,a.title+" · 立即使用",[...opts,{label:"放弃",steps:[use(null)]}]);
    return;
  }
  if(e.stage!=="use"||e.actor!==actor)throw Error("Expired use");
  if(!e.action)return;
  const value={...e.action,at:g.revision};
  const x=uses(g,actor,e.card).find(a=>sameAction(a,value));
  if(x?.type!=="play")throw Error("Illegal returned card");
  g.returnedPlay=[x.card,...x.target===null?[]:[x.target,...x.extra??[]]];
  commit(g,{actor,card:x.card,target:x.target,extra:x.extra},false,actor,false);
}
export function runGift(g:Game,e:GiftStep){
  const a=giftById(e.id),p=g.players[e.owner];
  if(!available(g,p,a))throw Error("Expired gift program");
  switch(a.trigger){
    case "activate":return action(g,p,a,e);
    case "phase":return respond(g,p,a,e);
    case "close":return resume(g,p,a,e);
    default:throw Error("Invalid gift continuation");
  }
}
