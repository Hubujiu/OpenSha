import {asking} from "./phase-offer.ts";
import type {Command,Frame} from "../kernel.ts";
import type {Effect,Game} from "../model.ts";
import {rulesView,visible} from "../intent.ts";
import {enabled} from "../ruleset/core.ts";
import {canGift,decide} from "../ruleset/permissions.ts";
import {catalog} from "../generated.ts";
import {routed} from "./physical-cost.ts";
import {gear,hand} from "../movement.ts";
import {sameData} from "../same-data.ts";
import {entryBound,exactGift,giftPhase,paymentBound} from "../skill-dsl/gift-book.ts";

type Ticket={id:number;stage:"reveal"|"obtain"|"exact";other:number;paid:number[];shown:number[];menu:number[][]};
const eq=(xs:number[],ys:number[])=>xs.length===ys.length&&xs.every((n,i)=>n===ys[i]);
const phaseStep=(e?:Effect)=>e?.kind==="donate"&&
  (e.stage==="reveal"||e.stage==="obtain"||e.stage==="exact")?e:undefined;

export function giftChoice(g:Game,first:Effect|undefined):Ticket|undefined{
  const q=g.prompt,e=phaseStep(first);
  if(q?.kind!=="pick")return;
  if(!e){
    if(q.options.some(o=>o.steps.some(x=>!!phaseStep(x))))throw Error("Mixed request menu");
    return;
  }
  const p=g.players[g.turn.seat],a=giftPhase(g.turn.phase,p.general?.versionKey);
  if(!a||a.id!==e.id||e.owner!==p.seat||q.actor!==(e.stage==="exact"?e.giver:p.seat)||
    e.stage!=="exact"&&a.before[0]!==e.stage)throw Error("Invalid request program");
  const paid=e.stage==="exact"?e.cards.slice(0,-1):[];
  const other=e.stage!=="exact"?0:e.giver===e.owner?e.target:e.giver;
  if(e.stage==="exact"){
    const giver=g.players[e.giver];
    if(!giver||p.seat!==(a.transfer[1]==="owner"?e.giver:e.target)||other===p.seat||
      e.count!==exactGift(a.transfer[3],p.hp,[...giver.hand,...Object.values(giver.equipment)].filter(
        id=>canGift(g,e.giver,id)).length))throw Error("Invalid payment amount");
  }
  const menu=q.options.map((o,i)=>{
    const x=phaseStep(o.steps[0]);
    if(!o.steps.length&&i+1===q.options.length&&e.stage!=="exact"&&o.target===undefined&&o.card===undefined)return [];
    if(o.steps.length!==1||!x||e.id!==x.id||e.stage!==x.stage||e.owner!==x.owner)throw Error("Mixed request menu");
    if(x.stage==="obtain"&&x.target===o.target)return [x.target,(x.card??-1)+1];
    if(x.stage==="reveal"&&x.target===o.target)return [x.target];
    if(x.stage==="exact"&&e.stage==="exact"&&e.giver===x.giver&&e.target===x.target&&x.count===e.count&&
        x.seq===g.sequence&&x.depth===g.stack.length&&eq(x.cards.slice(0,-1),paid)&&
        o.card===x.cards.at(-1)&&o.card!==undefined)return [o.card];
    throw Error("Mixed exact payment");
  });
  const shown=e.stage==="exact"&&e.giver!==e.owner?
    g.events.slice(-p.hand.length).flatMap(x=>x.type==="reveal"&&x.actor===e.owner?[x.card]:[]):[];
  return {id:e.id,stage:e.stage,other,paid,shown,menu};
}

const face=(id:number|null)=>id===null?{name:"",family:""}:
  {name:catalog[id][0],family:["基本","锦囊","延时","装备"][catalog[id][1]]};
function allowed(s:Frame,actor:number,target:number|null,id:number|null){
  const point=target===null?"@canGift":"@canGain";
  return !s.book.some(r=>r.point===point)||!!decide(s.book,rulesView(s),point,actor,target,face(id),1,0,1);
}
function cardsOf(s:Frame,i:number){
  const p=s.people[i];
  return [...p.hand,...p.equipment].filter(id=>allowed(s,i,null,id));
}
function plan(s:Frame){
  return giftPhase(s.phase===3?"play":s.phase===4?"discard":"",s.people[s.owner]?.general);
}
function menuFor(s:Frame,w:Ticket){
  const a=plan(s),p=s.people[s.owner];
  if(!a||a.id!==w.id||s.prompt!==2||p.life!==0||s.pilot.silenced?.includes(s.owner)||
    !visible(s,p,s.owner).includes(a.key)||p.hand.length<a.minimum)return;
  const from=a.transfer[1]==="owner";
  if(w.stage==="exact"){
    const giver=from?s.owner:w.other,ids=w.paid,t=s.people[w.other];
    if(!t||t.life!==0||s.owner===w.other||giver!==s.actor||!eq(w.shown,from?[]:p.hand))return;
    const pool=cardsOf(s,giver),count=exactGift(a.transfer[3],p.hp,pool.length);
    if(ids.length>=count||new Set(ids).size!==ids.length||ids.some(id=>!pool.includes(id)))return;
    return pool.filter(id=>!ids.includes(id)).map(id=>[id]);
  }
  if(w.stage!==a.before[0]||s.owner!==s.actor||w.other||w.paid.length||w.shown.length)return;
  const choices:number[][]=[];
  for(const [i,t] of s.people.entries()){
    if(i===s.owner||t.life!==0||!(t.hand.length||t.equipment.length))continue;
    if(!from&&!exactGift(a.transfer[3],p.hp,cardsOf(s,i).length))continue;
    if(w.stage==="reveal")choices.push([i]);
    else{
      if(t.hand.length&&allowed(s,s.owner,i,null))choices.push([i,0]);
      for(const id of t.equipment)if(allowed(s,s.owner,i,id))choices.push([i,id+1]);
    }
  }
  if(choices.length)return [...choices,[]];
}
function valid(s:Frame,w:Ticket){
  const expected=menuFor(s,w);
  return !!expected&&s.count===expected.length&&w.menu.length===s.count&&expected.every((row,i)=>eq(row,w.menu[i]));
}
function start(s:Frame,t:Frame,w:Ticket,other:number,paid:number[]){
  const v=t.pilot.giftChoice;
  return t.turn===s.turn&&t.owner===s.owner&&t.phase===s.phase&&v?.id===w.id&&v.stage==="exact"&&
    v.other===other&&eq(v.paid,paid);
}
export function isPhase(w:NonNullable<Frame["pilot"]["giftChoice"]>):w is Ticket{
  return w.stage==="reveal"||w.stage==="obtain"||w.stage==="exact";
}
export function phaseChoice(s:Frame){
  const w=s.pilot.giftChoice;
  return w&&isPhase(w)?w:undefined;
}
export function requestMatches(s:Frame,t:Frame,c:Command){
  const w=phaseChoice(s),v=phaseChoice(t);
  if(!v&&t.phase===3&&(t.prompt===2||t.prompt===3)&&t.actor===t.owner&&
    t.ticks.some(x=>x.kind===2&&x.value===3)){
    const a=plan(t);
    if(a&&menuFor({...t,prompt:2},{id:a.id,stage:a.before[0],other:0,paid:[],shown:[],menu:[]}))return false;
  }
  if(!phaseEvidence(s)||!phaseEvidence(t))return false;
  if(v&&!valid(t,v))return false;
  if(v&&v.stage!=="exact"&&!t.ticks.some(x=>x.kind===2&&x.value===t.phase))return false;
  if(!w)return v?.stage!=="exact";
  const a=plan(s),choice=w.menu[c.choice];
  if(!a||!choice||!valid(s,w)||c.kind!==0||c.actor!==s.actor)return false;
  const p=s.people[s.owner],closed=v?.stage!=="exact";
  if(!choice.length)return closed;
  if(w.stage==="reveal")return !t.transfers.length&&start(s,t,w,choice[0],[]);
  if(w.stage==="obtain"){
    const [other,code]=choice,m=t.transfers[0],q=s.people[other];
    if(!code&&(!m||!q.hand.includes(m.id)))return false;
    const used=routed(s,t,other,s.owner,[code?code-1:m.id]);
    if(used<0)return false;
    if(!exactGift(a.transfer[3],p.hp,cardsOf(t,s.owner).length))return closed;
    return t.transfers.length===used&&start(s,t,w,other,[]);
  }
  const from=a.transfer[1]==="owner",giver=from?s.owner:w.other,target=from?w.other:s.owner;
  if(choice.length!==1)return false;
  const ids=[...w.paid,choice[0]];
  const due=exactGift(a.transfer[3],p.hp,cardsOf(s,giver).length);
  if(ids.length<due){
    const rest=w.menu.filter(row=>row[0]!==choice[0]);
    return !t.transfers.length&&start(s,t,w,w.other,ids)&&v?.stage==="exact"&&t.actor===s.actor&&
      eq(v.shown,w.shown)&&v.menu.length===rest.length&&rest.every((row,i)=>eq(row,v.menu[i]))&&
      exactGift(a.transfer[3],t.people[t.owner].hp,cardsOf(t,giver).length)===due;
  }
  return ids.length===due&&closed&&routed(s,t,giver,target,ids)>0;
}


export function phaseTag(phase:string,version:string|undefined,w:Ticket|undefined){
  if(phase!=="discard"||!w)return "";
  const a=giftPhase(phase,version);
  if(!a||a.id!==w.id)return "";
  return w.stage===a.before[0]?"discardRequest":w.stage==="exact"?"discardPayment":"";
}
const label=(s:Frame)=>phaseTag(s.phase===4?"discard":"",s.people[s.owner]?.general,phaseChoice(s));
function phaseEvidence(s:Frame){
  const tag=label(s);
  return tag?s.pilot.tag===tag:s.pilot.tag!=="discardRequest"&&s.pilot.tag!=="discardPayment";
}
export function discardingGift(s:Frame){
  return s.phase===4&&s.prompt===2&&!asking(s)&&phaseEvidence(s)&&(!!label(s)||lossDecision(s));
}

// The final payment may remove equipment or the last hand card. An
// interrupted countdown must still identify the same giver and physical
// exit. Only a live rule answer or the recorded loss reward can pause it.
function lossDecision(s:Frame){
  if(s.phase!==4||s.prompt!==2||s.count!==2||s.owner===s.actor||asking(s)||
      s.pilot.tag||s.pilot.giftChoice||plan(s)?.before[0]!=="reveal")return false;
  const p=s.people[s.actor],m=s.transfers.at(-1);
  if(!p||p.life!==0||!m||m.bottom||m.dst!==hand(s.owner))return false;
  const equipped=m.src===gear(s.actor),w=s.pilot.reward,k=s.ruleAnswer;
  if(!k)return equipped&&p.returned&&w?.owner===s.actor&&w.stage==="loss"&&w.pending===1&&
    eq(w.exits,[s.transfers.length-1])&&eq(w.menu,[3,0]);
  if(w?.stage||!equipped&&(m.src!==hand(s.actor)||p.hand.length))return false;
  return lossRule(s,equipped?m.id:null);
}

// Match a physical payment to the active journal cursor. Each caller
// checks its own transfer, phase, hand and outstanding obligation.
export function lossRule(s:Frame,card:number|null){
  const k=s.ruleAnswer;
  if(!k||k.owner!==s.actor)return false;
  const opened=s.journal.at(-2),entered=s.journal.at(-1);
  if(!opened||opened==="finish"||!("step" in opened)||!("automatic" in opened.step.label)||
     !sameData(entered,{step:{label:{automatic:{note:{entered:{key:k}}}}}}))return false;
  const note=opened.step.label.automatic.note,r=s.book.find(row=>row.id===k.id);
  if(!r||!("opened" in note))return false;
  const {event,keys,anchor}=note.opened;
  return anchor===s.owner&&event.actor===s.actor&&keys.some(key=>sameData(key,k))&&
    event.point===(card===null?"失去最后手牌后":"离开装备区后")&&event.card===card&&
    enabled(r,rulesView(s),event,k);
}

// Ask the same plan and permission rules as normal phase entry. The owner
// must still discard the excess after every possible transfer or decline.
export function discardOffers(s:Frame){
  const p=s.people[s.owner],a=giftPhase("discard",p?.general);
  if(!a||p.hp<=0||a.before[0]!=="reveal"||a.transfer[1]!=="target")return [];
  const atStart={...s,phase:4,prompt:2,actor:s.owner};
  const rows=menuFor(atStart,{id:a.id,stage:a.before[0],other:0,paid:[],shown:[],menu:[]});
  return (rows??[]).flatMap(([i])=>i===undefined?[]:[
    {seat:i,amount:exactGift(a.transfer[3],p.hp,cardsOf(atStart,i).length)}]);
}
function fixed(s:Frame,t:Frame){
  return t.turn===s.turn&&t.owner===s.owner&&discardingGift(t)&&!t.transfers.length&&
    sameData(t.people,s.people.map(p=>({...p,changes:[],edits:[]})));
}
function debt(s:Frame,hand:number[],limit:(f:Frame)=>number){
  const receiving={...s,actor:s.owner,people:s.people.map((p,i)=>i===s.owner?{...p,hand}:p)};
  return Math.max(0,hand.length-limit(receiving));
}
function finish(s:Frame,t:Frame,cards:number[],remaining:number,limit:(f:Frame)=>number){
  if(t.pilot.tag==="discardPayment"||t.pilot.tag==="discardRequest"&&t.turn<=s.turn)return false;
  const n=debt(s,cards,limit),q=t.people[s.owner];
  return n?n<remaining&&t.turn===s.turn&&t.actor===s.owner&&t.phase===4&&t.prompt===4&&t.count===n&&
    q.hp===s.people[s.owner].hp&&eq(q.hand,cards):t.turn>s.turn||t.turn===s.turn&&t.phase>4;
}
function response(s:Frame,t:Frame,c:Command,limit:(f:Frame)=>number){
  const w=phaseChoice(s),p=s.people[s.owner];
  if(c.kind!==0||c.actor!==s.actor)return false;
  if(!w)return c.choice<2&&!lossDecision(t)&&finish(s,t,p.hand,debt(s,p.hand,limit)+1,limit);
  if(!valid(s,w))return false;
  const seats=discardOffers(s),prior=debt(s,p.hand,limit);
  if(!seats.length)return false;
  if(label(s)==="discardRequest"){
    if(s.actor!==s.owner||s.count!==seats.length+1)return false;
    const picked=seats[c.choice],bound=entryBound(Math.max(...seats.map(x=>x.amount)));
    if(!picked)return c.choice===seats.length&&finish(s,t,p.hand,prior+bound,limit);
    return fixed(s,t)&&label(t)==="discardPayment"&&t.actor===picked.seat&&start(s,t,w,picked.seat,[])&&
      t.count===cardsOf(s,picked.seat).length&&paymentBound(picked.amount,0)<bound;
  }
  const offer=seats.find(x=>x.seat===s.actor),id=w.menu[c.choice]?.[0];
  if(!offer||w.other!==s.actor||id===undefined)return false;
  const cards=[...w.paid,id],bound=paymentBound(offer.amount,w.paid.length);
  if(cards.length<offer.amount)return fixed(s,t)&&label(t)==="discardPayment"&&s.actor===t.actor&&
    start(s,t,w,s.actor,cards)&&t.count+cards.length===cardsOf(s,s.actor).length&&
    paymentBound(offer.amount,cards.length)<bound;
  if(cards.length!==offer.amount)return false;
  const used=routed(s,t,s.actor,s.owner,cards),received=[...p.hand,...cards];
  if(used<=0)return false;
  if(lossDecision(t))return t.turn===s.turn&&t.owner===s.owner&&t.actor===s.actor&&
    used===t.transfers.length&&t.people[s.owner].hp===p.hp&&eq(t.people[s.owner].hand,received)&&
    debt(t,received,limit)+1<prior+bound;
  return finish(s,t,received,prior+bound,limit);
}
export function discardGiftStep(s:Frame,t:Frame,c:Command,limit:(f:Frame)=>number){
  if(!phaseEvidence(s)||!phaseEvidence(t))return "invalid";
  if(discardingGift(s))return response(s,t,c,limit)?"settled":"invalid";
  if(lossDecision(t))return "invalid";
  if(c.kind===4){
    const seats=discardOffers(s);
    if(seats.length)return s.prompt===3&&fixed(s,t)&&label(t)==="discardRequest"&&
      t.actor===s.owner&&t.count===seats.length+1?"settled":"invalid";
  }
  // A skipped play phase enters discard without submitting an end command.
  if(label(t)==="discardRequest"){
    const seats=discardOffers(t);
    if(!(s.turn<t.turn||s.phase<3)||!discardingGift(t)||t.actor!==t.owner||!seats.length||
      t.count!==seats.length+1)return "invalid";
  }else if(label(t)==="discardPayment")return "invalid";
  return "ordinary";
}
