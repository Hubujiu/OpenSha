import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {versions,trialGeneral} from "../../engine/abilities/h110.ts";
import {identity} from "../../.nsh/h110/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/h110/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/h110/engine/index.ts";
import {project,command,authorize} from "../../.nsh/h110/engine/kernel.ts";
import {sealScenario,definePack} from "../../.nsh/h110/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const root=".nsh/h110/";
const fuhun=process.argv[2]==="--fuhun";
const verifyFuhun=fuhun?(await import("./check-fuhun.mjs")).checkFuhun:null;
const fuli=process.argv[2]==="--fuli";
const verifyFuli=fuli?(await import("./fuli.mjs")).checkFuli:null;
const shizhi=process.argv[2]==="--shizhi";
function play(v,seed){
  const key=v.versionKey+(fuhun?"-fuhun":"")+(fuli?"-fuli":"")+(shizhi?"-shizhi-"+seed:"");
  const base=identity(4),hero=trialGeneral(v.versionKey);
  const own={bindTo:{general:{name:v.versionKey}},requireAll:[{isActor:{who:"owner"}}]};
  const modifier=v.versionKey==="msgs-1541-classic"?{rulePack:definePack([
    {...own,id:1539,title:"马术",point:"@distance",replace:{add:{n:-1}}}
  ])}:{};
  const scenario=sealScenario({...base,...modifier,id:"h110-"+v.versionKey+"-"+v.revision,identity:{
    roles:base.identity.roles,generals:[...base.identity.generals.slice(0,11),hero]}});
  let m=newMatch(scenario,seed),owner;
  const trace={initial:project(m.state),moves:[]},events=[];
  while(!m.state.result){
    const s=m.state,q=s.prompt,view=perspective(s,q.actor);
    if(s.revision>900)throw Error("unfinished");
    const index=view.candidates.findIndex(h=>h.versionKey===v.versionKey);
    if(index>=0)owner=q.actor;
    const attack=shizhi && seed===186 && owner!==undefined && q.actor!==owner && q.kind==="play" &&
      view.actions.find(a=>a.type==="play" && (a.target===owner && s.scenario.cards[a.card].name==="决斗" ||
        s.scenario.cards[a.card].name==="南蛮入侵"));
    const reply=shizhi && q.actor===owner && view.actions.find(a=>a.type==="respond" && a.as==="杀" &&
      (seed===92 || seed===186 && !a.materials && s.scenario.cards[a.card].name==="闪"));
    const action=attack || reply || (q.kind==="pick" && q.title.startsWith("H110 ")?view.actions[0]:index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view));
    const before=JSON.stringify(s);
    assert.equal(trySubmit(m,{...action,at:-1}).accepted,false);
    assert.equal(JSON.stringify(s),before);
    const forced=shizhi && !action.materials && action.actor===owner && action.as==="杀" && s.scenario.cards[action.card].name==="闪";
    if(shizhi && seed===92 && s.revision===30){
      assert.equal(action.materials.length,2);
      assert.equal(s.scenario.cards[action.card].name,"闪");
      assert.equal(action.as,"杀");
      assert.equal(q.kind,"duel");
    }
    if(forced){
      if(action.type==="respond")assert.equal(q.kind,"duel");
      const frame=project(s),cmd=command(action);
      assert.equal(s.players[owner].hp,1);
      authorize(frame,cmd);
      for(const change of [{hp:2},{general:"msgs-13237-classic"}]){
        const expired=structuredClone(frame);
        Object.assign(expired.people[owner],change);
        assert.throws(()=>authorize(expired,cmd),/card or skill/);
      }
      assert.throws(()=>authorize(frame,{...cmd,name:""}),/card or skill/);
      assert.equal(trySubmit(m,{...action,as:undefined}).accepted,false);
      assert.equal(JSON.stringify(s),before);
    }
    m=submit(m,action);
    if(forced){
      assert.equal(trySubmit(m,action).accepted,false);
      assert.deepEqual(restore(scenario,encode(m)).state,m.state);
      assert.ok(!m.state.players[owner].hand.includes(action.card));
    }
    const next=m.state;
    checkState(next);
    if(fuhun && [28,35,40].includes(next.revision)){
      m=restore(scenario,encode(m));
      assert.deepEqual(m.state,next);
    }
    if(fuli && next.revision===297){
      const emitted=next.events.filter(e=>e.seq>s.sequence && e.actor===owner).map(e=>e.type);
      assert.ok(emitted.join(",").includes("dying,skill,heal,flip"),emitted.join(","));
      assert.equal(next.h110a.revived,true);
      m=restore(scenario,encode(m));
      assert.deepEqual(m.state,next);
    }
    assert.equal(JSON.stringify(s),before);
    trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
    if(owner===undefined || next.draft)continue;
    assert.equal(next.players[owner].general.versionKey,v.versionKey);
    const spectator=perspective(next,(owner+1)%4);
    assert.ok(!("h110a" in spectator || "h110b" in spectator || "h110c" in spectator));
    for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
      assert.equal(e.actor,owner);
      assert.equal(e.origin.versionKey,v.versionKey);
      if(!events.length)assert.deepEqual(restore(scenario,encode(m)).state,next);
      if(e.origin.skillId==="sk-3371"){
        assert.ok(forced);
        assert.equal(e.name,"矢志");
        assert.equal(e.origin.sourceId,"printed");
      }
      events.push({at:next.revision,seq:e.seq,...e.origin});
    }
  }
  if(shizhi){
    const at=seed===0?232:seed===92?31:65;
    assert.equal(events.filter(e=>e.at===at && e.skillId==="sk-3371").length,seed===92?0:1);
    assert.equal(trace.moves[at-1].action.kind,seed===0?2:6);
  }
  if(!events.length)return;
  const raw=encode(m);
  assert.deepEqual(restore(scenario,raw).state,m.state);
  assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"old"})));
  const file=root+key+".trace.ndjson",data=JSON.stringify(trace)+"\n";
  writeFileSync(file,data);
  execFileSync(root+"formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
  if(shizhi && seed!==92){
    const index=seed===0?231:64;
    const negative=root+key+".raw-flash.ndjson";
    const moves=trace.moves.slice(0,index+1);
    moves[index]={...moves[index],action:{...moves[index].action,name:""}};
    writeFileSync(negative,JSON.stringify({initial:trace.initial,moves})+"\n");
    const rejected=spawnSync(root+"formal/.lake/build/bin/rules",["prefix",negative],{encoding:"utf8"});
    assert.notEqual(rejected.status,0);
    assert.ok((rejected.stdout+rejected.stderr).includes("rejected after revision "+index+","));
  }
  if(fuhun)verifyFuhun(trace,events,root);
  if(fuli)verifyFuli(trace,events,root);
  const record={versionKey:v.versionKey,seed,owner,steps:m.state.revision,result:m.state.result,events,
    saveSha256:hash(raw),traceSha256:hash(data)};
  writeFileSync(root+key+".json",JSON.stringify(record,null,2)+"\n");
  console.log(v.name,seed,owner,record.steps,record.result,[...new Set(events.map(e=>e.skillId))]);
  return true;
}
for(const v of versions){
  if(fuhun){
    if(v.versionKey==="msgs-3256-classic")assert.ok(play(v,0));
    continue;
  }
  if(fuli){
    if(v.versionKey==="msgs-2741-classic")assert.ok(play(v,0));
    continue;
  }
  if(shizhi){
    if(v.versionKey==="msgs-3369-classic")for(const seed of [0,186,92])assert.ok(play(v,seed));
    continue;
  }
  if(process.argv[2] && !v.versionKey.includes(process.argv[2]))continue;
  const seed=({"msgs-2741-classic":7,"msgs-1541-classic":1,"msgs-3369-classic":1})[v.versionKey]??0;
  try{assert.equal(play(v,seed),true,v.name+" no observed trigger")}
  catch(e){console.error(v.name,seed,e.stack.slice(0,800));process.exitCode=1}
}
