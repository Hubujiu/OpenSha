import {committedCosts} from "./use-history.ts";
import {namedUse} from "./reserve-check.ts";
import {grantedRank} from "./staged-check.ts";
import {lossRule} from "./gift-phase.ts";
import {catalog} from "../generated.ts";
import type {Command,Frame} from "../kernel.ts";
import type {Effect} from "../model.ts";
import type {SetAction} from "../skill-dsl/sets.ts";
import {cardTag,rankMultiple,setAllowed,setPools,visible} from "../intent.ts";
import {exchangeFor,rankFor,rankRelation,searchNumber,selectedOrder,setAction,setById,setMenu} from "../skill-dsl/set-book.ts";

type Receipt={id:number;stage:"select"|"offer"|"return";owner:number;count:number;cards:number[];targets:number[]};
export function setReceipt(first:Effect|undefined):Receipt|undefined{
  if(first?.kind==="setStep")return {id:first.id,stage:"select",owner:first.actor,count:0,cards:first.cards,targets:first.targets};
  if(first?.kind==="drawExchange")return {id:first.id,stage:"offer",owner:first.owner,count:0,cards:[],targets:[]};
  if(first?.kind==="payment"&&first.returnId!==undefined)return {
    id:first.returnId,stage:"return",owner:first.actor,count:first.count,cards:first.cards.slice(0,-1),targets:[]};
}
const eq=(xs:readonly number[],ys:readonly number[])=>xs.length===ys.length&&xs.every((x,i)=>x===ys[i]);
const hand=(i:number)=>3+4*i;
export function neutral(s:Frame,t:Frame){
  return !t.transfers.length&&t.turn===s.turn&&t.phase===s.phase&&t.actor===s.actor&&
    t.flags.length===s.flags.length&&t.flags.every((f,i)=>f===s.flags[i])&&s.people.every((p,i)=>{
      const q=t.people[i];return !q.changes.length&&!q.edits.length&&q.hp===p.hp&&q.life===p.life&&q.cap===p.cap&&
        eq(q.fields,p.fields)&&eq(q.hand,p.hand)&&eq(q.equipment,p.equipment)&&eq(q.storage,p.storage)&&eq(q.delays,p.delays);
    });
}
export function selection(s:Frame,a:SetAction,w:Receipt){
  if(w.stage!=="select"||s.actor!==w.owner||w.count!==0||s.prompt!==2||!setAllowed(s,a))return;
  const p=s.people[s.actor],{pool,seats}=setPools(s,a);
  const m=setMenu(a,p.cap-p.hp,pool,seats,w);
  return m&&m.count===s.count?m:undefined;
}
function paid(s:Frame,t:Frame,ids:readonly number[],actor:number,dst:number){
  const moves=t.transfers.filter(m=>m.src!==hand(actor)+3);
  return ids.every((id,i)=>{
    const x=moves[i];
    return x?.id===id&&x.src===hand(actor)+Number(!s.people[actor].hand.includes(id))&&x.dst===dst&&!x.bottom;
  });
}
function settles(s:Frame,t:Frame,w:Receipt,a:SetAction){
  const {owner,cards,targets}=w,order=selectedOrder(s.people.length,owner,targets);
  const charged=(color:string)=>cards.some(id=>(catalog[id][2]%2===0)===(color==="black"));
  const advanced=t.turn!==s.turn;
  if(a.once){
    if(!advanced&&!t.flags.includes(a.key))return false;
    if(advanced){
      // A lethal colour price follows the selected heals. The payer need not be a target.
      const q=t.people[owner],loss=q.changes[q.changes.length-2];
      const selfDamage=targets.includes(owner)&&a.body.some(op=>op[0]==="each"&&op[1]==="damage");
      const lethalPrice=a.body.some(op=>op[0]==="priceColor"&&charged(op[1])&&
        loss?.kind===1&&loss.amount===op[3]&&q.changes[q.changes.length-1]?.kind===4);
      if(t.turn<s.turn||q.life!==2||!(selfDamage||lethalPrice))return false;
    }
  }
  if(!paid(s,t,cards,owner,1))return false;
  for(const op of a.body){
    if(op[0]==="searchRank"){
      const rank=searchNumber(cards.map(id=>catalog[id][3]),op[1]),found=s.draw.filter(i=>catalog[i][3]===rank);
      const gained=t.transfers.filter(m=>m.dst===hand(owner)).map(m=>m.id);
      if(!found.length)return !gained.length&&eq(s.draw,t.draw);
      return gained.length===1&&found.includes(gained[0])&&eq(t.draw,s.draw.filter(i=>i!==gained[0]));
    }
    if(op[0]==="resetEach"&&!order.every(i=>op[1].every(k=>{
      const q=t.people[i],first=q.edits[0];
      return k==="faceUp"?!q.status.faceDown:!q.status.linked&&first?.kind===1&&first.value===1;
    })))return false;
    if(op[0]==="each"&&op[1]==="draw"){
      const extent=s.book.some(r=>r.point==="获得牌后")?1:s.draw.length+s.discard.length;
      const draws=order.flatMap(i=>Array(op[2]).fill(hand(i))).slice(0,Math.min(extent,s.draw.length+s.discard.length));
      if(!eq(draws,t.transfers.filter(m=>m.src===0).slice(0,draws.length).map(m=>m.dst)))return false;
    }
    if(op[0]==="each"&&op[1]==="heal"&&(advanced||t.prompt===3)){
      if(!order.every(i=>t.people[i].changes.some(d=>d.kind===2&&d.amount===Math.min(op[2],s.people[i].cap-s.people[i].hp))))return false;
    }
    if(op[0]==="priceColor"&&(advanced||t.prompt===3)){
      if(charged(op[1])!==t.people[owner].changes.some(d=>d.kind===1&&d.amount===op[3]))return false;
    }
  }
  return true;
}
function remaining(s:Frame,w:Receipt){
  const p=s.people[w.owner],a=setById(w.id);
  if(!p||a?.form!=="close"||w.stage!=="return"||p.general!==a.versionKey||p.life!==0||s.phase!==5||
    s.actor!==w.owner||w.owner===s.owner||s.prompt!==2||w.targets.length||!s.flags.includes(a.key)||
    w.count<=w.cards.length||new Set(w.cards).size!==w.cards.length)return;
  const pool=a.body[2][1]==="owned"?[...p.hand,...p.equipment]:p.hand;
  if(w.count>pool.length||!w.cards.every(id=>pool.includes(id))||s.count!==pool.length-w.cards.length)return;
  return pool.filter(id=>!w.cards.includes(id));
}
function offer(s:Frame,w:Receipt){
  const a=setById(w.id),p=s.people[w.owner],q=s.people[s.owner];
  return !!p&&!!q&&a?.form==="close"&&p.general===a.versionKey&&visible(s,p,w.owner).includes(a.key)&&
    !s.flags.includes(a.key)&&w.stage==="offer"&&!w.count&&!w.cards.length&&!w.targets.length&&
    s.prompt===2&&s.count===2&&s.actor===s.owner&&s.phase===5&&p.life===0&&q.life===0&&q.hand.length<a.threshold;
}
// Giving the entire hand can open a last-card decision before the
// receiver returns an equal number. Rebuild the debt from the payment,
// never from the donor's hand size after the intervening answer.
function deferred(s:Frame):Receipt|undefined{
  if(s.phase!==5||s.actor!==s.owner||s.prompt!==2||s.count!==2||s.pilot.group||
      s.people[s.owner]?.hand.length||!lossRule(s,null))return;
  const gifts=s.transfers.filter(m=>m.src===hand(s.owner));
  if(!gifts.length)return;
  const owner=(gifts[0].dst-3)/4,p=s.people[owner],a=exchangeFor(p?.general);
  if(!p||!a||owner===s.owner||!s.flags.includes(a.key)||p.life!==0||
     gifts.some(m=>m.dst!==hand(owner)||m.bottom)||!eq(p.hand.slice(-gifts.length),gifts.map(m=>m.id)))return;
  return {id:a.id,owner,stage:"return",count:gifts.length,cards:[],targets:[]};
}

// An earlier hand-size order may be due at this very closing, even
// after declining the optional exchange. Its independently checked
// settlement must cover the first draw and identify the old order.
function closingDraw(s:Frame,t:Frame){
  return t.pilot.handSettlements.some(r=>!r.expired&&r.start===0&&r.stop>0&&r.delta>0&&
    r.target===s.owner&&r.closing===s.owner&&r.turn===s.turn&&r.orderTurn<s.turn&&
    s.pilot.handOrders.some(o=>o.ownDone&&o.target===s.owner&&o.turn===r.orderTurn));
}

export function setMatches(s:Frame,t:Frame,c:Command){
  const w=s.pilot.group,v=t.pilot.group,activation=c.kind===1?setAction(c.name):undefined;
  const due=deferred(s),waiting=deferred(t);
  if(due)return c.kind===0&&c.actor===s.actor&&c.choice>=0&&c.choice<s.count&&t.turn===s.turn&&t.owner===s.owner&&
    !!v&&!!remaining(t,v)&&v.id===due.id&&v.owner===due.owner&&v.count===due.count&&!v.cards.length;
  if(waiting&&(w?.stage!=="offer"||c.choice!==0||waiting.id!==w.id||waiting.owner!==w.owner||
    s.turn!==t.turn||s.owner!==t.owner))return false;
  if(v){
    const a=setById(v.id);
    if(!a)return false;
    if(v.stage==="select"&&(a.form!=="activate"||!selection(t,a,v)||
      !activation&&!(w?.stage==="select"&&v.id===w.id)))return false;
    if(v.stage==="offer"&&!offer(t,v))return false;
    if(v.stage==="return"&&(!remaining(t,v)||w?.id!==v.id||w.owner!==v.owner||w.stage==="select"))return false;
  }
  if(activation)return !w&&setAllowed(s,activation)&&v?.stage==="select"&&v.id===activation.id&&
    !v.cards.length&&!v.targets.length&&neutral(s,t);
  if(!w)return true;
  const a=setById(w.id);
  if(!a||c.kind!==0||c.actor!==s.actor||c.choice<0||c.choice>=s.count)return false;
  if(a.form==="activate"){
    const m=selection(s,a,w);if(!m)return false;
    const n=m.options[c.choice];
    if(n!==undefined)return v?.stage==="select"&&v.id===w.id&&neutral(s,t)&&
      eq(v.cards,m.pickingCards?[...w.cards,n]:w.cards)&&eq(v.targets,m.pickingCards?w.targets:[...w.targets,n]);
    if(v?.stage==="select")return false;
    if(c.choice===s.count-1)return t.prompt===3&&!v&&neutral(s,t);
    return m.ready&&settles(s,t,w,a);
  }
  if(a.form!=="close")return false;
  if(w.stage==="return"){
    const id=remaining(s,w)?.[c.choice];if(id===undefined)return false;
    const ids=[...w.cards,id];
    if(ids.length<w.count)return v?.stage==="return"&&v.count===w.count&&eq(v.cards,ids)&&neutral(s,t);
    return v?.stage!=="return"&&paid(s,t,ids,w.owner,hand(s.owner));
  }
  if(!offer(s,w))return false;
  const n=Math.min(a.body[0][1],s.draw.length+s.discard.length);
  const moves=t.transfers.filter(x=>x.src!==1||x.dst!==0),draws=moves.slice(0,n).filter(x=>x.src===0&&x.dst===hand(s.owner));
  if(c.choice!==0)return v?.stage!=="return"&&(!draws.length||closingDraw(s,t));
  if(draws.length!==n)return false;
  if(w.owner===s.owner)return v?.stage!=="return";
  const gifts=s.people[s.owner].hand.concat(draws.map(x=>x.id));
  if(!gifts.length)return v?.stage!=="return";
  const bill=v??waiting;
  return bill?.stage==="return"&&bill.count===gifts.length&&!bill.cards.length&&
    gifts.every((id,i)=>moves[n+i]?.id===id&&moves[n+i].src===hand(s.owner)&&moves[n+i].dst===hand(w.owner)&&!moves[n+i].bottom);
}
// The name ballot interrupts a committed use, before its draw. Only the
// authenticated physical rank can issue the first pending draw task.
export function heldRankDraw(s:Frame,t:Frame,c:Command){
  const w=t.pilot.reserve;
  if(w?.stage!=="cut"||w.target!==s.actor||w.owner!==t.actor||w.owner===w.target||
    t.turn!==s.turn||t.owner!==s.owner||t.prompt!==2||t.count!==2)return;
  const a=rankFor(s.people[s.actor]?.general),costs=committedCosts(s,t,c);
  if(!a||costs?.length!==1||!t.resolving.includes(costs[0])||!namedUse(t,{...c,costs})||
    !rankRelation(a,s.atlasRank,catalog[costs[0]][3]).draw)return;
  const draw=a.body.find(op=>op[0]==="divisor");
  if(draw)return {id:a.id,seat:s.actor,count:draw[2]};
}
export function rankMatches(s:Frame,t:Frame,c:Command){
  const p=s.people[s.actor],a=rankFor(p?.general);
  const costs=committedCosts(s,t,c);
  const next=a&&costs?(costs.length===1?catalog[costs[0]][3]:0):undefined;
  const drink=c.kind===2&&cardTag(c)===3&&s.usage.drank&&rankMultiple(s,p,c.costs);
  const reset=t.turn!==s.turn||t.modes.some(n=>n>=1&&n<=4);
  return t.atlasRank===(grantedRank(s,t,c)??next??s.atlasRank)&&t.atlasWine===(reset?0:s.atlasWine+Number(drink))&&
    (!rankRelation(a,s.atlasRank,next).draw||!!heldRankDraw(s,t,c)||!(s.draw.length+s.discard.length)||
     t.transfers.some(m=>m.src===0&&m.dst===hand(s.actor)));
}
