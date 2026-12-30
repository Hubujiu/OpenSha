import type {Frame,Command} from "../kernel.ts";
import type {Game,Effect} from "../model.ts";
import type {CollectionProgram,Discount,Visit} from "../skill-dsl/collections.ts";
import type {CollectionNote} from "./collections.ts";
import {collectionById,discountFor,visitFor,visitSeats,receiveSuit,discountPrice,
  distanceFlag,absentFamily,countExits,removeHeld} from "../skill-dsl/collection-book.ts";
import {collectionPrograms} from "../skill-dsl/installed.ts";
import {visible,threatensAfter} from "../intent.ts";
import {prohibits} from "./queries.ts";
import {hand,gear,trash,deck} from "../movement.ts";
import {catalog} from "../generated.ts";

type Window={id:number;owner:number;stage:string;cost:number;selected:number[];seats:number[];choices:number[]};
type Proof={collection?:Window;collectionNotes?:CollectionNote[]};
const same=(xs:readonly number[],ys:readonly number[])=>xs.length===ys.length&&xs.every((n,i)=>n===ys[i]);
const unique=(ids:readonly number[])=>new Set(ids).size===ids.length;
const menu=(s:Frame)=>s.pilot.collection;
const live=(s:Frame)=>s.people.flatMap((p,i)=>p.life===0?[i]:[]);
const pool=(s:Frame)=>[...s.people[s.owner].hand,...s.people[s.owner].equipment];

export function collectionView(g:Game,first?:Effect):Proof{
  const proof:Proof={};
  if(g.collectionNotes?.length){
    for(const note of g.collectionNotes){
      const a=collectionById(note.id);
      if(!a||g.players[note.actor]?.general?.versionKey!==a.versionKey)throw Error("Unknown collection owner");
      if(note.branch){
        const e=g.events.findLast(v=>v.seq===note.seq);
        if(e?.type!=="skill"||e.actor!==note.actor||e.origin?.versionKey!==a.versionKey||
          e.origin.sourceId!=="printed"||a.key!==a.versionKey+"/"+e.origin.skillId||
          note.branch!==e.origin.branchId)throw Error("Detached collection cue");
      }else{
        const e=g.events.find(v=>v.seq>note.seq&&v.type==="play"&&v.actor===note.actor);
        if(a.collection!=="discount"||e?.type!=="play"||e.as!==a.offer[3]||
          e.target!==note.seats[0]||e.extra?.length)throw Error("Detached offered attack");
      }
    }
    proof.collectionNotes=g.collectionNotes;
  }
  const p=g.prompt;
  if(first?.kind!=="collection"){
    const job=g.stack.find(e=>e.kind==="collection"&&e.stage==="visit"&&e.remaining.length);
    if(job?.kind==="collection"&&job.stage==="visit")proof.collection={id:job.id,owner:job.actor,
      stage:"pending",cost:0,selected:[],seats:[...job.remaining],choices:[]};
    const offer=g.stack.find(e=>e.kind==="collection"&&e.stage==="offer");
    if(offer?.kind==="collection"){
      if(job)throw Error("Conflicting collection continuations");
      proof.collection={id:offer.id,owner:offer.actor,stage:"pending",cost:0,selected:[],seats:[],choices:[]};
    }
    return proof;
  }
  if(p?.kind!=="pick")throw Error("Missing collection ballot");
  const {actor:owner,id,stage}=first,w:Window={id,owner,stage,cost:0,selected:[],seats:[],choices:[]};
  if(first.stage==="show")w.seats=[...first.remaining];
  if(first.stage==="pay"){w.cost=first.cost;w.selected=first.selected.slice(0,-1);}
  const optional=stage==="start"||stage==="target";
  for(const [i,o] of p.options.entries()){
    if(optional&&i===p.options.length-1&&o.steps.length===0)continue;
    const v=o.steps[0];
    if(o.steps.length!==1||v.kind!=="collection"||v.stage!==stage||v.actor!==owner||v.id!==id)
      throw Error("Mixed collection menu");
    if(v.stage==="start"&&v.first===o.target)w.choices.push(v.first);
    else if(v.stage==="target"&&v.target===o.target)w.choices.push(v.target);
    else if(v.stage==="show"&&v.card===o.card&&same(v.remaining,w.seats))w.choices.push(v.card);
    else if(v.stage==="pay"&&v.cost===w.cost&&same(v.selected.slice(0,-1),w.selected)&&
      v.selected.at(-1)===o.card&&o.card!=null)w.choices.push(o.card);
    else throw Error("Unbound collection option");
  }
  proof.collection=w;
  return proof;
}

function targets(s:Frame){
  return s.people.flatMap((p,i)=>i!==s.owner&&p.life===0&&
    !prohibits(visible(s,p,i),"决斗","challenge",p.hand.length)&&threatensAfter(s,s.owner,i,[])?[i]:[]);
}
function valid(s:Frame){
  const w=menu(s);
  for(const [i,p] of s.people.entries()){
    if(p.heldExempt){
      const a=visitFor(p.general);
      if(!a||s.owner!==i||!p.heldExempt.length||!unique(p.heldExempt)||
        !p.heldExempt.every(k=>p.hand.includes(k)&&receiveSuit(a,catalog[k][2])))return false;
    }
    if(p.equipmentExits!==undefined){
      const a=discountFor(p.general);
      if(!a||!Number.isSafeInteger(p.equipmentExits)||p.equipmentExits<1||p.equipmentExits>a.cost[2])return false;
    }
  }
  if(!w)return true;
  const p=s.people[w.owner],a=collectionById(w.id);
  if(!a||w.owner!==s.owner||p?.general!==a.versionKey||p.life!==0||!visible(s,p,w.owner).includes(a.key)||
    s.prompt!==2||!unique(w.choices)||!unique(w.seats))return false;
  if(a.collection==="visit"){
    if(s.phase!==0||w.cost||w.selected.length||!w.seats.every(i=>i!==w.owner&&s.people[i]))return false;
    if(w.stage==="start")return s.actor===w.owner&&!w.seats.length&&s.count===w.choices.length+1&&
      w.choices.length>1&&same(w.choices,live(s));
    if(w.stage==="pending")return w.seats.length>0&&!w.choices.length;
    return w.stage==="show"&&w.seats[0]===s.actor&&s.people[s.actor].life===0&&s.count>0&&
      w.choices.length===s.count&&same(w.choices,s.people[s.actor].hand);
  }
  if(s.phase!==3||!s.flags.includes(a.key)||w.seats.length)return false;
  if(w.stage==="pending")return !w.cost&&!w.selected.length&&!w.choices.length&&
    s.pilot.reward?.stage==="aid"&&s.pilot.reward.owner===s.actor&&s.people[s.actor]?.aiding&&
    p.changes.some(d=>d.kind===2&&d.amount>0)&&
    s.transfers.some(m=>m.src===gear(w.owner)&&m.dst===trash&&catalog[m.id]?.[0]==="白银狮子");
  if(w.owner!==s.actor)return false;
  if(w.stage==="target")return !w.cost&&!w.selected.length&&s.count===w.choices.length+1&&w.choices.length>0&&
    same(s.followUps,w.choices.map((_,i)=>i))&&same(w.choices,targets(s));
  const owned=pool(s);
  return w.stage==="pay"&&s.count===w.choices.length&&w.cost>w.selected.length&&
    w.cost===discountPrice(a,p.equipmentExits??0,owned.length)&&unique(w.selected)&&
    w.selected.every(i=>owned.includes(i))&&same(w.choices,owned.filter(i=>!w.selected.includes(i)));
}

type Expected=Omit<CollectionNote,"seq">;
function record(a:CollectionProgram,actor:number,branch:string,seats:number[]=[],cards:number[]=[]):Expected{
  return {id:a.id,actor,branch,seats,cards};
}
function trackVisit(s:Frame,t:Frame,c:Command,a:Visit,expected:Expected[]){
  const before=menu(s),after=menu(t);
  const w=before?.id===a.id?before:undefined,n=after?.id===a.id?after:undefined;
  const h=t.people.findIndex(p=>p.general===a.versionKey);
  if(h<0)return !n&&!w;
  let rest:number[]=[],gain:number|undefined;
  if(w){
    const chosen=w.choices[c.choice];
    if(w.stage==="start"){
      if(chosen!==undefined){
        expected.push(record(a,h,a.cue,[chosen]));
        rest=visitSeats(a,live(s),h,chosen);
      }
    }else if(w.stage==="show"){
      const m=t.transfers[0],take=receiveSuit(a,catalog[chosen][2]);
      if(!m||m.id!==chosen||m.src!==hand(s.actor)||m.dst!==(take?hand(h):trash)||m.bottom)return false;
      if(take)gain=chosen;
      rest=w.seats.slice(1);
    }else rest=w.seats;
  }
  const index=rest.findIndex(i=>s.people[i].life===0&&s.people[i].hand.length>0);
  const remaining=index<0?[]:rest.slice(index);
  if(n?.stage==="pending"){
    if(t.turn!==s.turn||!same(n.seats,rest))return false;
  }else if(t.turn===s.turn&&t.phase===0){
    if((n?.stage==="show")!==(remaining.length>0)||n?.stage==="show"&&!same(remaining,n.seats))return false;
  }else if(!t.result&&remaining.length||n?.stage==="show"&&t.turn===s.turn)return false;
  if(w&&n?.stage==="start"&&s.turn===t.turn)return false;
  let kept=s.people[h].heldExempt??[];
  for(const [i,m] of t.transfers.entries()){
    if(m.src===hand(h)&&m.dst!==m.src)kept=removeHeld(kept,m.id);
    if(!i&&gain!==undefined)kept=[...kept,gain];
  }
  return same(t.people[h].heldExempt??[],s.turn===t.turn?kept:[]);
}
function trackDiscount(s:Frame,t:Frame,c:Command,a:Discount,expected:Expected[]){
  const before=menu(s),after=menu(t),range=distanceFlag(a);
  const w=before?.id===a.id?before:undefined,n=after?.id===a.id?after:undefined;
  const i=t.people.findIndex(p=>p.general===a.versionKey);
  const activate=c.kind===1&&c.name===a.key;
  if(i<0)return !activate&&!w&&!n&&!t.flags.includes(a.key)&&!t.flags.includes(range);
  const prev=s.people[i].equipmentExits??0;
  const exits=t.transfers.filter(m=>m.src===gear(i)&&m.src!==m.dst).length;
  if((t.people[i].equipmentExits??0)!==countExits(a,prev,exits))return false;
  if(t.flags.includes(a.key)!==(s.turn===t.turn&&(s.flags.includes(a.key)||activate)))return false;
  let paid:number[]|undefined;
  if(activate){
    if(w||s.actor!==i||s.owner!==i||s.phase!==3||s.flags.includes(a.key)||!visible(s,s.people[i],i).includes(a.key))return false;
    const count=Math.min(a.draw[1],s.draw.length+s.discard.length);
    const draws=t.transfers.filter(m=>m.src===deck&&m.dst===hand(i));
    if(draws.length!==count&&!t.result||draws.some(x=>x.bottom))return false;
    expected.push(record(a,i,a.draw[2]));
    const required=discountPrice(a,prev,pool(s).length+count);
    if(!required)paid=[];
    else if(n?.stage!=="pay"||n.cost!==required||n.selected.length)return false;
  }else if(w?.stage==="pay"){
    const ids=[...w.selected,w.choices[c.choice]];
    if(ids.length<w.cost){
      if(n?.stage!=="pay"||t.turn!==s.turn||t.transfers.length||n.cost!==w.cost||!same(ids,n.selected))return false;
    }else{
      const moves=t.transfers.filter(m=>m.dst===trash&&(m.src===hand(i)||m.src===gear(i)));
      if(n?.stage==="pay"||!same(moves.map(m=>m.id),ids)||moves.some(m=>m.bottom||
        m.src!==(s.people[i].hand.includes(m.id)?hand(i):gear(i))))return false;
      paid=ids;
    }
  }else if(n?.stage==="pay")return false;
  const outcome=paid&&absentFamily(a,paid.map(k=>["基本","锦囊","延时","装备"][catalog[k][1]]));
  if(outcome)expected.push(record(a,i,outcome.branch,[],paid));
  if(t.flags.includes(range)!==(s.turn===t.turn&&(s.flags.includes(range)||!!outcome?.range)))return false;
  // Paying with healing armour can interrupt an earned attack. Hold the
  // offer across the recovery ballot, then derive its targets anew.
  const owed=!!outcome?.offer||w?.stage==="pending";
  if(owed&&(t.turn!==s.turn||t.owner!==i||t.result))return false;
  const waiting=!!outcome?.offer&&t.pilot.reward?.stage==="aid";
  if((n?.stage==="pending")!==waiting||
    (n?.stage==="target")!==(owed&&!waiting&&targets(t).length>0))return false;
  if(w?.stage==="target"){
    const target=w.choices[c.choice];
    if(t.modes.includes(3)!==(target!==undefined))return false;
    if(target!==undefined)expected.push(record(a,i,"",[target]));
  }
  return true;
}
export function collectionMatches(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t))return false;
  const w=menu(s);
  if(w&&w.stage!=="pending"&&(c.kind!==0||c.actor!==s.actor||!Number.isSafeInteger(c.choice)||c.choice<0||c.choice>=s.count))
    return false;
  const expected:Expected[]=[],notes=t.pilot.collectionNotes??[];
  for(const a of collectionPrograms){
    if(a.collection==="visit"?!trackVisit(s,t,c,a,expected):!trackDiscount(s,t,c,a,expected))return false;
  }
  return expected.length===notes.length&&expected.every((e,i)=>{
    const n=notes[i];
    return n.id===e.id&&n.actor===e.actor&&n.branch===e.branch&&n.seq>(notes[i-1]?.seq??0)&&
      same(e.seats,n.seats)&&same(e.cards,n.cards);
  });
}
