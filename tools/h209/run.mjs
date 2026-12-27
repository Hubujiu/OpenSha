import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {versions,trialGeneral} from "../../engine/abilities/h209.ts";
import {identity} from "../../.nsh/h209/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/h209/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/h209/engine/index.ts";
import {project,command,certify} from "../../.nsh/h209/engine/kernel.ts";
import {sealScenario} from "../../.nsh/h209/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const root=".nsh/h209/";
// Each row has its own trace, terminal result and observed branch requirements.
const trials={
  5366:[0,"treasury grant provoke"],
  3664:[0,"challenge take"],
  12848:[7,"compare prevent shield"],
  13224:[15,"mark redirect blame punish"],
  13511:[0,"guard prevent recover pay"],
  4363:[15,"inspect correct wrong spare"],
  14390:[4,"inspect replace mark loss discard clear"],
  13875:[4,"give slash redirect reward counter dodge"],
  13374:[10,"record give draw imitate"]
};
const death=process.argv[2]==="4363" && process.argv[3]==="--shi-death";
const shi=death || process.argv[2]==="4363" && process.argv[3]==="--shi";
const ruin=process.argv[2]==="5366" && process.argv[3]==="--ruin";
const peach=process.argv[2]==="14390" && process.argv[3]==="--peach";
function play(v,seed,required){
  const suffix=death?"-shi-death":shi?"-shi":peach?"-peach":ruin?"-ruin":"";
  let chain;
  const base=identity(4),hero=trialGeneral(v.versionKey);
  const pool=base.identity.generals.slice(0,11);
  if(death)pool[pool.findIndex(h=>h.name==="夏侯惇")]=base.identity.generals.find(h=>h.name==="黄盖");
  const scenario=sealScenario({...base,id:"h209-"+v.versionKey+"-"+v.revision+suffix,identity:{
    roles:base.identity.roles,generals:[...pool,hero]}});
  let m=newMatch(scenario,seed),owner;
  const trace={initial:project(m.state),moves:[]},events=[];
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    if(s.revision>900)throw Error("unfinished");
    const index=view.candidates.findIndex(h=>h.versionKey===v.versionKey);
    if(index>=0)owner=q.actor;
    const converted=v.name==="王经" && q.actor===owner?view.actions.find(a=>
      (a.type==="play"||a.type==="respond") && a.as && !a.materials):undefined;
    const force=death && chain && !chain.cleaned?view.actions.find(a=>
      q.kind==="rescue"?a.type==="pass":a.type==="activate" && a.name==="苦肉"):undefined;
    const action=force??converted??(index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view));
    const before=JSON.stringify(s);
    assert.equal(trySubmit(m,{...action,at:-1}).accepted,false);
    assert.equal(JSON.stringify(s),before);
    const prior=m;
    m=submit(m,action);
    const next=m.state;
    checkState(next);
    assert.equal(JSON.stringify(s),before);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
    if(owner===undefined || next.draft)continue;
    assert.deepEqual(next.players[owner].general,hero);
    if(s.draft)assert.equal(next.players[owner].maxHp,v.hp);
    const spectator=perspective(next,(owner+1)%4);
    assert.ok(!("h209" in spectator));
    assert.ok(spectator.players.every(p=>!("hand" in p) && !("storage" in p)));
    if(q.actor!==owner && !s.result)assert.ok(!("h209" in view));
    const visible=spectator.events.filter(e=>e.seq>s.sequence);
    if(shi && visible.some(e=>e.origin?.branchId==="attach")){
      assert.equal(chain,undefined);
      const source=q.actor,id=action.card,p=next.players[source];
      assert.equal(action.type,"play");
      assert.equal(action.as,undefined);
      assert.equal(action.target,owner);
      assert.notEqual(source,owner);
      assert.ok(s.players[source].hand.includes(id));
      assert.deepEqual(visible.map(e=>e.type),["play","skill"]);
      assert.equal(visible[0].card,id);
      assert.deepEqual(visible[1].origin,{versionKey:v.versionKey,sourceId:"printed",skillId:"sk-4365",branchId:"attach"});
      assert.equal(s.players[owner].hp,1);
      assert.equal(next.players[owner].hp,1);
      assert.deepEqual(next.h209.s.jiang.shi,{source,card:id,turn:s.turn.number});
      assert.deepEqual(p.fields,[id]);
      assert.ok(!p.hand.includes(id) && !next.discardPile.includes(id) && !next.resolving.includes(id));
      const saved=encode(m);
      assert.deepEqual(restore(scenario,saved).state,next);
      chain={at:next.revision,source,id,name:scenario.cards[id].name,turn:s.turn.number,
        attachSeq:visible[1].seq,midSaveSha256:hash(saved)};
    }
    if(death && s.h209?.s.jiang?.shi){
      const {source,id}=chain;
      assert.equal(s.players[source].general.name,"黄盖");
      assert.equal(s.turn.number,chain.turn);
      if(action.type==="activate" && action.name==="苦肉")(chain.kurou??=[]).push(next.revision);
      if(!next.h209.s.jiang.shi){
        assert.equal(q.kind,"rescue");
        assert.equal(action.type,"pass");
        assert.equal(chain.kurou.length,4);
        assert.equal(s.players[source].life,"dying");
        assert.equal(next.players[source].life,"dead");
        assert.deepEqual(next.players[source].fields,[]);
        assert.ok(next.h209.s.jiang.spent);
        assert.ok(next.deaths.some(d=>d.victim===source && d.credit===null));
        assert.equal(visible.filter(e=>e.type==="death" && e.actor===source).length,1);
        assert.deepEqual(next.transfers.filter(t=>t.id===id).map(t=>[t.src,t.dst]),[[43+source,1]]);
        assert.equal(next.discardPile.filter(x=>x===id).length,1);
        assert.ok(!next.players.some(p=>p.hand.includes(id)));
        const priorSave=encode(prior);
        assert.deepEqual(submit(restore(scenario,priorSave),action).state,next);
        assert.deepEqual(restore(scenario,encode(m)).state,next);
        chain.rescueSaveSha256=hash(priorSave);
        chain.cleaned=next.revision;
        chain.prefixSha256=hash(JSON.stringify(trace)+"\n");
      }
    }else if(shi && s.h209?.s.jiang?.shi && !next.h209.s.jiang.shi){
      const {source,id}=chain,p=next.players[source];
      assert.ok(next.turn.number>chain.turn);
      assert.deepEqual(p.fields,[]);
      assert.ok(p.hand.includes(id) && next.h209.s.jiang.spent);
      assert.deepEqual(next.transfers.filter(t=>t.id===id).map(t=>[t.src,t.dst]),[[43+source,2],[2,3+4*source]]);
      assert.deepEqual(submit(restore(scenario,encode(prior)),action).state,next);
      assert.ok(!visible.some(e=>e.origin?.skillId==="sk-4365"));
      chain.returned=next.revision;
    }
    if(ruin && visible.some(e=>e.origin?.branchId==="ruin")){
      assert.equal(chain,undefined);
      const rows=visible.slice(-4);
      assert.deepEqual(rows.map(e=>e.type),["turn","skill","death","result"]);
      assert.ok(rows.slice(0,3).every(e=>e.actor===owner));
      assert.deepEqual(rows[1].origin,{versionKey:v.versionKey,sourceId:"printed",skillId:"sk-5369",branchId:"ruin"});
      assert.equal(events.filter(e=>e.branchId==="grant").length,6);
      assert.equal(s.h209.s.reserve.length,0);
      assert.equal(s.players[owner].hp,2);
      assert.equal(s.players[owner].life,"alive");
      assert.equal(next.players[owner].life,"dead");
      assert.deepEqual(next.changes[owner],[{kind:9,amount:0}]);
      assert.deepEqual(next.ticks.slice(-2),[{kind:0,value:owner},{kind:4,value:owner}]);
      assert.equal(next.deaths.length,1);
      const [d]=next.deaths;
      assert.equal(d.credit,null);
      assert.equal(d.victim,owner);
      assert.equal(d.start,d.stop);
      assert.deepEqual(submit(restore(scenario,encode(prior)),action).state,next);
      chain={at:next.revision,events:rows.map(e=>[e.seq,e.origin?.branchId??e.type]),hpBefore:2,credit:null};
    }
    if(peach && visible.some(e=>e.origin?.branchId==="imitate")){
      assert.equal(chain,undefined);
      const start=visible.findIndex(e=>e.origin?.branchId==="inspect");
      assert.ok(start>=0);
      const rows=visible.slice(start,start+8);
      assert.deepEqual(rows.map(e=>e.origin?.branchId??(e.type==="play"?e.as:e.type)),
        ["inspect","桃","imitate","heal","桃","imitate","heal","mark"]);
      assert.ok(rows.every(e=>e.actor===owner));
      assert.ok([1,4].every(j=>rows[j].type==="play"));
      assert.ok([3,6].every(j=>rows[j].amount===1));
      assert.ok([0,2,5,7].every(j=>rows[j].origin.skillId==="sk-14391" &&
        rows[j].origin.sourceId==="printed"));
      assert.equal(s.players[owner].hp,1);
      assert.equal(next.players[owner].hp,3);
      assert.equal(next.h209.s.pending,null);
      assert.deepEqual(restore(scenario,encode(m)).state,next);
      assert.deepEqual(submit(restore(scenario,encode(prior)),action).state,next);
      chain={at:next.revision,events:rows.map(e=>[e.seq,e.origin?.branchId??e.as??e.type]),hp:[1,3]};
    }
    for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,v.versionKey);
      if(!events.length)assert.deepEqual(restore(scenario,encode(m)).state,next);
      events.push({at:next.revision,seq:e.seq,...e.origin});
    }
  }
  assert.notEqual(owner,undefined);
  if(!events.length)return;
  for(const branch of required.split(" "))
    assert.ok(events.some(e=>e.branchId===branch),"Missing public branch "+branch);
  for(const skill of v.skills)
    assert.ok(events.some(e=>e.versionKey+"/"+e.skillId===skill),"No release "+skill);
  const wrong=structuredClone(m.state);
  wrong.players[owner].general.versionKey="msgs-0-classic";
  assert.throws(()=>project(wrong));
  assert.equal(m.state.players[owner].general.name,v.name);
  const raw=encode(m);
  assert.deepEqual(restore(scenario,raw).state,m.state);
  assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"old"})));
  const file=root+v.versionKey+suffix+".trace.ndjson",data=JSON.stringify(trace)+"\n";
  writeFileSync(file,data);
  execFileSync(root+"formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
  const bad=root+v.versionKey+suffix+".invalid.ndjson";
  if(shi || ruin){
    if(shi){
      assert.ok((death?chain.cleaned:chain.returned)>chain.at);
      assert.equal(events.filter(e=>e.skillId==="sk-4365").length,1);
    }
    const invalid=death?[
      ["premature discard",chain.at,f=>{
        f.transfers.push({id:chain.id,src:43+chain.source,dst:1,bottom:false});
        f.people[chain.source].shi=[];
        f.discard.push(chain.id);
      }],
      ["no death record",chain.cleaned-1,f=>f.deaths=[]],
      ["duplicate discard",chain.cleaned-1,f=>f.transfers.push(f.transfers.find(t=>t.id===chain.id))],
      ["return to Jiang Gan",chain.cleaned-1,f=>{
        f.transfers.find(t=>t.id===chain.id).dst=2;
        f.transfers.push({id:chain.id,src:2,dst:3+4*owner,bottom:false});
        f.discard=f.discard.filter(id=>id!==chain.id);
        f.people[owner].hand.push(chain.id);
      }]
    ]:shi?[
      ["wrong attachment owner",chain.at-1,f=>{
        f.transfers.find(t=>t.dst>=43).dst=43+owner;
        f.people[owner].shi=f.people[chain.source].shi;
        f.people[chain.source].shi=[];
      }],
      ["missing debit",chain.at-1,f=>f.flags=f.flags.filter(x=>x!=="h209#spent")],
      ["wrong recipient",chain.returned-1,f=>{
        f.transfers.find(t=>t.id===chain.id && t.src===2).dst=3+4*owner;
        const p=f.people[chain.source];
        p.hand=p.hand.filter(id=>id!==chain.id);
        f.people[owner].hand.push(chain.id);
      }],
      ["duplicate return",chain.returned-1,f=>f.transfers.push(...f.transfers.filter(t=>t.id===chain.id))]
    ]:[
      ["early gift",events.find(e=>e.branchId==="grant").at-1,f=>f.flags.push("h209#gift")],
      ["credit",chain.at-1,f=>f.deaths[0].credit=3],
      ["ordinary death",chain.at-1,f=>f.people[owner].changes[0].kind=4],
      ["phantom prepare",chain.at-1,f=>f.ticks.splice(-1,0,{kind:2,value:0})]
    ];
    chain.rejected=[];
    for(const [label,index,edit] of invalid){
      const entry=trace.moves[index],badFrame=structuredClone(entry.next);
      edit(badFrame);
      const prior=trace.moves[index-1].next;
      assert.throws(()=>certify(prior,badFrame,entry.action));
      const moves=trace.moves.slice();
      moves[index]={...entry,next:badFrame};
      writeFileSync(bad,JSON.stringify({...trace,moves})+"\n");
      const check=spawnSync(root+"formal/.lake/build/bin/rules",["verify",bad],{encoding:"utf8"});
      assert.notEqual(check.status,0);
      assert.match(check.stderr+check.stdout,new RegExp("rejected after revision "+index+","));
      chain.rejected.push([label,index]);
    }
  }
  const badIndex=peach?chain.at-1:0;
  if(peach)trace.moves[badIndex].next.modes.push(3);
  else trace.moves[0].action.stamp=1;
  writeFileSync(bad,JSON.stringify(trace)+"\n");
  const rejected=spawnSync(root+"formal/.lake/build/bin/rules",["verify",bad],{encoding:"utf8"});
  assert.notEqual(rejected.status,0);
  assert.match(rejected.stderr+rejected.stdout,new RegExp("rejected after revision "+badIndex+","));
  const record={chain,versionKey:v.versionKey,seed,owner,steps:m.state.revision,result:m.state.result,events,
    saveSha256:hash(raw),traceSha256:hash(data)};
  writeFileSync(root+v.versionKey+suffix+".json",JSON.stringify(record,null,2)+"\n");
  console.log(v.name,seed,owner,record.steps,record.result,[...new Set(events.map(e=>e.skillId))]);
  return true;
}
for(const v of versions){
  if(process.argv[2] && !process.argv[2].split(",").includes(v.versionKey.split("-")[1]))continue;
  const [seed,required]=death?[0,"inspect correct wrong attach"]:shi?[0,"inspect correct attach"]:ruin?[13,"treasury grant provoke ruin"]:peach?[5,"inspect replace mark loss discard clear imitate"]:trials[v.versionKey.split("-")[1]];
  try{assert.equal(play(v,seed,required),true,v.name+" no observed trigger")}
  catch(e){console.error(v.name,seed,e.stack.slice(0,800));process.exitCode=1}
}
