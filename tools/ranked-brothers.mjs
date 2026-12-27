import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,chooseBotAction,encode,restore,trySubmit,checkState} from "../engine/index.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {decide07} from "../tests/h207.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {basePack} from "../engine/generated.ts";
export const brothersKey="msgs-2468-classic";
export function decideBrothers(g){
  const v=perspective(g,g.prompt.actor);
  if(g.draft||v.players[v.viewer].general?.versionKey!==brothersKey)return decide07(g,brothersKey);
  const usable=v.actions.filter(a=>a.via&&(a.type==="respond"||
    a.type==="play"&&(a.target!=null&&v.players[a.target].team!==v.players[v.viewer].team&&["杀","火杀","雷杀"].includes(a.as)||a.as==="桃")));
  const equip=v.actions.find(a=>a.type==="play"&&!a.via&&v.scenario.cards[a.card].family==="装备");
  return (g.seed%2===0?equip:undefined)??usable.find(a=>a.materials.some(id=>Object.values(g.players[v.viewer].equipment).includes(id)))??usable[0]??chooseBotAction(v);
}
export function checkBrothers(g,t,a){
  const s=rankedFrame(g),next=rankedFrame(t),c=command(a),p=g.players[a.actor];
  assert.deepEqual(s.book,basePack.rules);assert.deepEqual(next.book,basePack.rules);
  const cues=t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===brothersKey);
  const use=(c.kind===2||c.kind===6)&&c.choice===2469;
  assert.equal(next.pilot.yizan,s.pilot.yizan+Number(use));
  const wake=!s.pilot.longyuan&&next.pilot.longyuan;
  if(wake){
    assert.ok(next.pilot.yizan>=3&&next.ticks.some(t=>t.kind===2&&t.value===0));
    assert.equal(t.players[t.turn.seat].general.versionKey,brothersKey);
    assert.ok(cues.some(e=>e.origin.skillId==="sk-2470"));
  }
  assert.equal(cues.filter(e=>e.origin.skillId==="sk-2470").length,Number(wake));
  assert.equal(cues.filter(e=>e.origin.skillId==="sk-2469").length,Number(use));
  if(!use)return wake?["wake"]:[];
  assert.equal(p.general.versionKey,brothersKey);
  assert.equal(c.costs.length,s.pilot.longyuan?1:2);
  assert.equal(new Set(c.costs).size,c.costs.length);
  assert.ok(c.costs.some(id=>g.scenario.cards[id].family==="基本"));
  const paid=t.transfers.filter(m=>m.dst===2&&[3+4*a.actor,4+4*a.actor].includes(m.src));
  assert.deepEqual(paid.map(m=>m.id),c.costs);
  assert.ok(paid.every(m=>m.src===(p.hand.includes(m.id)?3+4*a.actor:4+4*a.actor)&&
    (p.hand.includes(m.id)||Object.values(p.equipment).includes(m.id))));
  return [s.pilot.longyuan?"single":"pair",a.type,a.as,...(paid.some(m=>m.src===4+4*a.actor)?["gear"]:[]),...(wake?["wake"]:[])];
}
function at(s,seed,rev){
  let m=newMatch(s,seed);
  while(m.state.revision<rev)m=submit(m,decideBrothers(m.state));
  return m;
}
export function brothersPrefixRuns(s){
  const m=at(s,5,10),g=m.state,v=perspective(g,g.prompt.actor);
  const a=v.actions.find(a=>a.via),pass=v.actions.find(a=>a.type==="pass");
  assert.ok(a&&pass);
  const saved=encode(m),loaded=restore(s,saved);assert.deepEqual(loaded.state,g);
  for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{materials:[a.materials[0],a.materials[0]]},{materials:[a.materials[0]]},{via:undefined}]){
    assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
  }
  const no=submit(loaded,pass);checkState(no.state);assert.deepEqual(checkBrothers(g,no.state,pass),[]);
  assert.equal(no.state.h108c.uses,g.h108c.uses);
  const before=at(s,5,35),after=at(s,5,52);
  assert.equal(before.state.h108c.uses,3);assert.equal(before.state.h108c.awake,false);
  assert.equal(after.state.h108c.awake,true);assert.equal(after.state.h108c.uses,4);
  return [{seed:5,inputs:no.moves},{seed:5,inputs:before.moves},{seed:5,inputs:after.moves}];
}
export function verifyBrothersHost(s=rankedPairs(brothersKey)){
  const coverage=new Set(),receipts=[];
  for(const seed of [5,1,4]){
    let m=newMatch(s,seed),resumes=0;
    const seen=new Set(),frames=[];
    while(m.state.prompt&&m.state.revision<1000){
      const g=m.state,a=decideBrothers(g);const saved=encode(m);
      if(a.via){
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{via:undefined}]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
        m=restore(s,saved);assert.deepEqual(m.state,g);resumes++;
      }
      m=submit(m,a);checkState(m.state);
      for(const x of checkBrothers(g,m.state,a))seen.add(x);
      frames.push({action:command(a),next:rankedFrame(m.state)});
    }
    const t=m.state,seat=t.players.findIndex(p=>p.general?.versionKey===brothersKey);
    assert.ok(seat>=0&&t.result!==null&&t.h108c.awake&&seen.has("pair")&&seen.has("single"));
    assert.deepEqual(restore(s,encode(m)).state,t);
    const result=t.winners.includes(seat)?"win":"loss";coverage.add(result);for(const x of seen)coverage.add(x);
    receipts.push({seed,seat,result,winner:t.result,death:t.players[seat].life==="dead",moves:t.revision,uses:t.h108c.uses,resumes,coverage:[...seen],hostSha256:createHash("sha256").update(JSON.stringify(frames)).digest("hex")});
  }
  for(const x of ["win","loss","wake","pair","single","gear","play","respond","杀","闪","桃","酒"])assert.ok(coverage.has(x),x);
  const prefixes=brothersPrefixRuns(s).map(r=>({seed:r.seed,moves:r.inputs.length}));
  return {receipts,prefixes};
}
if(process.argv[1]?.endsWith("ranked-brothers.mjs"))console.log(JSON.stringify(verifyBrothersHost(),null,2));
