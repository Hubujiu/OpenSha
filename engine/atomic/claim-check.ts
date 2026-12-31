import type {Frame,Command} from "../kernel.ts";
import type {Effect,Game} from "../model.ts";
import type {Hit} from "../impact.ts";
import type {ClaimReceipt,DamageTicket,TicketUse} from "./claims.ts";
import {claimFor,claimById,reclaimFor,redirectFor,openingCounts,drawInterval,debitMeter,creditMeter,
  resolvingCards,presentSuits,priceSuits,paymentCards,comparePaid,roundOpen,factionDelegate} from "../skill-dsl/claim-book.ts";
import {intervened} from "../impact.ts";
import {visible} from "../intent.ts";
import {catalog,roster,pilotRoster} from "../generated.ts";
import {hand,table,trash,deck} from "../movement.ts";

type Balance={owner:number;meter:number|null;round:number};
type Window={id:number;owner:number;stage:string;choices:number[];ticket:number|null;target:number|null;
  cards:readonly number[];paid:readonly number[];hit:Hit|null};
type Ledger={seats:Balance[];pending:readonly DamageTicket[];created:readonly DamageTicket[];
  consumed:TicketUse[];window:Window|null;note:ClaimReceipt|null};
const empty:Ledger={seats:[],pending:[],created:[],consumed:[],window:null,note:null};
const ledger=(s:Frame):Ledger=>s.pilot.claimLedger??empty;
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const unique=(a:readonly number[])=>new Set(a).size===a.length;
const live=(s:Frame)=>s.people.flatMap((p,i)=>p.life===0?[i]:[]);
const others=(s:Frame,h:number)=>live(s).filter(i=>i!==h&&s.people[i].hand.length);
const suits=(s:Frame,i:number)=>s.people[i].hand.map(id=>catalog[id][2]);
const sameHit=(x:Hit,y:Hit)=>x.target===y.target&&x.amount===y.amount&&x.source===y.source;
const sameTicket=(x:DamageTicket,y:DamageTicket)=>x.owner===y.owner&&x.id===y.id&&x.index===y.index&&
  x.amount===y.amount&&x.source===y.source&&same(x.cards,y.cards);

function receipt(g:Game){
  if(!g.claimReceipt)return null;
  const {seq,...note}=g.claimReceipt,a=claimById(note.id);
  if(!a||a.versionKey!==g.players[note.owner]?.general?.versionKey)throw Error("Unbound claim receipt");
  if(note.branch){
    const e=g.events.findLast(r=>r.seq===seq);
    if(e?.type!=="skill"||e.actor!==note.owner||e.origin?.versionKey!==a.versionKey||
      e.origin.sourceId!=="printed"||a.key!==a.versionKey+"/"+e.origin.skillId||
      e.origin.branchId!==note.branch)throw Error("Detached claim cue");
  }
  return note;
}
function ballot(g:Game,first?:Effect):Window|null{
  if(first?.kind!=="claim")return null;
  const q=g.prompt,{id,actor:owner,stage}=first;
  if(q?.kind!=="pick"||q.actor!==owner)throw Error("Invalid claim ballot");
  const w:Window={id,owner,stage,choices:[],ticket:null,target:null,cards:[],paid:[],hit:null};
  if(first.stage==="reclaim"){w.ticket=first.ticket;w.cards=first.cards;}
  if(first.stage==="inspect"||first.stage==="suit")w.paid=first.paid;
  if(first.stage==="suit")w.target=first.target;
  if(first.stage==="redirect")w.hit={source:first.hit.source,target:first.hit.target,amount:first.hit.damage};
  for(const [i,o] of q.options.entries()){
    const e=o.steps[0],last=i+1===q.options.length;
    if(last&&["debit","pay","credit"].includes(stage)&&!o.steps.length)continue;
    if(o.steps.length!==1||e.kind!=="claim"||e.id!==id||e.actor!==owner)throw Error("Mixed claim ballot");
    if(last&&e.stage==="decline"&&stage==="reclaim"&&e.ticket===w.ticket)continue;
    if(e.stage!==stage)throw Error("Mixed claim stages");
    if((e.stage==="inspect"||e.stage==="suit")&&!same(w.paid,e.paid))throw Error("Mixed claim payments");
    switch(e.stage){
      case "initial":w.choices.push(e.value);break;
      case "reclaim":
        if(w.ticket!==e.ticket||!same(w.cards,e.cards))throw Error("Mixed injury materials");
        w.choices.push(e.draw);break;
      case "pay":w.choices.push(e.mask);break;
      case "inspect":w.choices.push(e.target);break;
      case "suit":
        if(w.target!==e.target)throw Error("Mixed suit targets");
        w.choices.push(e.suit);break;
      case "redirect":
        if(!w.hit||!sameHit(w.hit,{...e.hit,amount:e.hit.damage}))throw Error("Mixed delegation");
        w.choices.push(e.target===null?0:e.target+1);break;
      case "debit":case "credit":w.choices.push(0);break;
      default:throw Error("Unknown claim answer");
    }
  }
  return w;
}
export function claimView(g:Game,first?:Effect):{claimLedger?:Ledger}{
  const seats=g.players.flatMap(p=>claimFor(p.general?.versionKey)?
    [{owner:p.seat,meter:p.balance??null,round:p.delegatedRound??0}]:[]);
  if(!seats.length&&!g.pendingTickets?.length&&!g.issuedTickets?.length&&!g.usedTickets?.length&&
    !g.claimReceipt&&first?.kind!=="claim")return {};
  return {claimLedger:{seats,pending:g.pendingTickets??[],created:g.issuedTickets??[],
    consumed:g.usedTickets??[],window:ballot(g,first),note:receipt(g)}};
}

const faction=new Map<string,string>([...roster,...pilotRoster].map(r=>[r.name,r.faction]));
function valid(s:Frame){
  const x=ledger(s),w=x.window;
  const owners=s.people.flatMap((p,i)=>claimFor(p.general)?[i]:[]);
  if(!same(owners,x.seats.map(r=>r.owner))||!!owners.length!==!!s.pilot.claimLedger)return false;
  for(const {owner,meter,round} of x.seats){
    const v=s.people[owner].general,a=reclaimFor(v);
    if(meter!==null&&(!a||!natural(meter)||meter>a.meter[1])||
      !natural(round)||round>s.round||round>0&&!redirectFor(v))return false;
  }
  if(!w)return !s.pilot.tag.startsWith("claim-");
  const a=claimById(w.id),h=w.owner,p=s.people[h],seat=x.seats.find(r=>r.owner===h);
  if(!a||!seat||s.pilot.tag!=="claim-"+w.stage||s.prompt!==2||s.actor!==h||p?.life!==0||
    p.general!==a.versionKey||!visible(s,p,h).includes(a.key)||!w.choices.length)return false;
  const n=seat.meter;
  if(w.stage!=="initial"&&n===null&&reclaimFor(p.general))return false;
  if(w.stage!=="reclaim"&&(w.cards.length||w.ticket!==null)||w.stage!=="suit"&&w.target!==null||
    w.stage!=="suit"&&w.stage!=="inspect"&&w.paid.length||w.stage!=="redirect"&&w.hit!==null)return false;
  const menu=(choices:number[],optional=false)=>s.count===choices.length+Number(optional)&&same(w.choices,choices);
  if(a.claimKind==="reclaim"){
    if(w.stage==="initial")return s.turn===1&&s.phase===0&&n===null&&menu(openingCounts(a));
    if(n===null)return false;
    if(w.stage==="debit")return debitMeter(a,n)!==undefined&&menu([0],true);
    const ticket=x.pending.find(t=>t.owner===h&&t.id===w.ticket);
    return w.stage==="reclaim"&&!!ticket&&same(w.cards,resolvingCards(ticket.cards,s.resolving))&&
      menu(drawInterval(n,w.cards.length),true);
  }
  if(a.claimKind==="redirect"){
    const eligible=factionDelegate(a,h,live(s),s.people.map(t=>faction.get(t.general)??""));
    return w.stage==="redirect"&&p.role===0&&roundOpen(seat.round,s.round)&&w.hit?.target===h&&
      natural(w.hit.amount)&&w.hit.amount>0&&(w.hit.source===null||natural(w.hit.source)&&w.hit.source<s.people.length)&&
      !!s.pilot.interruptions?.some(r=>r.route==="redirect"&&r.index===0&&sameHit(r,w.hit!))&&
      eligible.length>0&&menu([...eligible.map(i=>i+1),0]);
  }
  if(s.owner!==h||s.phase!==3||n===null)return false;
  if(w.stage==="credit")return creditMeter(a,n)!==undefined&&visible(s,p,h).includes(reclaimFor(p.general)!.key)&&menu([0],true);
  const targets=others(s,h);
  if(w.stage==="pay")return !!targets.length&&menu(priceSuits(a,n,suits(s,h)),true);
  if(!w.paid.length||!unique(w.paid)||!w.paid.every(id=>natural(id)&&id<catalog.length))return false;
  if(w.stage==="inspect")return menu(targets);
  return w.stage==="suit"&&w.target!==null&&targets.includes(w.target)&&menu(presentSuits(suits(s,w.target)));
}

function balances(s:Frame,t:Frame,c:Command){
  const x=ledger(s),y=ledger(t),w=x.window;
  for(const {owner,meter,round} of y.seats){
    const old=x.seats.find(r=>r.owner===owner);
    let value=old?.meter??null,last=old?.round??0;
    if(w&&w.owner===owner){
      const a=claimById(w.id)!,choice=w.choices[c.choice];
      if(a.claimKind==="reclaim"&&w.stage==="initial")value=choice;
      if(a.claimKind==="reclaim"&&w.stage==="debit"&&choice!==undefined)value=value!-a.debit[1];
      if(a.claimKind==="contrast"&&w.stage==="credit"&&choice!==undefined)value=value!+a.credit[1];
      if(a.claimKind==="redirect"&&choice!==0)last=s.round;
    }
    if(meter!==value||round!==last)return false;
  }
  return x.seats.every(r=>y.seats.some(q=>r.owner===q.owner));
}
function tickets(s:Frame,t:Frame,c:Command){
  const x=ledger(s),y=ledger(t),w=x.window;
  const taken=(t.pilot.applied??[]).filter(d=>reclaimFor(t.people[d.target]?.general));
  const possible=new Set([...s.resolving,...t.transfers.filter(m=>m.dst===table).map(m=>m.id)]);
  if(taken.length!==y.created.length||y.created.some((r,i)=>{
    const d=taken[i];
    // A direct paid attack with the material still in processing has
    // unambiguous provenance. Later damage can be cardless (e.g. a
    // comparison), even when other processing cards are still present.
    if(i===0&&c.kind===2&&s.prompt===3&&!s.resolving.length&&d.source===c.actor&&
      c.targets[0]===d.target&&c.costs.length&&c.costs.every(k=>t.resolving.includes(k))&&
      ["杀","雷杀","火杀","决斗"].includes(c.name||catalog[c.costs[0]]?.[0]||"")&&!same(c.costs,r.cards))return true;
    return r.owner!==d.target||r.index!==d.index||r.index>=1024||r.amount!==d.amount||r.source!==d.source||
      r.id!==t.revision*1024+r.index||!unique(r.cards)||!r.cards.every(k=>possible.has(k));
  }))return false;
  const pending=[...x.pending,...y.created];
  if(new Set(pending.map(r=>r.owner+"/"+r.id)).size!==pending.length)return false;
  const answer=w?.stage==="reclaim";
  let closed=false;
  for(const r of y.consumed){
    const i=pending.findIndex(d=>d.id===r.id&&d.owner===r.owner);
    if(i<0)return false;
    const [ticket]=pending.splice(i,1);
    if(r.reason==="accept"||r.reason==="decline"){
      if(!answer||w.owner!==r.owner||w.ticket!==r.id||(r.reason==="accept")!==(w.choices[c.choice]!==undefined))return false;
      closed=true;
    }else if(r.reason==="dead"){
      if(t.people[r.owner]?.life===0)return false;
    }else if(r.reason==="suppressed"){
      if(!s.pilot.silenced?.includes(r.owner)&&!t.pilot.silenced?.includes(r.owner))return false;
    }else if(r.reason==="empty"){
      if(x.seats.find(b=>b.owner===r.owner)?.meter!==0||ticket.cards.some(id=>t.resolving.includes(id)))return false;
    }else return false;
  }
  return closed===answer&&pending.length===y.pending.length&&pending.every((r,i)=>sameTicket(r,y.pending[i]));
}
const prefix=(t:Frame,ids:readonly number[],src:number,dst:number)=>ids.every((id,i)=>{
  const m=t.transfers[i];
  return m?.id===id&&m.src===src&&m.dst===dst&&!m.bottom;
});

// A redirect can be suspended by another ability. A direct debit can
// differ only where the ruleset, shields or the receiving armor allow it.
function debitAmount(s:Frame,target:number,proposed:number,actual:number){
  const p=s.people[target];
  if(!p)return false;
  if(s.book.some(r=>r.point==="@damage"))return true;
  const n=Math.max(0,Math.min(255,proposed)-p.status.shield);
  return n>0&&(actual===n||p.equipment.some(id=>
    catalog[id][0]==="藤甲"&&actual===n+1||catalog[id][0]==="白银狮子"&&actual===1));
}
function resolved(s:Frame,t:Frame,c:Command){
  const w=ledger(s).window,{note,window:next}=ledger(t),hits=t.pilot.applied??[];
  if(!w)return !note;
  const {owner:h,id,stage}=w,a=claimById(id)!,choice=w.choices[c.choice];
  if(choice===undefined)return !note;
  if(!note||note.id!==id||note.owner!==h||note.stage!==stage||note.choice!==choice)return false;
  if(a.claimKind==="reclaim"){
    if(stage==="initial")return note.branch===(choice?a.initial[2]:"");
    if(stage==="debit")return note.branch===a.debit[2];
    const following=t.transfers[w.cards.length];
    return note.branch===a.draw[3]&&prefix(t,w.cards,table,hand(h))&&
      !(following?.src===table&&following.dst===hand(h))&&
      (!choice||t.transfers.filter(m=>m.src===deck&&m.dst===hand(h)).length===
        Math.min(choice,s.draw.length+s.discard.length));
  }
  if(a.claimKind==="redirect"){
    const i=choice===0?h:choice-1,hit=w.hit!;
    return note.branch===(choice?a.resume[2]:"")&&
      (hits[0]?.target===i&&hits[0].source===hit.source&&debitAmount(s,i,hit.amount,hits[0].amount)||
        intervened(t,hit.source,i,hit.amount));
  }
  if(stage==="pay"){
    const ids=paymentCards(s.people[h].hand,suits(s,h),choice);
    return note.branch===a.pay[5]&&prefix(t,ids,hand(h),trash)&&
      next?.id===id&&next.stage==="inspect"&&same(ids,next.paid);
  }
  if(stage==="inspect")return !note.branch&&!t.transfers.length&&next?.id===id&&
    next.stage==="suit"&&next.target===choice&&same(next.paid,w.paid);
  if(stage==="suit"){
    const i=w.target!,ids=paymentCards(s.people[i].hand,suits(s,i),1<<choice);
    const amount=comparePaid(a,w.paid.length,ids.length);
    return note.branch===(amount?a.when[3]:"")&&prefix(t,ids,hand(i),trash)&&
      (hits.some(r=>r.target===i&&r.source===h&&r.amount===a.when[2])||intervened(t,h,i,a.when[2]))===(amount>0);
  }
  return stage==="credit"&&note.branch===a.credit[2];
}

function nextWindow(s:Frame,t:Frame,c:Command){
  const w=ledger(s).window,next=ledger(t).window;
  const selected=w&&w.choices[c.choice]!==undefined;
  const linked=w&&next&&w.owner===next.owner&&w.id===next.id&&s.turn===t.turn;
  if(next?.stage==="inspect")return linked&&selected&&w?.stage==="pay";
  if(next?.stage==="suit")return linked&&selected&&w?.stage==="inspect";
  if(next?.stage==="debit")return linked&&selected&&w?.stage==="reclaim";
  if(selected&&w.stage==="reclaim"){
    const a=claimById(w.id),meter=ledger(s).seats.find(b=>b.owner===w.owner)?.meter;
    if(a?.claimKind==="reclaim"&&meter!=null&&debitMeter(a,meter)!==undefined)return false;
  }
  if(next?.stage==="credit")return s.owner===t.owner&&s.turn===t.turn&&s.phase===3&&
    (s.prompt===2||s.prompt===5)&&(!w||["suit","redirect","reclaim","debit"].includes(w.stage));
  if(next?.stage==="pay")return t.turn>s.turn||s.phase<3||
    s.phase===3&&s.prompt===2&&!w&&s.owner===t.owner;
  return true;
}

// A suit comparison schedules exactly one credit offer. It can wait
// under a rescue, another injury or a nested response. Never infer a
// fresh credit from an arbitrary two-button choice or a displayed title.
// Zero means no debt. Negative means the history is inconsistent.
export function creditProgress(s:Frame,t:Frame,pending:number){
  const w=ledger(s).window,next=ledger(t).window;
  if(w?.stage==="suit"&&pending)return -1;
  const id=w?.stage==="suit"?w.id:pending;
  const current=t.turn===s.turn&&t.owner===s.owner&&t.phase===3&&t.result===0;
  if(next?.stage==="credit")return current&&id!==0&&id===next.id?0:-1;
  if(!id||!current)return 0;
  if(t.prompt===2||t.prompt===5)return id;
  const p=t.people[t.owner],a=claimById(id),meter=ledger(t).seats.find(b=>b.owner===t.owner)?.meter;
  const m=reclaimFor(p.general),skills=visible(t,p,t.owner);
  return a?.claimKind==="contrast"&&m&&meter!=null&&p.life===0&&skills.includes(m.key)&&skills.includes(a.key)&&
    creditMeter(a,meter)!==undefined?-1:0;
}

function queuedCredit(g:Game){
  let id=0;
  for(const e of g.stack)if(e.kind==="claim"&&e.stage==="creditOffer"){
    if(id||e.actor!==g.turn.seat)return -1;
    id=e.id;
  }
  return id;
}
export function checkCredits(previous:Game,g:Game,s:Frame,t:Frame){
  if(!s.pilot.claimLedger&&!t.pilot.claimLedger)return;
  const pending=queuedCredit(previous),after=queuedCredit(g);
  if(pending<0||after<0||creditProgress(s,t,pending)!==after)
    throw Error("Identity kernel rejected pending suit credit");
}

export function claimMatches(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t))return false;
  if(!s.pilot.claimLedger&&!t.pilot.claimLedger)return true;
  if(ledger(s).window&&(c.kind!==0||c.actor!==s.actor||!natural(c.choice)||c.choice>=s.count))return false;
  return !!nextWindow(s,t,c)&&balances(s,t,c)&&tickets(s,t,c)&&resolved(s,t,c);
}
