import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chooseBotAction,newMatch,perspective,submit,trySubmit,restore,encode,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {caoXiuHero,qianjuSkill,qingxiSkill} from "../tests/h4b-cao-xiu-reference.ts";
import {quoteHit,distanceCredit} from "../engine/atomic/intercepts.ts";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {skillTitle} from "../ui/labels.ts";
const dir=".nsh/verify/h4b-cao-xiu",version=caoXiuHero.versionKey,mode=pilotIdentity(5,version);
mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const hash=v=>createHash("sha256").update(v).digest("hex");
assert.equal(mode.identity.generals.at(-1).revision,caoXiuHero.revision);
assert.throws(()=>pilotIdentity(4,version));assert.throws(()=>pilotIdentity(5,caoXiuHero.name));
function decide(g,decline){
  const v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft&&i>=0)return v.actions[i];
  if(v.prompt?.kind==="pick"&&/^倾袭/.test(v.prompt.title)){
    if(decline&&v.prompt.title==="倾袭 · 令目标选择")return v.actions.at(-1);
    return v.actions[0];
  }
  return chooseBotAction(v);
}
function verify(path,trace,reject=false){
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
  console.log((r.stderr+r.stdout).trim());
}
for(const decline of [false,true]){
  let m=newMatch(mode,0),trace={initial:project(m.state),moves:[]},seen=new Map(),selected=false,mid=0,offers=0,refusals=0,payments=0,boosts=0;
  const alternative=new Map();
  const queue=heroVoiceQueue([]);queue.reset(version);
  while(m.state.prompt&&trace.moves.length<5000){
    const prev=m.state,q=prev.prompt,a=decide(prev,decline);
    if(prev.draft&&perspective(prev,q.actor).candidates.some(h=>h.versionKey===version))selected=true;
    const isOffer=q.kind==="pick"&&q.title==="倾袭 · 令目标选择";
    const isQingxi=q.kind==="pick"&&/^倾袭/.test(q.title);
    if(q.kind==="pick"){
      const other=perspective(prev,(q.actor+1)%prev.players.length);
      assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
      if(isQingxi){
        const first=q.options[0].steps[0];
        assert.equal(first.kind,"hitReply");assert.equal(first.id,600003);
        if(q.options.length>1&&!alternative.has(first.stage))
          alternative.set(first.stage,{index:trace.moves.length,choice:(a.index+1)%q.options.length});
        const restored=restore(mode,encode(m));assert.deepEqual(restored.state,m.state);mid++;
        const bad=trySubmit(m,{...a,index:9999});assert.equal(bad.accepted,false);assert.equal(encode(bad.match),encode(m));
      }
    }
    const saved=encode(m),stale=trySubmit(m,{...a,at:prev.revision+1});
    assert.equal(stale.accepted,false);assert.equal(encode(stale.match),saved);
    m=submit(m,a);checkState(m.state);trace.moves.push({action:command(a),next:project(m.state)});
    const events=perspective(m.state,0).events.filter(e=>e.seq>prev.sequence),feed=publicVoiceEvents(version,events);
    queue.observe(feed);assert.equal(queue.take(),undefined);
    if(isOffer){
      offers++;
      if(decline){
        assert.equal(events.some(e=>e.type==="skill"&&e.origin?.versionKey===version&&e.origin.skillId===qingxiSkill.id),false);
        refusals++;
      }
    }
    for(const e of feed){
      if(e.address?.kind!=="skill"||e.address.versionKey!==version)continue;
      const event=events.find(x=>x.seq===e.seq),general=m.state.players[event.actor].general;
      assert.equal(e.address.sourceId,"printed");assert.equal(event.type,"skill");assert.equal(general.versionKey,version);
      assert.equal(general.revision,caoXiuHero.revision);assert.equal(event.name,skillTitle(version+"/"+e.address.skillId));
      assert.ok(general.skills.includes(version+"/"+e.address.skillId));
      const k=e.address.skillId+"/"+e.address.branchId;seen.set(k,(seen.get(k)??0)+1);
      assert.deepEqual(restore(mode,encode(m)).state,m.state);mid++;
      if(e.address.skillId===qianjuSkill.id){
        assert.equal(e.address.branchId,"base");
        assert.ok(events.some(x=>x.seq<event.seq&&x.actor===event.actor&&(x.type==="damage"||x.type==="loseHp")));
      }else{
        assert.equal(e.address.skillId,qingxiSkill.id);
        assert.ok(isQingxi);assert.ok(!decline);
        const step=q.options[a.index].steps[0];assert.equal(step.kind,"hitReply");assert.equal(step.id,600003);assert.equal(step.stage,"bill");
        const b=quoteHit(prev,step.hit);assert.ok(b);
        if(e.address.branchId==="discard"){
          assert.equal(step.cards.length,b.count);
          assert.ok(step.cards.every(card=>events.some(x=>x.type==="discard"&&x.actor===q.actor&&x.card===card)));
          assert.ok(events.some(x=>x.type==="discard"&&x.actor===b.actor&&x.card===b.id));payments++;
        }else{
          assert.equal(e.address.branchId,"boost");assert.equal(step.cards,null);boosts++;
        }
      }
    }
  }
  assert.ok(selected);assert.ok(m.state.result);assert.ok(mid>0);assert.ok(offers>0);
  if(decline){assert.equal(refusals,offers);assert.equal(payments+boosts,0);}
  else assert.deepEqual([...seen.keys()].sort(),["sk-3173/base","sk-3174/boost","sk-3174/discard"]);
  const save=encode(m);assert.equal(encode(restore(mode,save)),save);
  const path=dir+"/"+(decline?"decline":"accept"),bad=structuredClone(trace);
  const pick=bad.moves.find(x=>x.action.kind===0&&x.action.stamp>6);assert.ok(pick);pick.action.choice=9999;
  verify(path+"-negative.ndjson",bad,true);verify(path+".ndjson",trace);
  // The edited index still names an offered action. The intact payment,
  // continuation and health ledger must disprove this different history.
  assert.deepEqual([...alternative.keys()],decline?["start"]:["start","collect","bill"]);
  for(const [stage,{index,choice}] of alternative){
    const wrong=structuredClone(trace);
    assert.notEqual(wrong.moves[index].action.choice,choice);
    assert.ok(choice>=0&&choice<wrong.moves[index-1].next.count);
    wrong.moves[index].action.choice=choice;
    verify(path+"-"+stage+"-offset.ndjson",wrong,true);
  }
  const report={version,revision:caoXiuHero.revision,seed:0,decline,steps:trace.moves.length,result:m.state.result,branches:Object.fromEntries(seen),midRestores:mid,offers,refusals,payments,boosts,saveSHA:hash(save),traceSHA:hash(JSON.stringify(trace)+"\n")};
  writeFileSync(path+".json",JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report));
}
