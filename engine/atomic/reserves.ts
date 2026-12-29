import {deliverOwned} from "./materials.ts";
import {announceSkill,applyDraw,applyFlag,debitOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import type {DamageEffect,Game,Option,Phase,Player,Use} from "../model.ts";
import {useTimings} from "../model.ts";
import {reserveFor,reserveById,balance,ranked,privateView,escrowWindow,credit,departed,canAlternate} from "../skill-dsl/reserve-book.ts";
import type {Alternation,Balance,Escrow,Named,Ranking,ReserveProgram} from "../skill-dsl/reserves.ts";
import {canGift,canTake} from "../ruleset/permissions.ts";
import {attached,delay,gear,hand,move,receive,stored,table} from "../movement.ts";
import {has} from "../abilities/loadout.ts";
import {cost,payment} from "../abilities/payment.ts";
import {deposit} from "../abilities/deposits.ts";
import {label,omit,owned,targetOption} from "../abilities/jobs.ts";
import {def,detach,emit,pick} from "../zones.ts";
import {publicName} from "../rules.ts";

export type RecordName={actor:number;name:string;card:number};
export type Pledge={card:number;receiver:number;turn:number;lost:boolean};
export type ReserveStock={id:number;owner:number;holder:number;cards:readonly number[]};
type Stage=
  |{stage:"name";name?:string}|{stage:"seal";name:string;card?:number}
  |{stage:"cut";use:Use;start:number;card:number;accept:boolean}
  |{stage:"price";prefix:number[];card?:number;done?:boolean;pass?:boolean}
  |{stage:"consent"|"inspect"|"collect";hit:DamageEffect}
  |{stage:"reply";hit:DamageEffect;prevent:boolean}
  |{stage:"claim";hit:DamageEffect;card:number}
  |{stage:"plan"|"close"}|{stage:"death";target:number;credit:number}
  |{stage:"rank"|"post"|"offer"|"show";target:number}|{stage:"fill";target:number;victim:number}
  |{stage:"send"|"return";target:number;card:number}
  |({stage:"retain"}&Pledge);
export type ReserveStep={kind:"reserve";actor:number;id:number}&Stage;
const step=(a:ReserveProgram,actor:number,x:Stage):ReserveStep=>({kind:"reserve",actor,id:a.id,...x});
function ready(g:Game,p:Player,a:ReserveProgram){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&p.life==="alive"&&p.general?.versionKey===a.versionKey&&
    p.withheld!==a.title&&has(p,a.key);
}
function announce(g:Game,actor:number,a:ReserveProgram,index:number,manual=true){
  if(!ready(g,g.players[actor],a)||!a.cues[index]||manual&&g.reserveNotice!==undefined)
    throw Error("Invalid reserve announcement");
  const {versionKey,key,title}=a;
  announceSkill(g,atom.announce(actor,title,{versionKey,skillId:key.slice(versionKey.length+1),sourceId:"printed",branchId:a.cues[index]}));
  if(manual)g.reserveNotice=g.sequence;
}
function option(e:ReserveStep,label:string,priority=1,card?:number):Option{
  return {label,priority,...(card==null?{}:{card}),steps:[e]};
}
function names(g:Game,p:Player,a:Named){
  const e=g.stack.at(-1);
  if(!ready(g,p,a)||g.turn.seat!==p.seat||g.turn.phase!=="end"||e?.kind!=="phaseBody"||e.phase!=="end"||
     e.reserveDone||!owned(p).length)return [];
  const recorded=new Set(g.hiddenNames?.filter(t=>t.actor===p.seat&&p.fields?.includes(t.card)).map(t=>t.name));
  return [...new Set(g.scenario.cards.filter(c=>c.family&&c.family!=="装备"&&!recorded.has(c.name)).map(c=>c.name))];
}
export function offerRecord(g:Game){
  const actor=g.turn.seat,p=g.players[actor],a=reserveFor("closing",p.general?.versionKey);
  if(!a)return;
  const choices=names(g,p,a);
  if(choices.length)pick(g,actor,a.title+" · 记录牌名",[
    ...choices.map(name=>option(step(a,actor,{stage:"name",name}),name,name===a.priority?4:1)),
    option(step(a,actor,{stage:"name"}),"放弃",0)]);
}
function matchRecord(g:Game,p:Player,a:Named,u:Use,start:number){
  const frame=g.stack[start];
  if(!ready(g,p,a)||g.turn.seat===p.seat||u.actor===p.seat||frame?.kind!=="time"||
    frame.point!==useTimings[11]||frame.use!==u)return;
  const face=def(g,u);
  return g.hiddenNames?.find(t=>t.actor===p.seat&&p.fields?.includes(t.card)&&t.name===face.name);
}
export function onCommit(g:Game,use:Use,start:number){
  if(g.prompt||!g.hiddenNames?.length)return;
  for(const p of g.players){
    const a=reserveFor("closing",p.general?.versionKey);
    if(!a)continue;
    const r=matchRecord(g,p,a,use,start);
    if(!r)continue;
    const go=(accept:boolean)=>step(a,p.seat,{stage:"cut",use,start,card:r.card,accept});
    pick(g,p.seat,a.title+" · 移去伏兵",[option(go(true),"令此牌无效",3),option(go(false),"放弃",0)]);
    return;
  }
}
// The last timing marks the bottom of precisely this use. Keep payment,
// cleanup and any outer frame, even if a virtual name or card is reused.
function cancelTargets(g:Game,u:Use,start:number){
  g.stack=g.stack.filter((s,i)=>{
    if(i<=start||s.kind!=="time"&&s.kind!=="target"&&!(s.kind==="staged"&&s.stage==="aim"))return true;
    if(s.use.actor!==u.actor||s.use.card!==u.card)return true;
    return s.kind==="time"&&(s.point===useTimings[0]||s.point===useTimings[1]);
  });
}
function recordChoice(g:Game,p:Player,a:Named,e:ReserveStep){
  const actor=p.seat;
  if(e.stage==="cut"){
    if(matchRecord(g,p,a,e.use,e.start)?.card!==e.card)throw Error("Expired record");
    if(!e.accept)return;
    cancelTargets(g,e.use,e.start);
    g.hiddenNames=g.hiddenNames!.filter(t=>t.card!==e.card);
    debitOwned(g,p.seat,e.card);
    announce(g,actor,a,1);
    emit(g,{type:"cancel",actor:e.use.actor,card:e.use.card,as:e.use.as});
    applyDraw(g,atom.draw(p.seat,a.consume[3]));
    return;
  }
  const frame=g.stack.at(-1),legal=names(g,p,a);
  if(frame?.kind!=="phaseBody"||!legal.length||e.stage!=="name"&&e.stage!=="seal"||
     e.name!==undefined&&!legal.includes(e.name))throw Error("Expired name selection");
  if(e.stage==="name"&&e.name!==undefined){
    const name=e.name;
    pick(g,actor,a.title+" · 扣置一张牌",[
      ...owned(p).map(card=>option(step(a,actor,{stage:"seal",name,card}),label(g,card),1,card)),
      option(step(a,actor,{stage:"seal",name}),"放弃",0)]);
    return;
  }
  g.stack[g.stack.length-1]={...frame,reserveDone:true};
  if(e.stage==="seal"&&e.card!==undefined){
    if(!owned(p).includes(e.card))throw Error("Invalid record material");
    deposit(g,p,p,e.card);
    g.hiddenNames=[...g.hiddenNames??[],{actor,name:e.name,card:e.card}];
    announce(g,actor,a,0);
  }
}

function paymentPlan(g:Game,p:Player,a:Balance){
  const e=g.stack.at(-1);
  if(!ready(g,p,a)||e?.kind!=="afterDamage"||e.reaction||e.reserveDone||e.actor!==p.seat||
    e.amount<=0||e.source==null||g.players[e.source]?.life!=="alive")return;
  const cards=p.hand.filter(id=>canTake(g,p.seat,p.seat,false,id));
  const b=balance(a,p.hand.length,g.players[e.source].hand.length,cards.length);
  if(b)return {...b,cards:b.draw?[]:cards,source:e.source};
}
export function offerBalance(g:Game){
  const e=g.stack.at(-1);
  if(e?.kind!=="afterDamage")return;
  const p=g.players[e.actor],a=reserveFor("afterDamage",p.general?.versionKey);
  if(a&&paymentPlan(g,p,a))selectPrice(g,p,a,{stage:"price",prefix:[]});
}
function selectPrice(g:Game,p:Player,a:Balance,e:Extract<Stage,{stage:"price"}>){
  const frame=g.stack.at(-1),b=paymentPlan(g,p,a),actor=p.seat;
  const cards=e.card===undefined?e.prefix:[...e.prefix,e.card];
  if(!b||frame?.kind!=="afterDamage"||cards.some(c=>!b.cards.includes(c))||cards.length!==new Set(cards).size)
    throw Error("Expired payment");
  if(e.done||cards.length&&cards.length===b.cards.length){
    g.stack[g.stack.length-1]={...frame,reserveDone:true};
    if(e.pass)return;
    if(cards.length<b.min)throw Error("Incomplete price");
    announce(g,actor,a,b.draw?0:1);
    if(b.draw)applyDraw(g,atom.draw(p.seat,b.draw));
    else{
      g.stack.push(atom.damage(actor,b.source,a.more[6],"normal",false));
      payment(g,cost(actor,a.title,cards));
    }
    return;
  }
  const next={stage:"price" as const,prefix:cards};
  const choices=b.cards.filter(id=>!cards.includes(id)).map(card=>
    option(step(a,actor,{...next,card}),label(g,card),1,card));
  if(cards.length>=b.min)choices.push(option(step(a,actor,{...next,done:true}),b.draw?"摸牌":"确认",2));
  choices.push(option(step(a,actor,{...next,done:true,pass:true}),"放弃",0));
  pick(g,actor,a.title+(b.draw?" · 补牌":" · 弃置至少"+b.min+"张手牌"),choices);
}

function sourceWindow(g:Game,actor:number,source:number|null,amount:number){
  return source!==null&&source!==actor&&amount>0&&g.players[source]?.life==="alive";
}
function preview(g:Game,viewer:number,owner:number,source:number,accepted:boolean){
  if(!privateView(owner,viewer,accepted))throw Error("Private inspection denied");
  return g.players[source].hand.map(id=>label(g,id)).join("、");
}
export function offerPrevention(g:Game,hit:DamageEffect){
  const actor=hit.target,p=g.players[actor],a=reserveFor("beforeHit",p.general?.versionKey);
  if(!a||!ready(g,p,a)||!sourceWindow(g,actor,hit.source,hit.damage))return false;
  pick(g,actor,a.title,[
    option(step(a,actor,{stage:"consent",hit}),"令伤害来源选择",2),
    {label:"放弃",steps:[{kind:"applyDamage",hit,after:"prevent"}]}]);
  return true;
}

function posting(g:Game,p:Player,a:Escrow){
  return ready(g,p,a)&&g.turn.seat===p.seat&&g.turn.phase==="play"&&!g.reserveStock&&!g.turn.flags.includes(a.key)?
    owned(p).filter(i=>g.scenario.cards[i].suit===a.put[4]):[];
}
export function postAtPlay(g:Game,phase:Phase){
  if(phase!=="play")return;
  const p=g.players[g.turn.seat],a=reserveFor("playStart",p.general?.versionKey);
  if(a&&posting(g,p,a).length)g.stack.push(step(a,p.seat,{stage:"plan"}));
}
function postAll(g:Game,p:Player,a:Escrow,t:Player){
  const cards=posting(g,p,a);
  if(!cards.length||p===t||t.life!=="alive")throw Error("Invalid public deposit");
  applyFlag(g,atom.flag(a.key));
  g.reserveStock={id:a.id,owner:p.seat,holder:t.seat,cards};
  announce(g,p.seat,a,0);
  for(const id of cards){
    move(g,id,detach(g,p,id,id===cards[0]),table);
    move(g,id,table,attached(t.seat));
    t.escrow=[...t.escrow??[],id];
    emit(g,{type:"reveal",actor:t.seat,card:id});
  }
}
export function onSlashDamage(g:Game,hit:DamageEffect,amount:number){
  if(!hit.slash||hit.source==null||amount<=0)return;
  for(const p of g.players){
    const a=reserveFor("playStart",p.general?.versionKey);
    if(a)g.stack.push(step(a,p.seat,{stage:"collect",hit}));
  }
}
function claimable(g:Game,a:Escrow,hit:DamageEffect){
  const b=g.reserveStock;
  if(!b||b.id!==a.id||hit.source==null||!ready(g,g.players[b.owner],a)||
     !escrowWindow(b.holder,hit.target,!!hit.slash,hit.damage,g.players[b.holder].life==="alive"&&g.players[hit.source].life==="alive"))return [];
  return b.cards.filter(i=>g.players[b.holder].escrow?.includes(i));
}
function release(g:Game,t:Player,p:Player,id:number){
  if(!t.escrow?.includes(id))throw Error("Missing public deposit");
  t.escrow=t.escrow.filter(c=>c!==id);
  move(g,id,attached(t.seat),table);
  receive(g,p,id,table);
}
export function returnOnDeath(g:Game,t:Player){
  if(t.life!=="dead")return;
  if(g.hiddenNames?.some(r=>r.actor===t.seat))g.hiddenNames=g.hiddenNames.filter(r=>r.actor!==t.seat);
  const b=g.reserveStock;
  if(!b||b.holder!==t.seat)return;
  delete g.reserveStock;
  const a=reserveById(b.id);
  if(a.trigger!=="playStart"||!ready(g,g.players[b.owner],a))return;
  const cards=b.cards.filter(i=>t.escrow?.includes(i));
  if(!cards.length)return;
  announce(g,b.owner,a,2,false);
  for(const id of cards)release(g,t,g.players[b.owner],id);
}
function claimOne(g:Game,p:Player,a:Escrow,hit:DamageEffect,card:number){
  const b=g.reserveStock;
  if(!b||p.seat!==b.owner||hit.source==null||!claimable(g,a,hit).includes(card))throw Error("Invalid deposit claim");
  const cards=b.cards.filter(i=>i!==card);
  if(cards.length)g.reserveStock={...b,cards};
  else delete g.reserveStock;
  announce(g,b.owner,a,1);
  release(g,g.players[b.holder],g.players[hit.source],card);
}

function ranking(g:Game,actor:number,select:Ranking){
  return ranked(select,actor,g.players.map(t=>t.life==="alive"?t.hand.length:-1));
}
export function onTargeted(g:Game,u:Use,t:Player){
  const a=reserveFor("targeted",t.general?.versionKey);
  if(!a||u.advised||u.actor===t.seat||!ready(g,t,a))return false;
  const list=ranking(g,t.seat,a.select);
  if(!list.length)return false;
  g.stack.push({kind:"target",use:{...u,advised:true}});
  pick(g,t.seat,a.title,[...list.map(target=>({target,label:publicName(g.players[target]),
    steps:[step(a,t.seat,{stage:"rank",target})]})),omit]);
  return true;
}
const materials=(g:Game,p:Player)=>owned(p).filter(c=>canGift(g,p.seat,c));
function sendTargets(g:Game,p:Player,a:Alternation){
  return ready(g,p,a)&&p.seat===g.turn.seat&&g.turn.phase==="play"&&canAlternate(!!p.yin,true,g.turn.flags.includes(a.key))?
    ranking(g,p.seat,a.select).filter(i=>i!==p.seat):[];
}
export function alternateActive(g:Game,p:Player){
  const a=reserveFor("alternate",p.general?.versionKey);
  return a&&sendTargets(g,p,a).length&&materials(g,p).length?[a.key]:[];
}
export function alternateMenu(g:Game,actor:number,name:string){
  const p=g.players[actor],a=reserveFor("alternate",p.general?.versionKey);
  if(!a||name!==a.key)return false;
  const opts=sendTargets(g,p,a).flatMap(target=>materials(g,p).map(card=>({
    target,card,label:label(g,card)+" → "+publicName(g.players[target]),steps:[step(a,actor,{stage:"send",target,card})]})));
  if(!opts.length)throw Error("Expired alternate action");
  pick(g,actor,a.title+" · 阳",[...opts,omit]);
  return true;
}
export function creditHit(g:Game,e:DamageEffect,t:Player){
  if(e.source==null||t.hp>0||!e.reserveCredit)return;
  const a=reserveFor("alternate",g.players[e.source].general?.versionKey);
  if(a&&a.id===e.reserveCredit)g.stack.push(step(a,e.source,{stage:"death",target:t.seat,credit:e.reserveCredit}));
}
function canReturn(g:Game,p:Player,a:Alternation,source:number,amount:number){
  return ready(g,p,a)&&canAlternate(!!p.yin,false,false)&&sourceWindow(g,p.seat,source,amount)&&materials(g,p).length>0;
}
export function alternateDamage(g:Game,p:Player,source:number|null,amount:number){
  const a=reserveFor("alternate",p.general?.versionKey);
  if(source!==null&&a&&canReturn(g,p,a,source,amount))g.stack.push(step(a,p.seat,{stage:"offer",target:source}));
}
export function watchPossession(g:Game,id:number,src:number,dst:number){
  for(const p of g.players){
    if(!p.pledges?.length)continue;
    p.pledges=p.pledges.map(r=>{
      if(r.card!==id||r.lost)return r;
      const own=[hand(r.receiver),gear(r.receiver),delay(r.receiver),stored(r.receiver),attached(r.receiver)];
      return departed(r.lost,own.includes(src),src===table,own.includes(dst),dst===table)?{...r,lost:true}:r;
    });
  }
}
export function atTurnClose(g:Game){
  for(const p of g.players){
    const a=reserveFor("alternate",p.general?.versionKey);
    if(a)g.stack.push(step(a,p.seat,{stage:"close"}));
  }
}

export function runReserve(g:Game,e:ReserveStep){
  if(g.result||g.draft)return;
  const {actor,stage}=e,p=g.players[actor],a=reserveById(e.id);
  if(a.trigger==="closing")return recordChoice(g,p,a,e);
  if(a.trigger==="afterDamage"&&stage==="price")return selectPrice(g,p,a,e);
  if(a.trigger==="beforeHit"&&(stage==="consent"||stage==="reply"||stage==="inspect")){
    const {hit}=e,source=hit.source;
    if(hit.target!==actor||!ready(g,p,a)||source===null||!sourceWindow(g,actor,source,hit.damage))
      throw Error("Expired prevention");
    if(stage==="consent"){
      pick(g,source,a.title+" · 选择",a.prompt.map((label,i)=>({
        label,steps:[step(a,actor,{stage:"reply",hit,prevent:i===1})]})));
    }else if(stage==="reply"&&!e.prevent){
      pick(g,actor,a.title+" · 查看手牌",[{label:preview(g,actor,p.seat,source,true)||"没有手牌",
        steps:[step(a,actor,{stage:"inspect",hit})]}]);
    }else if(stage==="reply"){
      announce(g,actor,a,1);
      const flag=a.prevent[4]+source;
      if(!g.turn.flags.includes(flag))applyFlag(g,atom.flag(flag));
    }else{
      g.stack.push({kind:"applyDamage",hit,after:"prevent"});
      announce(g,actor,a,0);
      const t=g.players[source];
      deliverOwned(g,source,actor,"handCards",t.hand.filter(i=>g.scenario.cards[i].suit===a.inspect[2]));
    }
    return;
  }
  if(a.trigger==="playStart"){
    if(stage==="plan"){
      if(!posting(g,p,a).length)return;
      const opts=g.players.filter(t=>t.seat!==actor&&t.life==="alive").map(t=>
        targetOption(t,[step(a,actor,{stage:"post",target:t.seat})]));
      if(opts.length)pick(g,actor,a.title+" · 选择其他角色",[...opts,omit]);
      return;
    }
    if(stage==="post")return postAll(g,p,a,g.players[e.target]);
    if(stage==="collect"){
      const {hit}=e;
      const opts=claimable(g,a,hit).map(card=>({card,label:label(g,card),priority:1,steps:[step(a,actor,{stage:"claim",hit,card})]}));
      if(opts.length)pick(g,hit.source!,a.title+" · "+a.prompt,[...opts,omit]);
      return;
    }
    if(stage==="claim")return claimOne(g,p,a,e.hit,e.card);
  }
  if(a.trigger==="targeted"&&stage==="rank"){
    if(!ranking(g,actor,a.select).includes(e.target))throw Error("Invalid hand ranking");
    announce(g,actor,a,0);
    g.stack.push(atom.draw(e.target,a.give[1]));
    return;
  }
  if(a.trigger!=="alternate")throw Error("Invalid reserve continuation");
  if(stage==="close"){
    const due=p.pledges?.filter(r=>r.turn===g.turn.number)??[];
    delete p.pledges;
    for(const r of due.reverse())g.stack.push(step(a,actor,{stage:"retain",...r}));
    return;
  }
  if(!ready(g,p,a))return;
  switch(stage){
    case "send":
      if(!materials(g,p).includes(e.card)||!sendTargets(g,p,a).includes(e.target))throw Error("Expired first gift");
      p.yin=true;
      applyFlag(g,atom.flag(a.key));
      announce(g,actor,a,0);
      g.stack.push({...atom.damage(actor,e.target,a.give[3],"normal",false),reserveCredit:a.id},atom.gift(actor,e.target,[e.card]));
      break;
    case "death":{
      if(!credit(a.id,e.credit,g.players[e.target].life==="dead"))break;
      const opts=g.players.filter(t=>t.life==="alive"&&t.hand.length<a.onDeath[2])
        .map(t=>({target:t.seat,label:publicName(t),steps:[step(a,actor,{stage:"fill",target:t.seat,victim:e.target})]}));
      if(opts.length)pick(g,actor,a.title+" · 赏功",[...opts,omit]);
      break;
    }
    case "fill":{
      const n=a.onDeath[2]-g.players[e.target].hand.length;
      if(n<=0||g.players[e.target].life!=="alive")throw Error("Expired fill");
      announce(g,actor,a,1);g.stack.push(atom.draw(e.target,n));
      break;
    }
    case "offer":
      if(canReturn(g,p,a,e.target,1))pick(g,actor,a.title+" · 阴",[
        {label:"查看并赠牌",steps:[step(a,actor,{stage:"show",target:e.target})]},omit]);
      break;
    case "show":{
      const target=e.target;
      if(!canReturn(g,p,a,target,1))throw Error("Expired inspection");
      const opts=materials(g,p).map(card=>({card,label:label(g,card),steps:[step(a,actor,{stage:"return",target,card})]}));
      pick(g,actor,a.title+" · 阴 · 对方手牌 "+preview(g,actor,p.seat,target,true),opts);
      break;
    }
    case "return":
      if(!canReturn(g,p,a,e.target,1)||!materials(g,p).includes(e.card))throw Error("Expired return gift");
      p.yin=false;
      announce(g,actor,a,2);
      p.pledges=[...p.pledges??[],{card:e.card,receiver:e.target,turn:g.turn.number,lost:false}];
      g.stack.push(atom.gift(actor,e.target,[e.card]));
      break;
    case "retain":
      if(!e.lost&&e.turn===g.turn.number&&g.players[e.receiver].life==="alive"&&
        owned(g.players[e.receiver]).includes(e.card)&&p.hand.length<a.delayed[4]){
        announce(g,actor,a,3,false);
        g.stack.push(atom.draw(actor,a.delayed[4]-p.hand.length));
      }
      break;
    default:throw Error("Invalid alternate continuation");
  }
}
