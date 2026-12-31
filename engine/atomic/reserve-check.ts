import type {Command,Frame} from "../kernel.ts";
import type {Game,Effect} from "../model.ts";
import type {Pledge} from "./reserves.ts";
import type {Alternation,ReserveProgram} from "../skill-dsl/reserves.ts";
import {balance,ranked,reserveFor,reserveById,suitIndex,exceptionFlag,departed} from "../skill-dsl/reserve-book.ts";
import {catalog} from "../generated.ts";
import {rulesView,visible} from "../intent.ts";
import {intervened} from "../impact.ts";
import {decide} from "../ruleset/permissions.ts";
import {hand,gear,delay,stored,table,trash,attached} from "../movement.ts";

type Window={id:number;stage:string;owner:number;target:number;ref:number;count:number;selected:number[];menu:number[][]};
const names=[...new Set(catalog.filter(row=>row[1]!==3).map(row=>row[0] as string))];
const numberOf=(name:string)=>names.indexOf(name)+1;
export const namedUse=(s:Frame,c:Command)=>
  !!s.pilot.reserve?.ref&&s.pilot.reserve.ref===numberOf(c.name||catalog[c.costs[0]]?.[0]);
const eq=<T>(x:readonly T[],y:readonly T[])=>x.length===y.length&&x.every((v,i)=>v===y[i]);
const same=(xs:number[][],ys:number[][])=>xs.length===ys.length&&xs.every((x,i)=>eq(x,ys[i]));

export function reserveState(g:Game){
  const namedCards=g.hiddenNames?.map(r=>[r.actor,r.card,numberOf(r.name)]);
  const polarity=g.players.flatMap(p=>p.yin&&reserveFor("alternate",p.general?.versionKey)?[p.seat]:[]);
  const pledges=g.players.flatMap(p=>(p.pledges??[]).map(r=>({owner:p.seat,...r})));
  const event=g.reserveNotice===undefined?undefined:g.events.findLast(x=>x.seq===g.reserveNotice);
  if(g.reserveNotice!==undefined&&(event?.type!=="skill"||event.origin?.sourceId!=="printed"))
    throw Error("Missing reserve event");
  const reserveCue=event?.type==="skill"&&event.origin?
    [event.actor,event.origin.versionKey,event.origin.skillId,event.origin.branchId].join("/"):undefined;
  return {...(namedCards?.length?{namedCards}:{}),...(polarity.length?{polarity}:{}),...(pledges.length?{pledges}:{}),
    ...(reserveCue?{reserveCue}:{})};
}
export function reserveView(g:Game,e:Effect|undefined):Window|undefined{
  if(e?.kind!=="reserve"||g.prompt?.kind!=="pick")return;
  const {stage,id,actor:owner}=e;
  let target=0,ref=0,count=0,selected:number[]=[];
  const frame=g.stack.at(-1);
  switch(stage){
    case "name":case "send":case "post":break;
    case "seal":ref=numberOf(e.name);break;
    case "cut":ref=numberOf(e.use.as??g.scenario.cards[e.use.card].name);target=e.use.actor;selected=[e.card];break;
    case "price":
      if(frame?.kind!=="afterDamage"||frame.source==null||frame.actor!==owner)throw Error("Missing injury");
      target=frame.source;count=frame.amount;selected=e.prefix;break;
    case "consent":case "reply":case "inspect":
      if(e.hit.target!==owner||e.hit.source==null)throw Error("Missing source");
      target=e.hit.source;count=e.hit.damage;break;
    case "claim":
      if(e.hit.source!==g.prompt.actor)throw Error("Missing claimant");
      target=e.hit.target;count=e.hit.damage;ref=+!!e.hit.slash;break;
    case "rank":
      if(frame?.kind!=="target"||frame.use.target!==owner||!frame.use.advised)throw Error("Missing target");
      target=frame.use.actor;break;
    case "fill":target=e.victim;break;
    case "show":case "return":target=e.target;break;
    default:throw Error("Unknown reserve choice");
  }
  const menu=g.prompt.options.map(o=>{
    const x=o.steps[0];
    if(!x||stage==="consent"&&x.kind==="applyDamage")return [];
    if(x.kind!=="reserve"||x.actor!==owner||x.id!==id||x.stage!==stage)throw Error("Mixed reserve menu");
    switch(x.stage){
      case "name":return x.name===undefined?[]:[numberOf(x.name)];
      case "seal":return x.card===undefined?[]:[x.card+1];
      case "cut":return x.accept?[1]:[];
      case "price":return x.pass?[]:x.done?[0]:[x.card!+1];
      case "consent":case "inspect":case "show":return [1];
      case "reply":return [x.prevent?2:1];
      case "post":case "rank":case "fill":return [x.target+1];
      case "claim":case "return":return [x.card+1];
      case "send":return [x.target+1,x.card+1];
      default:throw Error("Unreachable reserve option");
    }
  });
  return {id,owner,stage,target,ref,count,selected,menu};
}
const rows=(xs:number[])=>xs.map(x=>[x+1]);
function legal(s:Frame,actor:number,give:boolean){
  const p=s.people[actor],pool=give?[...p.hand,...p.equipment]:p.hand;
  const point=give?"@canGift":"@canDiscard";
  if(!s.book.some(r=>r.point===point))return pool;
  const v=rulesView(s);
  return pool.filter(i=>decide(s.book,v,point,actor,give?null:actor,
    {name:catalog[i][0],family:["基本","锦囊","延时","装备"][catalog[i][1]]},1,0,1));
}
const ranks=(s:Frame)=>s.people.map(p=>p.life===0?p.hand.length:-1);
export function alternateRows(s:Frame,a:Alternation){
  const actor=s.actor;
  if(s.phase!==3||s.owner!==actor||s.pilot.polarity?.includes(actor)||s.flags.includes(a.key))return [];
  const cards=legal(s,actor,true);
  return ranked(a.select,actor,ranks(s)).filter(i=>i!==actor).flatMap(i=>cards.map(c=>[i+1,c+1]));
}
function available(s:Frame,owner:number){
  const recorded=s.pilot.namedCards?.filter(r=>r[0]===owner).map(r=>r[2])??[];
  return names.flatMap((_,i)=>recorded.includes(i+1)?[]:[[i+1]]);
}
function payment(s:Frame,w:Window){
  const a=reserveById(w.id);
  if(a.trigger!=="afterDamage")return;
  const pool=legal(s,w.owner,false);
  const b=balance(a,s.people[w.owner].hand.length,s.people[w.target].hand.length,pool.length,s.ruleEdition??0);
  if(b)return {...b,cards:b.draw?[]:pool};
}

function expected(s:Frame,w:Window){
  const {owner:i,stage,target:j,selected,ref,count}=w,p=s.people[i],t=s.people[j],a=reserveById(w.id);
  if(s.prompt!==2||p?.life!==0||p.general!==a.versionKey||!visible(s,p,i).includes(a.key)||
    (stage==="reply"?j!==s.actor:stage!=="claim"&&i!==s.actor)||!t||
    (stage!=="price"&&stage!=="cut"&&selected.length)||
    (!["price","claim","consent","reply","inspect"].includes(stage)&&count!==0)||
    (!["seal","cut","claim"].includes(stage)&&ref!==0))return;
  const owned=[...p.hand,...p.equipment],other=t.life===0&&i!==j;
  switch(a.trigger){
    case "closing":{
      if(stage==="cut")return j!==i&&i!==s.owner&&selected.length===1&&p.fields.includes(selected[0])&&
        s.pilot.namedCards?.some(r=>eq(r,[i,selected[0],ref]))?[[1],[]]:undefined;
      if(s.phase!==5||i!==s.owner||!owned.length||j!==0)return;
      const list=available(s,i);
      if(stage==="name"&&list.length)return [...list,[]];
      if(stage==="seal"&&list.some(x=>x[0]===ref))return [...rows(owned),[]];
      return;
    }
    case "afterDamage":{
      if(stage!=="price"||count<=0||t.life!==0)return;
      const b=payment(s,w);
      if(!b||selected.some(c=>!b.cards.includes(c))||selected.length!==new Set(selected).size||
        selected.length>0&&selected.length>=b.cards.length)return;
      return [...rows(b.cards.filter(c=>!selected.includes(c))),...selected.length>=b.min?[[0]]:[],[]];
    }
    case "beforeHit":
      if(!other||count<=0)return;
      if(stage==="consent")return [[1],[]];
      if(stage==="reply")return [[1],[2]];
      if(stage==="inspect")return [[1]];
      return;
    case "playStart":
      if(stage==="post"&&j===0&&i===s.owner&&s.phase===3&&!s.flags.includes(a.key)&&
        !s.people.some(q=>q.escrow?.length)&&owned.some(id=>catalog[id][2]===suitIndex(a.put[4])))
        return [...s.people.flatMap((q,k)=>q.life===0&&k!==i?[[k+1]]:[]),[]];
      if(stage==="claim"&&other&&count>0&&ref===1&&s.people[s.actor]?.life===0&&t.escrow?.length)
        return [...rows(t.escrow),[]];
      return;
    case "targeted":
      if(stage==="rank"&&i!==j)return [...rows(ranked(a.select,i,ranks(s))),[]];
      return;
    case "alternate":{
      if(stage==="fill"&&t.life===2)return [...s.people.flatMap((q,k)=>q.life===0&&q.hand.length<a.onDeath[2]?[[k+1]]:[]),[]];
      if(stage==="send"&&j===0)return [...alternateRows(s,a),[]];
      const cards=legal(s,i,true);
      if(!other||!s.pilot.polarity?.includes(i)||!cards.length)return;
      if(stage==="show")return [[1],[]];
      if(stage==="return")return rows(cards);
    }
  }
}

function valid(s:Frame,w:Window){
  const xs=expected(s,w);
  return !!xs&&xs.length===s.count&&xs.some(x=>x.length>0)&&same(xs,w.menu);
}
function quiet(s:Frame,t:Frame){
  return !t.transfers.length&&s.turn===t.turn&&s.phase===t.phase&&eq(s.flags,t.flags)&&
    eq(s.draw,t.draw)&&eq(s.discard,t.discard)&&eq(s.resolving,t.resolving)&&s.people.every((p,i)=>{
      const q=t.people[i];
      return !q.changes.length&&!q.edits.length&&p.life===q.life&&p.hp===q.hp&&p.cap===q.cap&&
        eq(p.hand,q.hand)&&eq(p.equipment,q.equipment)&&eq(p.storage,q.storage)&&eq(p.fields,q.fields)&&
        eq(p.delays,q.delays)&&eq(p.escrow??[],q.escrow??[]);
    });
}
function drawn(s:Frame,t:Frame,actor:number,n:number,paid=0){
  const want=Math.min(s.draw.length+s.discard.length+paid,n);
  const moves=t.transfers.slice(paid).filter(m=>m.src!==trash||m.dst!==0).slice(0,want);
  return moves.length===want&&moves.every(m=>m.src===0&&m.dst===hand(actor)&&!m.bottom);
}
function moved(t:Frame,card:number,src:number,dst:number){
  return t.transfers.some(m=>m.id===card&&m.src===src&&m.dst===dst&&!m.bottom);
}
function checkOutcome(s:Frame,t:Frame,w:Window,a:ReserveProgram,choice:number[]){
  const {owner:i,stage,target:j,selected,count}=w,[n,second]=choice,next=t.pilot.reserve;
  const p=s.people[i];
  const cue=(idx:number)=>t.pilot.reserveCue===[i,a.key,a.cues[idx]].join("/");
  const resume=(to:string)=>next?.id===w.id&&next.owner===i&&next.stage===to&&quiet(s,t)&&!t.pilot.reserveCue;
  const hurt=(victim:number,n:number)=>t.people[victim].changes.some(x=>x.kind===0&&x.amount===n)||intervened(t,i,victim,n);
  const give=(card:number,to:number)=>moved(t,card,p.hand.includes(card)?hand(i):gear(i),to);
  if(n===undefined)return !t.pilot.reserveCue&&!(stage==="consent"&&next?.id===a.id&&next.stage==="reply");
  switch(a.trigger){
    case "closing":
      if(stage==="name")return resume("seal")&&next!.ref===n;
      if(stage==="seal")return cue(0)&&give(n-1,table)&&moved(t,n-1,table,attached(i));
      return cue(1)&&moved(t,selected[0],attached(i),trash)&&drawn(s,t,i,a.consume[3],1);
    case "afterDamage":{
      const b=payment(s,w)!;
      const cards=n===0?selected:[...selected,n-1];
      if(n>0&&cards.length<b.cards.length)return resume("price")&&next!.target===j&&next!.count===count&&eq(next!.selected,cards);
      if(b.draw)return cue(0)&&drawn(s,t,i,b.draw);
      return cue(1)&&cards.length>=b.min&&cards.every((id,k)=>{
        const m=t.transfers[k];
        return m?.id===id&&m.src===hand(i)&&m.dst===trash&&!m.bottom;
      })&&hurt(j,a.more[6]);
    }
    case "beforeHit":
      if(stage==="consent"||stage==="reply"&&n===1)return resume(stage==="consent"?"reply":"inspect")&&next!.target===j&&next!.count===count;
      if(stage==="reply")return cue(1);
      return cue(0)&&s.people[j].hand.filter(id=>catalog[id][2]===suitIndex(a.inspect[2])).every(id=>moved(t,id,hand(j),hand(i)));
    case "playStart":
      if(stage==="post")return cue(0)&&[...p.hand,...p.equipment].filter(id=>catalog[id][2]===suitIndex(a.put[4]))
        .every(id=>give(id,table)&&moved(t,id,table,attached(n-1)));
      return cue(1)&&moved(t,n-1,attached(j),table)&&moved(t,n-1,table,hand(s.actor));
    case "targeted":return cue(0)&&drawn(s,t,n-1,a.give[1]);
    case "alternate":
      if(stage==="show")return resume("return")&&next!.target===j;
      if(stage==="fill")return cue(1)&&drawn(s,t,n-1,a.onDeath[2]-s.people[n-1].hand.length);
      if(stage==="return")return cue(2)&&give(n-1,hand(j));
      return cue(0)&&give(second-1,hand(n-1))&&hurt(n-1,a.give[3]);
  }
}
function pledgeMoves(t:Frame,r:Pledge){
  const own=[hand(r.receiver),gear(r.receiver),delay(r.receiver),stored(r.receiver),attached(r.receiver)];
  return t.transfers.reduce((lost,m)=>m.id!==r.card?lost:departed(lost,own.includes(m.src),m.src===table,own.includes(m.dst),m.dst===table),r.lost);
}
// A well-formed private menu still needs the preceding opt-in. Validate
// entry as well as exit, including the branch where the submitted row is empty.
function reachable(s:Frame,t:Frame,c:Command){
  const w=s.pilot.reserve,v=t.pilot.reserve;
  if(c.kind===1&&reserveFor("alternate",s.people[c.actor]?.general)?.key===c.name)
    return v?.stage==="send"&&v.owner===c.actor&&reserveById(v.id).key===c.name;
  if(!v)return true;
  if(v.stage==="send")return false;
  const prior=v.stage==="seal"?"name":v.stage==="reply"?"consent":v.stage==="inspect"?"reply":
    v.stage==="return"?"show":v.stage==="price"&&v.selected.length?"price":undefined;
  if(!prior)return true;
  if(!w||w.id!==v.id||w.owner!==v.owner||w.stage!==prior||c.kind!==0)return false;
  const row=w.menu[c.choice];
  return !!row?.length&&(prior==="name"?row[0]===v.ref:prior==="price"?row[0]>0:row[0]===1);
}
export function reserveMatches(s:Frame,t:Frame,c:Command){
  const w=s.pilot.reserve,v=t.pilot.reserve;
  if(!reachable(s,t,c)||v&&!valid(t,v)||!w&&t.pilot.reserveCue)return false;
  let named=s.pilot.namedCards??[],polarity=s.pilot.polarity??[],pledges=s.pilot.pledges??[];
  const flags=s.flags.filter(exceptionFlag);
  if(w){
    if(c.kind!==0||c.actor!==s.actor||!valid(s,w))return false;
    const a=reserveById(w.id),xs=w.menu[c.choice];
    if(!xs||!checkOutcome(s,t,w,a,xs))return false;
    const {owner,stage,target}=w;
    if(xs.length){
      if(stage==="seal")named=[...named,[owner,xs[0]-1,w.ref]];
      if(stage==="cut")named=named.filter(r=>r[1]!==w.selected[0]);
      if(stage==="send")polarity=[...polarity,owner].sort((x,y)=>x-y);
      if(stage==="return"){
        polarity=polarity.filter(x=>x!==owner);
        pledges=[...pledges,{owner,receiver:target,card:xs[0]-1,turn:s.turn,lost:false}];
      }
      if(a.trigger==="beforeHit"&&stage==="reply"&&xs[0]===2){
        const flag=a.prevent[4]+target;
        if(!flags.includes(flag))flags.push(flag);
      }
    }
  }
  if(!same(named.filter(r=>t.people[r[0]].life!==2),t.pilot.namedCards??[])||!eq(polarity,t.pilot.polarity??[])||
    !eq(t.turn===s.turn?flags:[],t.flags.filter(exceptionFlag)))return false;
  const retained=t.pilot.pledges??[],active=pledges.filter(r=>r.turn===t.turn);
  if(t.result!==0&&!retained.length)return true;
  return retained.length===active.length&&retained.every((r,i)=>{
    const old=active[i];
    return old.owner===r.owner&&old.receiver===r.receiver&&old.card===r.card&&r.turn===old.turn&&r.lost===pledgeMoves(t,old);
  });
}
