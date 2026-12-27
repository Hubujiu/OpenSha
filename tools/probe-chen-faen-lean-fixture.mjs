// Isolated actual Game Faen timing/reward probe; not mandatory proof or formal acceptance.
import assert from "node:assert/strict";
import {newMatch,chooseBotAction,submit,perspective,restore,encode,checkState,trySubmit} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {mkdirSync,writeFileSync} from "node:fs";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {faKey} from "../engine/abilities/msgs-3338.ts";
const ver="msgs-3338-classic",mode=pilotIdentity(5,ver);
const counts={games:0,steps:0,accept:0,decline:0,restored:0,staleRejected:0,link:0,flipDown:0,flipUp:0,unlink:0};
const samples={},evidence=[];
function statusWitness(before,next){
  const rows=[];
  before.people.forEach((p,i)=>{
    let linked=p.status.linked,down=p.status.faceDown;
    const link=(active,kind,editIndex)=>{if(active!==linked)rows.push({actor:i,type:"link",active,kind,editIndex});linked=active;};
    const flip=(active,kind,editIndex)=>{if(active!==down)rows.push({actor:i,type:"flip",active,kind,editIndex});down=active;};
    for(const [editIndex,e] of next.people[i].edits.entries()){
      if(e.kind===0)link(!linked,0,editIndex);
      else if(e.kind===1)link(false,1,editIndex);
      else if(e.kind===2)flip(false,2,editIndex);
      else if(e.kind===6){flip(false,6,editIndex);link(false,6,editIndex);}
      else if([4,5,7,8,9].includes(e.kind))flip(!down,e.kind,editIndex);
    }
  });
  return rows;
}
for(const [seed,decline] of [[1,false],[2,false],[6,false],[1,true],[2,true]]){
  let m=newMatch(mode,seed),steps=0,offers=0,rejected=0,accepted=0,declined=0,unlinks=0;
  const physical=new Map(),triggerPairs=new Map(),offered=new Set(),removedLinks=new Set();
  while(m.state.prompt&&steps<5000){
    const g=m.state,q=g.prompt,v=perspective(g,q.actor),before=project(g);
    const actualFaen=q.kind==="pick"&&q.title==="法恩 · 令该角色摸牌";
    let a,trigger;
    const own=v.candidates.findIndex(h=>h.versionKey===ver);
    if(g.draft&&own>=0)a=v.actions[own];
    else if(actualFaen){
      const [yes,no]=q.options.map(o=>o.steps[0]);
      assert.equal(yes.kind,"chen");assert.equal(yes.stage,"draw");assert.equal(yes.accept,true);
      assert.equal(no.kind,"chen");assert.equal(no.stage,"draw");assert.equal(no.accept,false);
      assert.deepEqual(yes.event,no.event);trigger=yes.event;
      assert.equal(yes.actor,q.actor);assert.equal(no.actor,q.actor);assert.equal(g.players[q.actor].general.versionKey,ver);
      assert.ok(trigger.type==="flip"||trigger.type==="link"&&trigger.active);
      assert.equal(trigger.turn,g.turn.number);assert.equal(g.players[trigger.actor].life,"alive");
      assert.ok(g.events.some(e=>e.seq===trigger.seq&&e.type===trigger.type&&e.actor===trigger.actor&&e.active===trigger.active));
      assert.ok(!g.turn.flags.includes(faKey+"/"+trigger.seq));assert.ok(!offered.has(trigger.seq));
      assert.ok(physical.has(trigger.seq),"no actual status edit for trigger "+trigger.seq);
      offered.add(trigger.seq);offers++;
      assert.deepEqual(restore(mode,encode(m)).state,g);counts.restored++;
      const other=perspective(g,(q.actor+1)%g.players.length);
      assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
      a=decline?v.actions[1]:v.actions[0];
      const stale=trySubmit(m,{...a,at:g.revision+1});
      assert.equal(stale.accepted,false);assert.equal(encode(stale.match),encode(m));rejected++;
    }else if(before.pilot.tag==="chenRetrial"&&v.actions.length>1)a=v.actions[0];
    else if(v.prompt?.kind==="pick"&&/^定品/.test(v.prompt.title))a=v.actions[0];
    else {
      const chain=v.actions.find(a=>a.type==="play"&&v.scenario.cards[a.card].name==="铁索连环");
      a=chain??v.actions.find(a=>a.type==="activate"&&a.name.startsWith(ver+"/"))??chooseBotAction(v);
    }
    m=submit(m,a);checkState(m.state);steps++;
    const after=project(m.state),events=m.state.events.filter(e=>e.seq>g.sequence),witnesses=statusWitness(before,after);
    for(const e of events)if(e.type==="flip"||e.type==="link"){
      const i=witnesses.findIndex(w=>w.actor===e.actor&&w.type===e.type&&w.active===e.active);
      if(i>=0){physical.set(e.seq,witnesses.splice(i,1)[0]);triggerPairs.set(e.seq,{before,entry:{action:command(a),next:after}});}
      if(e.type==="link"&&!e.active){removedLinks.add(e.seq);unlinks++;}
    }
    if(actualFaen){
      const kind=trigger.type==="link"?"link":trigger.active?"flipDown":"flipUp";
      counts[kind]++;
      const event=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===ver&&e.origin.skillId==="sk-3340");
      assert.equal(event.length,decline?0:1);
      if(m.state.turn.number===g.turn.number)assert.ok(m.state.turn.flags.includes(faKey+"/"+trigger.seq));
      evidence.push({seed,decline,actor:q.actor,target:trigger.actor,seq:trigger.seq,triggerType:trigger.type,active:trigger.active,editIndex:physical.get(trigger.seq).editIndex,triggerPair:triggerPairs.get(trigger.seq),offerPair:{before,entry:{action:command(a),next:after}}});
      if(decline){declined++;samples.decline??={seed,trigger:{type:trigger.type,active:trigger.active,actor:trigger.actor,seq:trigger.seq},physical:physical.get(trigger.seq)};}
      else {
        accepted++;
        const publicSkill=event[0];assert.equal(publicSkill.actor,q.actor);assert.equal(publicSkill.origin.branchId,trigger.type);
        assert.equal(publicSkill.origin.sourceId,"printed");
        const expected=Math.min(1,g.drawPile.length+g.discardPile.length);
        const d=events.find(e=>e.seq>publicSkill.seq&&e.type==="draw");
        assert.ok(d);assert.equal(d.actor,trigger.actor);assert.equal(d.amount,expected);
        const first=after.transfers.find(t=>!(t.src===1&&t.dst===0));
        if(expected){assert.ok(first);assert.equal(first.src,0);assert.equal(first.dst,3+4*trigger.actor);assert.equal(first.bottom,false);}
        samples[kind]??={seed,trigger:{type:trigger.type,active:trigger.active,actor:trigger.actor,seq:trigger.seq},physical:physical.get(trigger.seq),draw:d.amount,move:expected?first:null};
      }
    }
  }
  assert.ok(m.state.result!==null);for(const seq of removedLinks)assert.ok(!offered.has(seq));
  assert.deepEqual(restore(mode,encode(m)).state,m.state);
  counts.games++;counts.steps+=steps;counts.accept+=accepted;counts.decline+=declined;counts.unlink+=unlinks;counts.staleRejected+=rejected;
  console.log("CHEN_FAEN_GAME "+JSON.stringify({seed,decline,steps,offers,accepted,declined,unlinks,rejected}));
}
assert.ok(counts.accept>0&&counts.decline>0&&counts.link>0&&counts.flipDown>0&&counts.flipUp>0&&counts.unlink>0);
mkdirSync(".nsh/verify/chen-faen",{recursive:true});writeFileSync(".nsh/verify/chen-faen/actual.json",JSON.stringify({cases:evidence}));
console.log("CHEN_FAEN_EXACT "+JSON.stringify({counts,samples,lean:"not-run",exported:evidence.length}));
