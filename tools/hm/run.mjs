import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {hero} from "../../engine/abilities/hm.ts";
import {identity} from "../../.nsh/hm/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/hm/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/hm/engine/index.ts";
import {project,command} from "../../.nsh/hm/engine/kernel.ts";
import {sealScenario} from "../../.nsh/hm/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const seats=Number(process.argv[3]??5),base=identity(seats),root=".nsh/hm/",seed=Number(process.argv[2]??1);
const label=seats===5?String(seed):seats+"-"+seed;
const scenario=sealScenario({...base,id:"hm-"+hero.versionKey+"-"+hero.revision+(seats===5?"":"-"+seats),identity:{
  roles:base.identity.roles,generals:[...base.identity.generals.slice(0,seats*3-1),hero]}});
let m=newMatch(scenario,seed),owner,cancelled=false,denied=0;
const trace={initial:project(m.state),moves:[]},events=[],branches=new Set();

while(!m.state.result){
  const s=m.state,q=s.prompt,view=perspective(s,q.actor);
  assert.ok(s.revision<900);
  const index=view.candidates.findIndex(h=>h.versionKey===hero.versionKey);
  if(index>=0)owner=q.actor;
  const offer=q.kind==="pick" && q.title==="嬉战";
  let pick=0;
  if(offer){
    if((seed+s.turn.number)%6===0 && s.players[owner].hp>1)pick=q.options.length-1;
    else pick=q.options.findIndex(o=>o.card!=null && scenario.cards[o.card].suit==="♠♥♣♦"[(seed+s.turn.number)%4]);
  }
  const action=offer?view.actions[Math.max(0,pick)]:index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view);
  const before=JSON.stringify(s);
  for(const bad of [{...action,at:-1},{...action,actor:(action.actor+1)%seats}]){
    const rejected=trySubmit(m,bad);
    assert.equal(rejected.accepted,false);
    assert.equal(rejected.match,m);
  }
  if(q.kind==="play" && owner!=null && !s.draft && s.players[owner].life==="alive" && s.hmDisabled!==s.turn.number){
    const card=s.players[q.actor].hand.find(id=>scenario.cards[id].name==="杀");
    const targets=q.actor===owner?s.players.map(p=>p.seat):[owner];
    for(const target of targets)if(card!=null && target!==q.actor && s.players[target].life==="alive"){
      const forbidden=trySubmit(m,{actor:q.actor,type:"play",card,target,at:s.revision});
      assert.equal(forbidden.accepted,false);
      assert.equal(forbidden.match,m);
      denied++;
    }
  }
  if(q.kind==="counter" && q.use.as==="铁索连环" && q.use.materials?.length===0){
    assert.deepEqual(restore(scenario,encode(m)).state,s);
    if(q.cancelled && !cancelled){
      let alt=m;
      while(alt.state.prompt?.kind==="counter" && alt.state.prompt.use.as==="铁索连环" && alt.state.prompt.use.card===q.use.card && alt.state.turn.number===s.turn.number){
        alt=submit(alt,legalActions(alt.state).find(a=>a.type==="pass"));
      }
      assert.ok(alt.state.events.some(e=>e.seq>s.sequence && e.type==="cancel" && e.card===q.use.card));
      assert.ok(!alt.state.events.some(e=>e.seq>s.sequence && e.type==="link" && e.actor===q.use.target));
      cancelled=true;
    }
  }
  if(offer){
    assert.equal(q.actor,owner);
    assert.equal(trySubmit(m,{actor:owner,type:"pass",at:s.revision}).accepted,false);
    assert.deepEqual(perspective(s,(q.actor+1)%seats).prompt.options,[]);
    assert.deepEqual(restore(scenario,encode(m)).state,s);
    const illegal=trySubmit(m,{...action,index:q.options.length});
    assert.equal(illegal.accepted,false);
    assert.equal(illegal.match,m);
  }
  m=submit(m,action);
  const next=m.state;
  checkState(next);
  if(offer){
    const id=q.options[action.index].card;
    assert.equal(next.hmDisabled===s.turn.number,id!=null);
    const fresh=next.events.filter(e=>e.seq>s.sequence);
    if(id!=null){
      const name={"♠":"酒","♥":"无中生有","♣":"铁索连环","♦":"火杀"}[scenario.cards[id].suit];
      assert.ok(fresh.some(e=>e.type==="play" && e.card===id && e.as===name &&
        e.actor===(name==="酒"?s.turn.seat:owner) && e.target===(name==="无中生有"?owner:s.turn.seat)));
    }else assert.ok(fresh.some(e=>e.type==="loseHp" && e.actor===owner && e.amount===1));
  }
  assert.equal(JSON.stringify(s),before);
  trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
  if(owner===undefined || next.draft)continue;
  assert.equal(next.players[owner].general.versionKey,hero.versionKey);
  const spectator=perspective(next,(owner+1)%seats);
  assert.ok(!("hm" in spectator));

  for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
    assert.equal(e.actor,owner);
    assert.equal(e.origin.versionKey,hero.versionKey);
    const after=next.events.filter(x=>x.seq>e.seq);
    if(e.name==="象阵" && e.origin.branchId==="immune")assert.ok(after.some(x=>x.type==="immune" && x.actor===owner));
    if(e.name==="象阵" && e.origin.branchId==="draw"){
      const draws=after.filter(x=>x.type==="draw").slice(0,2);
      assert.deepEqual(draws.map(x=>[x.actor,x.amount]),[[owner,1],[e.target,1]]);
    }
    if(e.name==="芳踪")assert.ok(after.some(x=>x.type==="draw" && x.actor===owner && x.amount>0));
    events.push({at:next.revision,seq:e.seq,target:e.target,...e.origin});
    const key=e.origin.skillId+"/"+e.origin.branchId;
    if(!branches.has(key)){
      branches.add(key);
      m=restore(scenario,encode(m));
      assert.deepEqual(m.state,next);
    }
  }
}
assert.equal(m.state.players[owner].general.revision,35761);
assert.ok(events.length>0);

if(seats===8 && seed===1)assert.ok(cancelled);
const raw=encode(m);
assert.deepEqual(restore(scenario,raw).state,m.state);
assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"wrong"})));
const file=root+label+".trace.ndjson",data=JSON.stringify(trace)+"\n";
writeFileSync(file,data);
console.log(seed,owner,m.state.revision,m.state.result,[...branches]);
execFileSync(root+"formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
const record={versionKey:hero.versionKey,seats,seed,owner,steps:m.state.revision,cancelled,denied,result:m.state.result,events,
  saveSha256:hash(raw),traceSha256:hash(data)};
writeFileSync(root+label+".json",JSON.stringify(record,null,2)+"\n");
