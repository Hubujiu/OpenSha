import {negativeReplays} from "./negative-replays.mjs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chooseBotAction,newMatch,perspective,submit,trySubmit,restore,encode,checkState} from "../engine/index.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {suitMatches} from "../engine/atomic/suit-check.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {catalogHero} from "../content/hero-catalog.ts";
import {checkSuitChoices} from "./choice-controls.mjs";
const sunLiuHero=catalogHero("msgs-1532-classic").general;
const guizaoSkill={id:"sk-1549"},jiyuSkill={id:"sk-1550"};
assert.equal(sunLiuHero.revision,41621);
assert.equal(sunLiuHero.name,"孙资刘放");
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {skillTitle} from "../ui/labels.ts";
const dir=".nsh/verify/h4c-sun-liu",version=sunLiuHero.versionKey,mode=pilotIdentity(5,version);
mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const sha=v=>createHash("sha256").update(v).digest("hex");
assert.equal(mode.identity.generals.at(-1).revision,sunLiuHero.revision);
assert.throws(()=>pilotIdentity(4,version));assert.throws(()=>pilotIdentity(5,sunLiuHero.name));
function decide(g,variant,decline=false){
  const v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft&&i>=0)return v.actions[i];
  if(v.prompt?.kind==="pick"&&/^(瑰藻|讥谀)/.test(v.prompt.title)){
    if(decline&&v.prompt.title!=="讥谀 · 弃置一张手牌")return v.actions.at(-1);
    if(variant%2&&v.prompt.title==="瑰藻"&&v.prompt.options[1]?.label==="回复一点体力")return v.actions[1];
    return v.actions[0];
  }
  const skill=v.actions.find(a=>a.type==="activate"&&a.name.startsWith(version+"/"));
  if(skill&&variant!==3&&!decline)return skill;
  return chooseBotAction(v);
}
function verify(path,trace,reject=false){
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);console.log((r.stderr+r.stdout).trim());
}
const runs=[],totals=new Map(),exacts=negativeReplays(runner,"identity");let hostRejects=0;
for(const [seed,variant,decline] of [[2,2,false],[2,3,false],[2,3,true]]){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},seen=new Map(),selected=false,mid=0,offers=0,refusals=0;
  const queue=heroVoiceQueue([]);queue.reset(version);
  while(m.state.prompt&&trace.moves.length<5000){
    const prev=m.state,q=prev.prompt,a=decide(prev,variant,decline);
    if(prev.draft&&perspective(prev,q.actor).candidates.some(h=>h.versionKey===version))selected=true;
    const ownOffer=q.kind==="pick"&&/^(瑰藻|讥谀)/.test(q.title);
    if(q.kind==="pick"){
      const other=perspective(prev,(q.actor+1)%prev.players.length);
      assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
      if(ownOffer){
        assert.deepEqual(restore(mode,encode(m)).state,m.state);mid++;offers++;
        const bad=trySubmit(m,{...a,index:9999});assert.equal(bad.accepted,false);assert.equal(encode(bad.match),encode(m));
      }
    }
    const saved=encode(m),stale=trySubmit(m,{...a,at:prev.revision+1});
    assert.equal(stale.accepted,false);assert.equal(encode(stale.match),saved);
    m=submit(m,a);checkState(m.state);
    const before=project(prev),next=project(m.state),c=command(a);trace.moves.push({action:c,next});
    assert.ok(suitMatches(before,next,c));
    const events=perspective(m.state,0).events.filter(e=>e.seq>prev.sequence),feed=publicVoiceEvents(version,events);
    queue.observe(feed);assert.equal(queue.take(),undefined);
    if(ownOffer&&decline&&q.title!=="讥谀 · 弃置一张手牌"){
      assert.equal(events.some(e=>e.type==="skill"&&e.origin?.versionKey===version),false);refusals++;
    }
    for(const e of feed){
      if(e.address?.kind!=="skill"||e.address.versionKey!==version)continue;
      const event=events.find(x=>x.seq===e.seq),general=m.state.players[event.actor].general;
      assert.equal(e.address.sourceId,"printed");assert.equal(event.type,"skill");assert.equal(general.versionKey,version);
      assert.equal(general.revision,sunLiuHero.revision);assert.equal(event.name,skillTitle(version+"/"+e.address.skillId));
      assert.ok(general.skills.includes(version+"/"+e.address.skillId));
      const key=e.address.skillId+"/"+e.address.branchId;seen.set(key,(seen.get(key)??0)+1);totals.set(key,(totals.get(key)??0)+1);
      assert.deepEqual(restore(mode,encode(m)).state,m.state);mid++;
      if(e.address.skillId===guizaoSkill.id){
        assert.ok(["draw","heal"].includes(e.address.branchId));assert.equal(before.pilot.tag,"suitReward");
        assert.ok(before.pilot.suitWindow.scraps.length>=2);
        assert.equal(new Set(before.pilot.suitWindow.scraps.map(id=>prev.scenario.cards[id].suit)).size,before.pilot.suitWindow.scraps.length);
      }else{
        assert.equal(e.address.skillId,jiyuSkill.id);assert.equal(before.pilot.tag,"suitPay");
        const card=before.pilot.suitWindow.menu[c.choice],owner=before.owner,target=before.actor;
        assert.ok(events.some(x=>x.type==="discard"&&x.actor===target&&x.card===card));
        if(e.address.branchId==="spade"){
          assert.equal(prev.scenario.cards[card].suit,"♠");assert.deepEqual(next.people[owner].edits.filter(x=>x.kind===9),[{kind:9,value:card}]);
          assert.deepEqual(next.people[target].changes.filter(x=>x.kind===1).map(x=>x.amount),[1]);
          if(!hostRejects){
            const other=before.people.findIndex((p,i)=>i!==owner&&p.life===0);assert.ok(other>=0);
            const mutations=[
              ["wrong-code-0",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=0}],
              ["wrong-code-1",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=1}],
              ["wrong-code-2",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=2}],
              ["wrong-code-3",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=3}],
              ["wrong-code-4",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=4}],
              ["wrong-code-5",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=5}],
              ["wrong-code-8",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=8}],
              ["wrong-code-6",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=6}],
              ["wrong-code-7",t=>{t.people[owner].edits.find(x=>x.kind===9).kind=7}],
              ["wrong-owner",t=>{const [edit]=t.people[owner].edits.filter(x=>x.kind===9);t.people[owner].edits=t.people[owner].edits.filter(x=>x.kind!==9);t.people[other].edits.push(edit)}],
              ["wrong-card",t=>{t.people[owner].edits.find(x=>x.kind===9).value=(card+1)%162}],
              ["missing-flip",t=>{t.people[owner].edits=t.people[owner].edits.filter(x=>x.kind!==9);t.people[owner].status.faceDown=!t.people[owner].status.faceDown}],
              ["missing-loss",t=>{t.people[target].changes=t.people[target].changes.filter(x=>x.kind!==1)}],
            ];
            for(const [name,mutate] of mutations){
              const bad=structuredClone(next);mutate(bad);
              assert.throws(()=>certify(before,bad,c),name);hostRejects++;
              const tr=structuredClone(trace);tr.moves.at(-1).next=bad;
              exacts.add(name,tr,before.revision);
              verify(dir+"/"+name+".ndjson",tr,true);
            }
          }
        }else{
          assert.equal(e.address.branchId,"lock");assert.notEqual(prev.scenario.cards[card].suit,"♠");
          assert.equal(next.people.flatMap(p=>p.edits).filter(x=>x.kind===9).length,0);
          assert.equal(next.people[target].changes.filter(x=>x.kind===1).length,0);
        }
      }
    }
  }
  assert.ok(selected);assert.ok(m.state.result);assert.ok(mid>0);assert.ok(offers>0);
  if(decline)assert.ok(refusals>0);
  const save=encode(m);assert.equal(encode(restore(mode,save)),save);
  const path=dir+"/seed-"+seed+"-"+variant+"-"+Number(decline),bad=structuredClone(trace);
  const pick=bad.moves.find(x=>x.action.kind===0&&x.action.stamp>6);assert.ok(pick);pick.action.choice=9999;
  verify(path+"-negative.ndjson",bad,true);verify(path+".ndjson",trace);
  runs.push(trace);
  const report={version,revision:sunLiuHero.revision,seed,variant,decline,steps:trace.moves.length,result:m.state.result,branches:Object.fromEntries(seen),midRestores:mid,offers,refusals,saveSHA:sha(save),traceSHA:sha(JSON.stringify(trace)+"\n")};
  writeFileSync(path+".json",JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report));
}
assert.deepEqual(checkSuitChoices(runs,dir,["suitReward","suitTarget","suitPay"]),
  {windows:{suitTarget:21,suitPay:14,suitReward:2},count:102});
function probe(label,run,when,change){
  const i=run.moves.findIndex(m=>when(m.next.pilot.suitWindow,m.next));
  assert(i>0,label);
  const move=structuredClone(run.moves[i]),before=run.moves[i-1].next;
  change(move.next.pilot.suitWindow,move.next);
  assert(!suitMatches(before,move.next,move.action),label);
  assert.throws(()=>certify(before,move.next,move.action),label);
  exacts.add(label,{initial:run.initial,moves:[...run.moves.slice(0,i),move]},before.revision);
}
const main=runs[0],paid=x=>x.note?.card!=null;
probe("wrong program",main,paid,x=>x.note.program++);
probe("wrong target",main,paid,x=>x.note.target=(x.note.target+1)%5);
probe("wrong origin",main,paid,x=>x.note.actor=(x.note.actor+1)%5);
probe("missing payment",main,paid,x=>x.note=null);
probe("foreign payment",main,paid,x=>x.note.card=(x.note.card+1)%162);
probe("wrong penalty cue",main,paid,x=>x.note.branch="spade");
probe("forged remaining hand",main,paid,x=>x.note.playable.push(999));
probe("premature exhaustion",main,x=>x.note?.playable.length,(x,t)=>{
  x.note.playable=[];t.flags.push(version+"/sk-1550/stop");
});
probe("missing exhaustion",main,x=>paid(x)&&!x.note.playable.length,
  (_,t)=>{t.flags=t.flags.filter(f=>f!==version+"/sk-1550/stop")});
probe("lost suit",main,paid,(_,t)=>{t.flags=t.flags.filter(f=>!f.startsWith("suit/"+version))});
probe("lost target",main,paid,(_,t)=>{t.flags=t.flags.filter(f=>!f.startsWith("picked/"+version))});
probe("missing selection",main,(_,t)=>t.pilot.tag==="suitTarget",x=>x.menu.pop());
probe("missing card",main,(_,t)=>t.pilot.tag==="suitPay",x=>x.menu.pop());
probe("missing scrap",main,x=>x.scraps.length>0,x=>x.scraps.pop());
probe("wrong benefit program",main,(_,t)=>t.pilot.tag==="suitReward",x=>x.program++);
probe("unearned heal",main,x=>x.note?.branch==="draw",x=>x.note.branch="heal");
probe("lost heal",runs[1],x=>x.note?.branch==="heal",x=>x.note=null);
const rejected=exacts.finish();
assert.equal(rejected,30);
console.log("Rejected "+rejected+" typed suit counterexamples at the expected revision.");
assert.deepEqual([...totals.keys()].sort(),["sk-1549/draw","sk-1549/heal","sk-1550/lock","sk-1550/spade"]);
assert.equal(hostRejects,13);console.log(JSON.stringify({branches:Object.fromEntries(totals),hostRejects}));
