import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chooseBotAction,newMatch,perspective,submit,trySubmit,restore,encode,checkState} from "../engine/index.ts";
import {command,project,certify,checkOpening} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {catalogHero} from "../content/hero-catalog.ts";
import {reuseUse,placementMatches,delayMatches} from "../engine/atomic/delay-check.ts";
import {reuseFor,ticketMark} from "../engine/skill-dsl/delay-book.ts";
import {checkDelayChoices} from "./choice-controls.mjs";
const hanHero=catalogHero("msgs-2731-classic").general,shenduanSkill={id:"sk-2746"},yonglueSkill={id:"sk-2747"};
assert.equal(hanHero.name,"韩浩史涣");assert.equal(hanHero.revision,5013);
import {hand,table,delay,trash} from "../engine/movement.ts";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {skillTitle} from "../ui/labels.ts";
const dir=".nsh/verify/h4b-han",version=hanHero.versionKey,mode=pilotIdentity(5,version);
mkdirSync(dir,{recursive:true});
const runs=[],cases=new Map(),hostOnly=process.argv.includes("--host-only");
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const hash=v=>createHash("sha256").update(v).digest("hex");
assert.equal(mode.identity.generals.at(-1).revision,hanHero.revision);
assert.throws(()=>pilotIdentity(4,version));assert.throws(()=>pilotIdentity(5,hanHero.name));
function decide(g,decline){
  const v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft&&i>=0)return v.actions[i];
  if(v.prompt?.kind==="pick"&&/^(慎断|勇略)/.test(v.prompt.title))return decline?v.actions.at(-1):v.actions[0];
  return chooseBotAction(v);
}
function verify(path,trace,reject=false,reason){
  writeFileSync(path,JSON.stringify(trace)+"\n");
  if(hostOnly)return;
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
  if(reason)assert.match(r.stderr+r.stdout,reason);
  console.log((r.stderr+r.stdout).trim());
}
for(const decline of [false,true]){
  let m=newMatch(mode,0),trace={initial:project(m.state),moves:[]},seen=new Map(),selected=false,mid=0,offers=0,refusals=0,supplies=0,hostRejects=0;
  const queue=heroVoiceQueue([]);queue.reset(version);
  while(m.state.prompt&&trace.moves.length<5000){
    const prev=m.state,q=prev.prompt,a=decide(prev,decline);
    if(prev.draft&&perspective(prev,q.actor).candidates.some(h=>h.versionKey===version))selected=true;
    const ownOffer=q.kind==="pick"&&/^(慎断|勇略)/.test(q.title);
    if(q.kind==="pick"){
      const other=perspective(prev,(q.actor+1)%prev.players.length);
      assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
      if(ownOffer){
        const restored=restore(mode,encode(m));assert.deepEqual(restored.state,m.state);mid++;offers++;
        const bad=trySubmit(m,{...a,index:9999});assert.equal(bad.accepted,false);assert.equal(encode(bad.match),encode(m));
      }
    }
    const saved=encode(m),stale=trySubmit(m,{...a,at:prev.revision+1});
    assert.equal(stale.accepted,false);assert.equal(encode(stale.match),saved);
    m=submit(m,a);checkState(m.state);
    const before=project(prev),next=project(m.state),c=command(a);
    trace.moves.push({action:c,next});
    assert.ok(delayMatches(before,next,c));
    function altered(name,mutate){
      if(cases.has(name))return;
      const bad=structuredClone(next);mutate(bad.pilot.delayWindow,bad);
      assert.equal(delayMatches(before,bad,c),false,name);
      assert.throws(()=>certify(before,bad,c));
      cases.set(name,{trace,index:trace.moves.length-1,bad});
    }
    const w=next.pilot.delayWindow;
    if(w.program){
      altered(next.pilot.tag+"-program",x=>{x.program++;});
      altered(next.pilot.tag+"-menu",x=>{x.menu[0]=999;});
    }
    if(next.pilot.tag==="delayClear")altered("skipped-judge",x=>{x.skipped=true;});
    if(w.declared){
      altered("missing-declaration",x=>{x.declared=null;});
      altered("changed-declaration",x=>{x.declared.target++;});
      altered("foreign-declaration",x=>{x.declared.program++;});
      altered("material-declaration",x=>{x.declared.card++;});
    }
    if(w.issued.length){
      altered("discard-source",x=>{x.issued[0].owner++;});
      altered("discard-move",x=>{x.issued[0].move++;});
      altered("duplicate-issue",x=>{x.issued.push(x.issued[0]);});
      altered("discard-clock",x=>{x.clock=x.issued[0].seq-1;});
    }
    if(w.waiting.length){
      altered("lost-reservation",x=>{x.waiting=[];});
      altered("stale-reservation",x=>{x.waiting[0].turn++;});
    }
    if(w.pending){
      altered("attack-detached",x=>{x.pending=null;});
      altered("attack-source",x=>{x.pending.owner++;});
      altered("attack-depth",x=>{x.pending.depth++;});
      altered("attack-hit",x=>{x.pending.hits++;});
    }
    if(w.result){
      altered("completion-missing",x=>{x.result=null;});
      altered("completion-damage",x=>{x.result.attack.hits++;});
      altered("completion-attack",x=>{x.result.attack.launched=!x.result.attack.launched;});
      if(w.result.draw){
        altered("short-draw",x=>{x.result.draw--;});
        altered("short-window",x=>{x.result.stop--;});
        altered("wrong-draw-seat",(x,t)=>{t.transfers[x.result.stop-1].dst=hand((x.result.attack.owner+1)%5);});
      }else if(w.result.attack.hits)altered("draw-on-hit",x=>{x.result.draw=1;});
    }
    const events=perspective(m.state,0).events.filter(e=>e.seq>prev.sequence),feed=publicVoiceEvents(version,events);
    queue.observe(feed);assert.equal(queue.take(),undefined);
    if(ownOffer&&decline){assert.equal(events.some(e=>e.type==="skill"&&e.origin?.versionKey===version),false);refusals++;}
    for(const e of feed){
      if(e.address?.kind!=="skill"||e.address.versionKey!==version)continue;
      const event=events.find(x=>x.seq===e.seq),general=m.state.players[event.actor].general;
      assert.equal(e.address.sourceId,"printed");assert.equal(event.type,"skill");assert.equal(general.versionKey,version);
      assert.equal(general.revision,hanHero.revision);assert.equal(event.name,skillTitle(version+"/"+e.address.skillId));
      assert.ok(general.skills.includes(version+"/"+e.address.skillId));assert.ok(!decline);
      const key=e.address.skillId+"/"+e.address.branchId;seen.set(key,(seen.get(key)??0)+1);
      assert.deepEqual(restore(mode,encode(m)).state,m.state);mid++;
      if(e.address.skillId===shenduanSkill.id){
        assert.equal(e.address.branchId,"base");assert.ok(reuseUse(before,c,next.transfers));assert.ok(placementMatches(before,next,c));
        const card=before.pilot.delayWindow.card-1,target=before.pilot.delayWindow.menu[c.choice];
        assert.deepEqual(next.transfers.slice(0,2),[{id:card,src:trash,dst:hand(before.actor),bottom:false},{id:card,src:hand(before.actor),dst:table,bottom:false}]);
        assert.ok(next.transfers.some(x=>x.id===card&&x.dst===table));
        if(next.resolving.includes(card))assert.deepEqual(next.pilot.delayWindow.aims.find(r=>r.card===card),{program:before.pilot.delayWindow.program,owner:before.actor,card,target});
        supplies++;
        if(hostRejects===0){
          const mutations=[
            ["cancel-choice",(s,t,c)=>{c.choice=s.count-1}],
            ["foreign-intermediate",(s,t,c)=>{t.transfers[0].dst=hand(target);t.transfers[1].src=hand(target)}],
            ["removed-provenance",(s,t,c)=>{s.flags=s.flags.filter(f=>f!==ticketMark(reuseFor(version),s.actor,card))}],
            ["wrong-target",(s,t,c)=>{const wrong=s.people.findIndex((p,i)=>i!==target&&i!==s.actor&&p.life===0);assert.ok(wrong>=0);
              const placed=t.transfers.find(x=>x.id===card&&x.src===table&&x.dst===delay(target));
              if(placed)placed.dst=delay(wrong);
              else if(t.pilot.delayWindow.aims?.some(x=>x.card===card))t.pilot.delayWindow.aims.find(x=>x.card===card).target=wrong;
              else {s.pilot.delayWindow.menu[c.choice]=s.actor;}
            }],
          ];
          for(const [name,mutate] of mutations){
            const sb=structuredClone(before),tb=structuredClone(next),cb=structuredClone(c);mutate(sb,tb,cb);
            assert.ok(!reuseUse(sb,cb,tb.transfers)||!placementMatches(sb,tb,cb),name);
            assert.throws(()=>certify(sb,tb,cb),name);hostRejects++;
            const bad=structuredClone(trace);
            if(bad.moves.length>1)bad.moves.at(-2).next=sb;else bad.initial=sb;
            bad.moves.at(-1).action=cb;bad.moves.at(-1).next=tb;
            verify(dir+"/"+name+".ndjson",bad,true);
          }
        }
      }else{assert.equal(e.address.skillId,yonglueSkill.id);assert.ok(["slash","miss"].includes(e.address.branchId));}
    }
  }
  assert.ok(selected);assert.ok(m.state.result);assert.ok(mid>0);assert.ok(offers>0);
  if(decline){assert.equal(offers,refusals);assert.equal(seen.size,0);}
  else {assert.deepEqual([...seen.keys()].sort(),["sk-2746/base","sk-2747/miss","sk-2747/slash"]);assert.equal(hostRejects,4);assert.ok(supplies>0);}
  runs.push(trace);
  const save=encode(m);assert.equal(encode(restore(mode,save)),save);
  const path=dir+"/"+(decline?"decline":"accept"),bad=structuredClone(trace);
  const pick=bad.moves.find(x=>x.action.kind===0&&x.action.stamp>6);assert.ok(pick);pick.action.choice=9999;
  verify(path+"-negative.ndjson",bad,true);verify(path+".ndjson",trace);
  const report={version,revision:hanHero.revision,seed:0,decline,steps:trace.moves.length,result:m.state.result,branches:Object.fromEntries(seen),midRestores:mid,offers,refusals,supplies,hostRejects,saveSHA:hash(save),traceSHA:hash(JSON.stringify(trace)+"\n")};
  writeFileSync(path+".json",JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report));
}

for(const key of ["delayWindow","judgment","suitWindow"]){
  const copy=structuredClone(runs[0]);
  copy.initial.pilot[key].program=2400001;
  assert.throws(()=>checkOpening(copy.initial),/initial/);
  verify(dir+"/forged-opening-"+key+".ndjson",copy,true,/invalid initial frame/);
}
assert.equal(cases.size,26);
for(const [name,{trace,index,bad}] of cases){
  const copy=structuredClone(trace);
  copy.moves[index].next=bad;
  verify(dir+"/"+name+".ndjson",copy,true,new RegExp("rejected after revision "+index+","));
}
if(!hostOnly)checkDelayChoices(runs,dir,["delayReuse","delayClear"]);
console.log("Delayed-trick counterexamples",cases.size);
