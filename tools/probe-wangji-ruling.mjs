// Characterize the frozen pilot. These observations cannot settle the publisher's rules.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {newMatch,perspective,submit,encode,restore,trySubmit} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {wangDecision} from "../tests/wangji.ts";
import {wang} from "../engine/abilities/wangji-binding.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

const mode=pilotIdentity(5,wang),baseline="73639acfca74e555afd0b36ecfba131dfe8633f7";
const frozen=JSON.parse(readFileSync("docs/tasks/hero-bundles/candidates/"+wang+".json","utf8"));
const digest=s=>createHash("sha256").update(s).digest("hex");
const candidates=mode.identity.generals;
assert.equal(candidates.length,26);
// 41393 lists these exact printings. A base general does not stand for a variant.
const chargeNames=["谋赵云","界全琮","谋姜维","谋孟获","谋公孙瓒","谋诸葛瑾","势钟会","势邓艾","谋刘备","界王基"];
assert.deepEqual(candidates.filter(h=>chargeNames.includes(h.name)).map(h=>h.versionKey),[wang]);
const report={baseline,commit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
  mode:mode.id,onlyChargeCandidate:wang,officialRuling:"pending",accepted:false,games:[]};
mkdirSync(".nsh/verify",{recursive:true});
function lean(name,trace,at){
  const file=".nsh/verify/wang-menu-"+name+".ndjson";
  const raw=JSON.stringify(trace)+"\n";writeFileSync(file,raw);
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",file],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,at===undefined?0:1,r.stderr);
  if(at!==undefined)assert.ok(r.stderr.includes("rejected after revision "+at+","),r.stderr);
  return digest(raw);
}
for(const prior of frozen.games){
  const {seed,seat}=prior;
  let m=newMatch(mode,seed);
  const trace={initial:project(m.state),moves:[]},menus=[],charges=[];
  while(m.state.prompt&&m.state.revision<500){
    const g=m.state,q=g.prompt,v=perspective(g,q.actor);
    const counter=seed===13&&q.kind==="counter"&&q.actor===seat&&g.turn.seat===seat;
    const a=(counter?v.actions.find(c=>c.type==="respond"):undefined)??wangDecision(g,seed===1);
    if(q.kind==="pick"&&q.title==="奇制 · 查看手牌"){
      const target=q.options[0].steps[0].target,t=g.players[target],equipment=Object.values(t.equipment);
      assert.equal(q.actor,seat);
      assert.deepEqual(v.prompt.options.map(o=>o.card),t.hand);
      assert.ok(v.prompt.options.every(o=>!equipment.includes(o.card)&&!("steps" in o)));
      for(let i=0;i<5;i++)if(i!==seat){
        const other=perspective(g,i);
        assert.deepEqual(other.actions,[]);assert.deepEqual(other.prompt.options,[]);
        assert.equal(other.prompt.title,"选择中");
      }
      const saved=encode(m);
      m=restore(mode,saved);assert.deepEqual(m.state,g);
      if(equipment.length){
        const invalid=trySubmit(m,{...a,index:v.prompt.options.length,card:equipment[0]});
        assert.ok(!invalid.accepted && invalid.match===m && encode(m)===saved);
      }
      menus.push({revision:g.revision,self:target===seat,hand:t.hand.length,equipment:equipment.length,options:v.prompt.options.length});
    }
    m=submit(m,a);
    trace.moves.push({action:command(a),next:project(m.state)});
    for(const e of m.state.events)if(e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId==="sk-17040"&&e.origin.branchId==="charge"){
      assert.equal(e.actor,seat);
      assert.equal(m.state.players[seat].h4charge.point,g.players[seat].h4charge.point+1);
      assert.deepEqual(m.state.players.filter(p=>p.h4charge).map(p=>p.seat),[seat]);
      charges.push(g.revision);
    }
  }
  assert.equal(m.state.result,prior.result);
  assert.equal(digest(encode(m)),prior.saveSha256);
  assert.equal(lean(seed,trace),prior.traceSha256);
  const selected=menus.find(x=>x.equipment>0&&!x.self)??menus.find(x=>x.equipment>0);
  const bad=structuredClone(trace);
  bad.moves[selected.revision].action.choice=selected.options;
  lean(seed+"-invalid",bad,selected.revision);
  report.games.push({seed,moves:trace.moves.length,menus,charges,rejectedAt:selected.revision});
}
const menus=report.games.flatMap(g=>g.menus);
assert.equal(menus.length,18);
assert.equal(menus.filter(x=>x.equipment).length,16);
assert.ok(menus.some(x=>!x.self&&x.equipment>0));
writeFileSync(".nsh/verify/wang-menu.json",JSON.stringify(report,null,2)+"\n");
console.log("Wang Ji: frozen saves/traces equal, 3 complete Lean matches, 3 invalid indices rejected, 18 menus (16 equipped), ruling pending");
