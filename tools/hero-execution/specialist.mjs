// Inspect only committed transitions. Reports contain quantities and seat
// numbers. The private choices, cards and replay projection stay local.
import {productionCatalog} from "../../engine/skill-dsl/catalog.ts";
import {has} from "../../engine/abilities/loadout.ts";
import {command} from "../../engine/kernel.ts";
import {sameData} from "../../engine/same-data.ts";
import {hand,gear,deck,table,trash} from "../../engine/movement.ts";
import {actionResult,eventResult,silentEvent} from "./specialist-events.mjs";
import {ledgerResult} from "./specialist-ledgers.mjs";
import {windowResult} from "./specialist-windows.mjs";
import {deliveredDraw} from "./receipts.mjs";
export {specialistCases} from "./specialist-fixtures.mjs";

const installed=new Map(),byId=new Map();
for(const h of productionCatalog.heroes)for(const s of h.skills)for(const p of s.programs){
  if(["query","library","rule"].includes(p.kind))continue;
  const a=p.executable,binding={family:p.kind,a};
  const group=installed.get(h.versionKey)??new Map();
  group.set(s.key,binding);
  installed.set(h.versionKey,group);
  byId.set(a.id,binding);
}

function holder({before,after},owner,a){
  const p=before.players[owner],t=after.players[owner];
  if(t?.general?.versionKey!==a.versionKey||!t.general.skills.includes(a.key))return false;
  // Suppression is checked before a command can change it. The last
  // draft pick receives its printed capabilities on this decision.
  if(before.draft&&!p.general)return owner===before.prompt.actor&&has(t,a.key);
  return p.general?.versionKey===a.versionKey&&p.life!=="dead"&&has(p,a.key);
}
function matches(e,owner,a){
  if(e?.type!=="skill"||e.actor!==owner||e.name!==(a.title??a.key))return false;
  if(!a.title)return !e.origin;
  const o=e.origin;
  return o?.sourceId==="printed"&&o.versionKey===a.versionKey&&
    a.key===o.versionKey+"/"+o.skillId&&!!o.branchId;
}

// Presence in a hand alone does not establish a transfer. Match the exact
// route on this revision, including its material when the choice identified it.
function evidence(ctx){
  const {before,prior,next,action,events}=ctx;
  const steps=action.type==="choose"&&before.prompt?.kind==="pick"?
    before.prompt.options[action.index]?.steps??[]:[];
  const route=(src,dst,id)=>next.transfers.some(t=>t.src===src&&t.dst===dst&&(id==null||t.id===id));
  const sent=(owner,dst,id)=>route(hand(owner),dst,id)||route(gear(owner),dst,id);
  const paid=(owner,ids)=>ids?.length>0&&ids.every(id=>Number.isSafeInteger(id)&&sent(owner,trash,id));
  const hit=(type,actor,check=()=>true)=>events.find(e=>e.type===type&&e.actor===actor&&check(e));
  const draw=(actor,count,at)=>deliveredDraw(ctx,actor,count,at);
  const judge=actor=>hit("judge",actor,e=>route(deck,table,e.card));
  const used=actor=>hit("play",actor,e=>sent(actor,table,e.card))||
    hit("respond",actor,e=>sent(actor,table,e.card));
  return {...ctx,steps,step:steps[0],from:prior.pilot,to:next.pilot,route,sent,paid,hit,draw,judge,used};
}

export function observe(ctx){
  const {before,after,view,prior,next,cmd,action,events,emit}=ctx;
  if(!events.some(e=>e.type==="skill")&&action.type!=="choose")return;
  if(after.draft||after.revision!==before.revision+1||before.revision!==prior.revision||
    after.revision!==next.revision||action.at!==before.revision||action.actor!==before.prompt?.actor||
    prior.actor!==action.actor||view.viewer!==action.actor||!view.actions.some(a=>sameData(a,action))||
    !sameData(cmd,command(action))||!sameData(after.transfers,next.transfers)||
    events.length!==after.sequence-before.sequence||
    events.some((e,i)=>e.seq!==before.sequence+i+1||!sameData(e,after.events.at(i-events.length))))return;
  const x=evidence(ctx),{step}=x;
  function accept(binding,owner,cue){
    if(!binding)return;
    const {a,family}=binding;
    if(!holder(ctx,owner,a)||!matches(cue,owner,a))return;
    const branch=cue.origin?.branchId;
    const c={...x,a,family,owner,cue,branch};
    const result=family==="action"?actionResult(c):family==="event"?eventResult(c):
      ledgerResult(c)??windowResult(c);
    if(result)emit({id:a.id,owner,seq:cue.seq,...(branch?{branch}:{}),...result});
  }
  for(const e of events){
    if(e.type!=="skill"||e.seq<=before.sequence||e.seq>after.sequence)continue;
    const v=after.players[e.actor]?.general?.versionKey;
    const key=e.origin?v+"/"+e.origin.skillId:e.name;
    accept(installed.get(v)?.get(key),e.actor,e);
  }
  if(!step)return;
  // These continuations announce on an earlier revision. Follow the typed
  // program and owner into the paid choice, without counting a mere offer.
  if(step.kind==="programStep"&&step.answer||step.kind==="challenge"&&step.stage==="peer"||
    step.kind==="donate"&&step.stage==="send"||step.kind==="collection"&&step.stage==="show"||
    step.kind==="strikeChoice"&&step.stage==="obtain"){
    const b=byId.get(step.id),who=step.owner??step.actor;
    if(b&&!events.some(e=>matches(e,who,b.a))){
      const cue=before.events.findLast(e=>e.turn===before.turn.number&&matches(e,who,b.a));
      if(cue)accept(b,who,cue);
    }
  }
  // The original event language permits a choice with no announcement.
  // Resolve that case only via the installed holder and a concrete result.
  const owner=action.actor,group=installed.get(before.players[owner]?.general?.versionKey);
  if(group)for(const {a,family} of group.values())if(family==="event"&&!a.title&&holder(ctx,owner,a)){
    const result=silentEvent({...x,a,owner});
    if(result)emit({id:a.id,owner,...result});
  }
}
