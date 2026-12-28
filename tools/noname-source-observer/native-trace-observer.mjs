// SPDX-License-Identifier: GPL-3.0-only
// Read-only native event observation; deliberately no engine/choice/RNG policy.
export const SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280";
const SCHEMA="opensha/noname-observed-trace/1",CHANNEL="Noname.Game.Event.Changed";
const check=(v,msg)=>{if(!v)throw new Error(msg)};
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const atom=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x);
const exact=(x,keys)=>check(x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)),"unexpected trace fields");
const copy=x=>JSON.parse(JSON.stringify(x));
const ownSeat=(n,x)=>nat(x)&&x<n;
const saneName=x=>{check(atom(x),"unsupported native event name");return x;};
const validMatch=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const validKey=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const array=x=>Array.isArray(x);
function actorOf(seats,seatOf,p){
 if(p==null)return null;const seat=seatOf(p);check(ownSeat(seats,seat),"unmapped native actor");return seat;
}
export function observeNative({match,seats,announce,historyRead,seatOf,isEvent}){
 check(validMatch(match)&&nat(seats)&&seats>=2&&seats<=16,"invalid match");
 check(announce&&typeof announce.subscribe==="function"&&typeof announce.unsubscribe==="function"&&typeof historyRead==="function"&&typeof seatOf==="function"&&typeof isEvent==="function","native observer context required");
 let switches=[],error=null,stopped=false;
 function listener(values){
  // Do not call content or mutate the native event. Contain observation failure.
  if(stopped||error)return;
  try{
   check(array(values)&&values.length===2,"unexpected native announcement");
   for(const e of values)check(e==null||isEvent(e),"non-event announcement");
   check(switches.length<30000,"observer capacity");
   switches.push({active:values[0]??null,previous:values[1]??null});
  }catch(e){error=String(e);}
 }
 announce.subscribe(CHANNEL,listener);
 return {
  finish(){
   check(!stopped,"observer already finalized");stopped=true;announce.unsubscribe(CHANNEL,listener);
   try{
    check(!error,"observer failed: "+error);
    const history=historyRead();
    check(array(history)&&history.length>0&&history.length<=10000&&new Set(history).size===history.length&&history.every(isEvent),"invalid actual native history");
    const ids=new Map(history.map((e,i)=>[e,i+1]));
    const eventId=e=>{if(e==null)return null;const id=ids.get(e);check(id!==undefined,"announcement or parent not in actual history");return id;};
    const events=history.map(e=>({event:eventId(e),parent:eventId(e.parent),actor:actorOf(seats,seatOf,e.player),sourceActor:actorOf(seats,seatOf,e.source),name:saneName(e.name),finished:e.finished===true,nativeCancelled:e.name==="trigger"&&e.result==="cancelled"}));
    const transitions=switches.map((r,i)=>({order:i+1,active:eventId(r.active),previous:eventId(r.previous)}));
    const observed=new Set(transitions.flatMap(x=>[x.active,x.previous]));check(events.every(e=>observed.has(e.event)),"native start not observed");
    const choices=[],actions=[],costs=[];
    for(const e of history){
     const record=events[eventId(e)-1],actor=record.actor;
     if(e.name==="chooseControl"){
      check(actor!==null&&array(e.controls)&&e.controls.length>0&&e.controls.length<=256&&e.controls.every(atom),"unsupported control selection");
      const result=e.result;
      check(e.finished===true&&result&&nat(result.index)&&result.index<e.controls.length&&result.control===e.controls[result.index],"unresolved or ambiguous native control result");
      choices.push({event:record.event,actor,options:[...e.controls],index:result.index,selected:result.control});
     }
     if(e.name==="trigger"){
      check(actor!==null&&atom(e.skill)&&record.finished,"unsupported native trigger");
      check(array(e.childEvents),"native trigger child relation missing");
      const content=e.childEvents.filter(x=>x.parent===e&&x.name===e.skill);
      check(content.length<=1,"ambiguous native skill content");
      const contentId=content.length?eventId(content[0]):null;
      const cancelled=e.result==="cancelled";
      check(!cancelled||contentId===null,"cancelled trigger also has content");
      check(contentId===null||events[contentId-1].actor===actor&&events[contentId-1].finished,"unfinished or wrong-owner content");
      actions.push({event:record.event,actor,skill:e.skill,status:cancelled?"cancelled":contentId===null?"no-content":"content-finished",content:contentId});
     }
     if(e.name.endsWith("_cost")&&e.parent?.name==="trigger"){
      check(actor!==null&&record.finished&&e.result&&typeof e.result.bool==="boolean","unsupported cost result");
      costs.push({event:record.event,actor,accepted:e.result.bool});
     }
    }
    const trace={schema:SCHEMA,source:SOURCE,match,seats,events,transitions,actions,choices,costs};
    validateTrace(trace);return copy(trace);
   }finally{switches=[];}
  },
  stop(){if(!stopped){stopped=true;announce.unsubscribe(CHANNEL,listener);}switches=[];}
 };
}
export function validateTrace(trace){
 exact(trace,["schema","source","match","seats","events","transitions","actions","choices","costs"]);
 check(trace.schema===SCHEMA&&trace.source===SOURCE&&validMatch(trace.match)&&nat(trace.seats)&&trace.seats>=2&&trace.seats<=16,"invalid trace scope");
 const {events,transitions,actions,choices,costs,seats}=trace;
 check([events,transitions,actions,choices,costs].every(array)&&events.length>0&&events.length<=10000&&transitions.length<=30000,"invalid trace lists");
 const id=x=>nat(x)&&x>=1&&x<=events.length;
 const seat=x=>x===null||ownSeat(seats,x);
 for(const [i,e] of events.entries()){
  exact(e,["event","parent","actor","sourceActor","name","finished","nativeCancelled"]);
  check(e.event===i+1&&(e.parent===null||id(e.parent)&&e.parent<e.event)&&seat(e.actor)&&seat(e.sourceActor)&&atom(e.name)&&typeof e.finished==="boolean"&&typeof e.nativeCancelled==="boolean"&&(!e.nativeCancelled||e.name==="trigger"),"invalid event identity or parent");
 }
 const seen=new Set();
 for(const [i,t] of transitions.entries()){
  exact(t,["order","active","previous"]);
  check(t.order===i+1&&(t.active===null||id(t.active))&&(t.previous===null||id(t.previous)),"invalid transition");
  if(t.active!==null)seen.add(t.active);if(t.previous!==null)seen.add(t.previous);
 }
 check(events.every(e=>seen.has(e.event)),"missing event observation");
 const owner=(r,name)=>{check(id(r.event)&&ownSeat(seats,r.actor)&&events[r.event-1].actor===r.actor&&events[r.event-1].name===name&&events[r.event-1].finished,"invalid observed owner or event");};
 for(const list of [actions,choices,costs])check(new Set(list.map(x=>x.event)).size===list.length,"duplicate observed record");
 for(const a of actions){
  exact(a,["event","actor","skill","status","content"]);owner(a,"trigger");
  check(atom(a.skill)&&["cancelled","no-content","content-finished"].includes(a.status)&&(a.status==="cancelled")===events[a.event-1].nativeCancelled,"invalid action status");
  const children=events.filter(e=>e.parent===a.event&&e.name===a.skill);
  if(a.status==="content-finished"){
   check(id(a.content)&&events[a.content-1].parent===a.event&&events[a.content-1].actor===a.actor&&events[a.content-1].name===a.skill&&events[a.content-1].finished&&children.length===1&&children[0].event===a.content,"invalid content identity");
  }else check(a.content===null&&children.length===0,"non-content action cannot cite or hide content");
 }
 for(const q of choices){
  exact(q,["event","actor","options","index","selected"]);owner(q,"chooseControl");
  check(array(q.options)&&q.options.length>0&&q.options.length<=256&&q.options.every(atom)&&nat(q.index)&&q.options[q.index]===q.selected,"invalid choice result");
 }
 for(const c of costs){
  exact(c,["event","actor","accepted"]);
  check(id(c.event)&&events[c.event-1].name.endsWith("_cost"),"invalid cost event");
  owner(c,events[c.event-1].name);const parent=events[c.event-1].parent;
  check(id(parent)&&events[parent-1].name==="trigger"&&events[parent-1].actor===c.actor&&typeof c.accepted==="boolean","invalid cost owner");
  const a=actions.find(x=>x.event===parent);check(a&&(!c.accepted?a.status!=="content-finished":true),"rejected cost cannot have finished content");
 }
 check(events.filter(e=>e.name==="trigger").every(e=>actions.some(a=>a.event===e.event))&&events.filter(e=>e.name==="chooseControl").every(e=>choices.some(q=>q.event===e.event))&&events.filter(e=>e.name.endsWith("_cost")&&e.parent!==null&&events[e.parent-1].name==="trigger").every(e=>costs.some(c=>c.event===e.event)),"missing observed record");
 return true;
}
// Host retains its match key separately; raw journals are trusted/private only.
// There is no source-public disclosure in this narrow fixture, so none is inferred.
export async function viewTrace(trace,viewer,keyHex){
 validateTrace(trace);
 check(viewer===null||ownSeat(trace.seats,viewer),"invalid viewer");
 const out={match:trace.match,publicActions:[]};
 if(viewer===null)return out;
 check(validKey(keyHex),"missing match projection key");
 const bytes=new Uint8Array(keyHex.match(/../g).map(x=>parseInt(x,16)));
 const key=await crypto.subtle.importKey("raw",bytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const owned=trace.events.filter(e=>e.actor===viewer),tokens=new Map();
 for(const e of owned){
  const message=new TextEncoder().encode(JSON.stringify(["observer-event",trace.match,viewer,e.event]));
  const digest=new Uint8Array(await crypto.subtle.sign("HMAC",key,message));
  tokens.set(e.event,"v-"+Array.from(digest,x=>x.toString(16).padStart(2,"0")).join(""));
 }
 const token=id=>tokens.get(id)??null;
 out.private={
  events:owned.map((e,i)=>({order:i+1,event:token(e.event),parent:token(e.parent),actor:viewer,name:e.name,finished:e.finished})),
  choices:trace.choices.filter(q=>q.actor===viewer).map(q=>({event:token(q.event),options:[...q.options],index:q.index,selected:q.selected})),
  actions:trace.actions.filter(a=>a.actor===viewer).map(a=>({event:token(a.event),skill:a.skill,status:a.status,content:token(a.content)})),
  costs:trace.costs.filter(c=>c.actor===viewer).map(c=>({event:token(c.event),accepted:c.accepted}))
 };
 return out;
}
