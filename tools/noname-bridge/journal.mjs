// SPDX-License-Identifier: GPL-3.0-only
// Original transport/replay boundary; neither a Noname runtime nor a rules checker.
import {createHash,createHmac,randomBytes} from "node:crypto";
export const NONAME_SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280";
const SCHEMA="opensha/noname-choice-journal/1";
const copy=x=>JSON.parse(JSON.stringify(x));
const own=(x,k)=>Object.hasOwn(x,k);
const fail=msg=>{throw new Error(msg)};
const check=(yes,msg)=>{if(!yes)fail(msg)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const atom=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
const exact=(x,keys)=>{check(x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k)),"invalid fields");};
const distinct=xs=>new Set(xs).size===xs.length;
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const auth=(secret,x)=>createHmac("sha256",Buffer.from(secret,"hex")).update(JSON.stringify(x)).digest("hex");
const initial=(match,seats,secret)=>({match,seats,secret,revision:0,next:1,stack:[],events:[],publicFacts:[]});
const stamp=(s,e)=>auth(s.secret,["choice",s.match,e.id,e.owner,s.revision]);
const seat=(s,x)=>nat(x)&&x<s.seats;
const current=s=>s.events.find(e=>e.id===s.stack.at(-1));
function base(s,data,keys){
 exact(data,["match","revision",...keys]);
 check(data.match===s.match&&data.revision===s.revision,"stale or foreign revision");
}
function event(s,id){
 const e=current(s);check(e&&e.id===id,"event not current");return e;
}
function opt(s,e,o,index){
 exact(o,["accepted","cards","targets","control"]);
 check(typeof o.accepted==="boolean"&&Array.isArray(o.cards)&&Array.isArray(o.targets)&&o.cards.length<=64&&o.targets.length<=s.seats,"invalid option");
 const cards=o.cards.map(c=>{
  exact(c,["id","owner","zone"]);
  check(atom(c.id)&&c.owner===e.owner&&["hand","equipment","storage"].includes(c.zone),"foreign or unsupported physical source");
  return {id:c.id,owner:c.owner,zone:c.zone};
 });
 check(distinct(cards.map(c=>c.id))&&distinct(o.targets)&&o.targets.every(x=>seat(s,x)),"duplicate/invalid physical or target selection");
 check(o.control===null||atom(o.control),"invalid control token");
 check(o.accepted||(!cards.length&&!o.targets.length&&o.control===null),"decline must be empty");
 return {id:"o"+index,accepted:o.accepted,cards,targets:[...o.targets],control:o.control};
}
function matchResult(o,r){
 exact(r,["bool","cards","targets","control"]);
 check(typeof r.bool==="boolean"&&Array.isArray(r.cards)&&Array.isArray(r.targets),"invalid physical result");
 return r.bool===o.accepted&&same(r.cards,o.cards.map(c=>c.id))&&same(r.targets,o.targets)&&r.control===o.control;
}
function apply(prev,kind,d){
 const s=copy(prev);
 switch(kind){
 case "open": {
  base(s,d,["parent","owner","name"]);
  const p=current(s);
  check(d.parent===(p?.id??null)&&(!p?.choice||p.choice.status==="confirmed"),"invalid parent or pending choice");
  check(seat(s,d.owner)&&atom(d.name),"invalid event owner or name");
  const id="e-"+auth(s.secret,["event",s.match,s.next++]);
  s.events.push({id,parent:d.parent,owner:d.owner,name:d.name,closed:false,choice:null,revealed:[]});s.stack.push(id);
  break;
 }
 case "offer": {
  base(s,d,["event","options"]);
  const e=event(s,d.event);check(!e.choice,"choice already opened");
  check(Array.isArray(d.options)&&d.options.length>0&&d.options.length<=256,"invalid option list");
  const options=d.options.map((o,i)=>opt(s,e,o,i));
  check(distinct(options.map(({id,...o})=>JSON.stringify(o)))&&options.filter(o=>!o.accepted).length<=1,"duplicate choice");
  const physical=new Map();
  for(const o of options)for(const c of o.cards){const old=physical.get(c.id);check(!old||same(old,c),"conflicting physical identity");physical.set(c.id,c);}
  e.choice={status:"offered",options,selected:null,result:null};
  break;
 }
 case "submit": {
  base(s,d,["event","actor","option"]);
  const e=event(s,d.event),c=e.choice;
  check(seat(s,d.actor)&&e.owner===d.actor&&c?.status==="offered","wrong actor or choice not open");
  check(c.options.some(x=>x.id===d.option),"unknown menu token");
  c.selected=d.option;c.status="submitted";break;
 }
 case "confirm": {
  base(s,d,["event","actor","result"]);
  const e=event(s,d.event),c=e.choice;
  check(seat(s,d.actor)&&e.owner===d.actor&&c?.status==="submitted","wrong result actor or unresolved choice");
  const o=c.options.find(x=>x.id===c.selected);
  check(matchResult(o,d.result),"native result differs from submitted option");
  c.result=copy(d.result);c.status="confirmed";break;
 }
 case "reveal": {
  base(s,d,["event","actor","cards"]);
  const e=event(s,d.event),c=e.choice;
  check(e.owner===d.actor&&c?.status==="confirmed"&&c.result.bool,"wrong reveal actor or unconfirmed selection");
  check(Array.isArray(d.cards)&&d.cards.length>0&&distinct(d.cards)&&d.cards.every(id=>c.result.cards.includes(id)&&!e.revealed.includes(id)),"unconfirmed or repeated physical reveal");
  e.revealed.push(...d.cards);
  // No private event identity, name, options, revision, or inferred card-use action reaches viewers.
  s.publicFacts.push({seq:s.publicFacts.length+1,kind:"selected-cards-revealed",owner:e.owner,cards:[...d.cards]});
  break;
 }
 case "close": {
  base(s,d,["event"]);
  const e=event(s,d.event);check(!e.choice||e.choice.status==="confirmed","cannot close unresolved choice");
  e.closed=true;s.stack.pop();break;
 }
 default: fail("unsupported journal operation");
 }
 s.revision++;return s;
}
function config(match,seats,secret){
 check(atom(match)&&nat(seats)&&seats>=2&&seats<=16,"invalid match or seats");
 check(typeof secret==="string"&&/^[a-f0-9]{64}$/.test(secret),"invalid trusted match key");
 return {schema:SCHEMA,source:NONAME_SOURCE,match,seats,secret};
}
export class NonameChoiceJournal{
 #cfg;#state;#entries;#head;
 constructor(match,seats,secret=randomBytes(32).toString("hex")){
  this.#cfg=config(match,seats,secret);this.#state=initial(match,seats,secret);this.#entries=[];this.#head=hash(this.#cfg);
 }
 get revision(){return this.#state.revision;}
 #commit(kind,data){
  check(this.#entries.length<100000,"journal capacity exceeded");
  const payload=copy(data),next=apply(this.#state,kind,payload);
  const entry={revision:next.revision,kind,data:payload};
  const head=hash({previous:this.#head,entry});
  this.#state=next;this.#entries.push(entry);this.#head=head;
 }
 // These methods are trusted adapter entry points, not remote player RPCs.
 open(data){this.#commit("open",data);return current(this.#state).id;}
 offer(data){this.#commit("offer",data);}
 confirm(data){this.#commit("confirm",data);}
 reveal(data){this.#commit("reveal",data);}
 close(data){this.#commit("close",data);}
 // The trusted transport binds actor from the session, not from a request field.
 submit(actor,request){
  exact(request,["match","stamp","event","option"]);
  const s=this.#state;check(request.match===s.match,"stale or foreign revision");const e=event(s,request.event);
  check(e.owner===actor,"wrong actor");check(e.choice?.status==="offered","choice not open");check(request.stamp===stamp(s,e),"stale or foreign revision");
  this.#commit("submit",{match:request.match,revision:s.revision,event:request.event,actor,option:request.option});
 }
 // Host-only persistent journal. Contains all private decisions; never deliver it to clients.
 trustedSnapshot(){return copy({...this.#cfg,entries:this.#entries,head:this.#head});}
 view(viewer=null){
  check(viewer===null||seat(this.#state,viewer),"invalid viewer");
  const s=this.#state,e=current(s),c=e?.choice;
  const out={match:s.match,publicFacts:copy(s.publicFacts)};
  if(viewer!==null&&e?.owner===viewer&&c){
   out.privateChoice={event:e.id,status:c.status};
   if(c.status==="offered")out.privateChoice.stamp=stamp(s,e);
   if(c.status==="offered")out.privateChoice.options=copy(c.options);
   if(c.status==="submitted")out.privateChoice.selected=c.selected;
   if(c.status==="confirmed")out.privateChoice.result=copy(c.result);
  }
  return out;
 }
 static restore(snapshot){
  exact(snapshot,["schema","source","match","seats","secret","entries","head"]);
  const fresh=new NonameChoiceJournal(snapshot.match,snapshot.seats,snapshot.secret);
  check(snapshot.schema===SCHEMA&&snapshot.source===NONAME_SOURCE&&Array.isArray(snapshot.entries)&&snapshot.entries.length<=100000,"unsupported snapshot");
  for(const entry of snapshot.entries){
   exact(entry,["revision","kind","data"]);
   check(entry.revision===fresh.revision+1,"invalid replay revision");
   fresh.#commit(entry.kind,entry.data);
  }
  check(fresh.#head===snapshot.head,"snapshot digest mismatch");
  return fresh;
 }
}
