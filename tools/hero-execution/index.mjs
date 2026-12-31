import assert from "node:assert/strict";
import {productionCatalog} from "../../engine/skill-dsl/catalog.ts";
import {ruleIdentity} from "../../content/identity-pool.ts";
import {command} from "../../engine/kernel.ts";
import {observe as permissions} from "./permissions.mjs";
import {observe as specialist} from "./specialist.mjs";

export {supplements} from "./fixtures.mjs";

// Facts accompany the public map. Do not serialize control actions,
// private transfers or hidden choices. Only a committed play or response
// may identify a physical card by its public event.
const fields=new Set(["amount","as","branch","card","count","face","hand","helper","hp","mark",
  "phase","priorUses","request","seq","source","target","window","without"]);

const programs=new Map();
for(const {versionKey,skills} of productionCatalog.heroes)for(const {key,reference,programs:rows} of skills){
  for(const {kind,executable:{id}} of rows){
    assert(Number.isSafeInteger(id)&&!programs.has(id),"Missing or repeated executable ID "+id);
    const family=["query","rule","library"].includes(kind)?"permissions":"specialist";
    programs.set(id,{id,key,versionKey,material:reference.material,kind,family});
  }
}

// Every observation belongs to one real decision. A replayed cold start
// and the control menus used by the permission observer issue no credits.
export function observations({before,after,view,action,prior,next,cmd}){
  assert.equal(action.at,before.revision);
  assert.equal(before.revision,prior.revision);
  assert.equal(after.revision,next.revision);
  assert.equal(after.revision,before.revision+1);
  assert.equal(action.actor,before.prompt.actor);
  assert.equal(prior.actor,action.actor);
  assert.equal(view.viewer,action.actor);
  assert(view.actions.includes(action),"Action not selected from public menu");
  assert.deepEqual(cmd,command(action));
  assert.deepEqual(after.transfers,next.transfers);
  // The display log is a bounded ring. Identify this transition by the
  // monotone sequence, never by the previous length of the buffer.
  const events=after.events.filter(e=>e.seq>before.sequence);
  assert.equal(events.length,after.sequence-before.sequence);
  assert(events.every((e,i)=>e.seq===before.sequence+i+1));
  const context={before,after,view,action,prior,next,cmd,events};
  const grants=new Map();
  if(!after.draft)for(const [family,observe] of Object.entries({permissions,specialist})){
    if(before.draft&&family==="permissions")continue;
    observe({...context,emit({id,owner,kind,...facts}){
      const grant=programs.get(id);
      assert.equal(grant?.family,family,"Unknown program "+id);
      const p=after.players[owner],priorHolder=before.players[owner];
      assert.equal(p?.general?.versionKey,grant.versionKey,"Foreign owner "+id);
      // Original editions retain their historical replay identifiers.
      // Dealing and initial effects run on the final draft decision.
      if(before.draft&&!priorHolder.general){
        assert.equal(owner,action.actor);
        assert.equal(prior.people[owner].general,"");
        assert.equal(prior.pool[owner][cmd.choice],ruleIdentity(p.general));
      }else{
        assert.equal(priorHolder.general?.versionKey,grant.versionKey);
        assert.equal(prior.people[owner].general,ruleIdentity(p.general));
      }
      assert(p.general.skills.includes(grant.key),"Missing skill "+id);
      assert.equal(next.people[owner].general,ruleIdentity(p.general));
      assert(!grants.has(id),"Repeated observation at the same decision "+id);
      assert(kind&&typeof kind==="string","Missing observation kind "+id);
      assert(Object.entries(facts).every(([key,v])=>fields.has(key)&&
        (typeof v==="string"||Number.isSafeInteger(v))),"Non-public observation detail "+id);
      if(Object.hasOwn(facts,"card"))assert(events.some(e=>(e.type==="play"||e.type==="respond")&&
        e.actor===action.actor&&e.card===facts.card),"Unpublished card "+id);
      grants.set(id,{id,owner,kind,facts});
    }});
  }
  return Array.from(grants.values());
}

export function executionCoverage(){
  const fixtures=[],hits=new Map();
  const closed=new Set();
  let current;
  return {
    start({scenario,seed,keys}){
      assert(!current,"Unverified skill fixture");
      const label=JSON.stringify([scenario.id,seed]);
      assert(!closed.has(label),"Duplicate skill fixture");
      current={label,seed,scenario:scenario.id,keys,steps:0,rows:[]};
    },
    step(context){
      const {action,before}=context;
      assert.equal(current.steps++,before.revision);
      for(const {id,owner,kind,facts} of observations(context)){
        current.rows.push({id,owner,kind,facts,revision:before.revision,actor:action.actor,command:action.type});
      }
    },
    // The caller must have validated the complete history in Lean first.
    finish(terminal,cold){
      assert(terminal.result&&terminal.revision===current.steps);
      assert(cold>0&&cold<current.steps);
      const {label,scenario,seed,keys,steps,rows}=current;
      const versions=terminal.players.map(p=>p.general.versionKey);
      assert.deepEqual(new Set(versions),new Set(keys));
      const game=fixtures.length;
      fixtures.push({game,scenario,seed,versions,steps,cold});
      for(const {id,...event} of rows){
        assert.equal(versions[event.owner],programs.get(id).versionKey);
        if(!hits.has(id))hits.set(id,{...programs.get(id),count:0,first:{game,...event}});
        hits.get(id).count++;
      }
      closed.add(label);
      current=undefined;
    },
    report(){
      assert(!current,"Unverified skill fixture");
      assert.deepEqual(Array.from(programs.keys()).filter(id=>!hits.has(id)),[],"Unwitnessed programs");
      const rows=[...hits.values()].sort((a,b)=>a.id-b.id);
      const slots=new Set(rows.map(x=>JSON.stringify([x.versionKey,x.key])));
      const stats={versions:new Set(rows.map(r=>r.versionKey)).size,slots:slots.size,programs:rows.length,
        families:new Set(rows.map(r=>r.kind)).size,permissions:rows.filter(r=>r.family==="permissions").length,
        specialist:rows.filter(r=>r.family==="specialist").length,observations:rows.reduce((n,r)=>n+r.count,0),
        games:fixtures.length,moves:fixtures.reduce((n,g)=>n+g.steps,0),restores:fixtures.filter(f=>f.cold).length};
      assert.equal(stats.versions,productionCatalog.heroes.length);
      assert.equal(stats.slots,productionCatalog.heroes.reduce((n,h)=>n+h.skills.length,0));
      return {stats,fixtures,programs:rows};
    },
  };
}
