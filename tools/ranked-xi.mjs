import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,encode,restore,trySubmit,checkState} from "../engine/index.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {decideThird} from "../tests/h3-third.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {basePack} from "../engine/generated.ts";
export const xiKey="msgs-3956-classic";
export const decideXi=g=>decideThird(g,xiKey,g.seed%2);
const hand=i=>3+4*i,gear=i=>4+4*i,delay=i=>5+4*i;
const mirrorFlag=seq=>xiKey+"/sk-3963/"+seq,planFlag=seq=>xiKey+"/sk-3964/"+seq;
function related(g,t){return t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===xiKey)}
export function checkXi(g,t,a){
  const b=rankedFrame(g),f=rankedFrame(t),q=g.prompt,ms=t.transfers,cues=related(g,t),seen=[];
  assert.deepEqual(b.book,basePack.rules);assert.deepEqual(f.book,basePack.rules);
  const owner=t.players.findIndex(p=>p.general?.versionKey===xiKey);
  if(owner<0||t.draft)return [];
  const fresh=t.events.filter(e=>e.seq>g.sequence&&(e.type==="heal"||e.type==="damage"));
  assert.deepEqual(f.pilot.xiAudit?.xiHealth.filter(e=>e.seq>g.sequence).map(e=>[e.seq,e.actor,e.kind,e.amount]),
    fresh.map(e=>[e.seq,e.actor,e.type==="damage"?0:2,e.amount]));
  for(const [i,c] of t.changes.entries()){
    assert.deepEqual(fresh.filter(e=>e.actor===i).map(e=>[e.type==="damage"?0:2,e.amount]),
      c.filter(d=>d.kind===0||d.kind===2).map(d=>[d.kind,d.amount]));
  }
  const cue=branch=>{const xs=cues.filter(e=>e.origin.branchId===branch);assert.ok(xs.length);assert.ok(xs.every(e=>e.actor===owner));return xs;};
  if(g.xi3956){
    const j=g.xi3956.target;
    assert.equal(t.xi3956?.target,j);assert.equal(t.xi3956?.actor,owner);
    const mirrored=f.pilot.xiAudit?.xiMirrored,available=[...b.pilot.xiAudit?.xiPending??[],...fresh.filter(e=>e.actor===j).map(e=>e.seq)];
    assert.equal(new Set([...f.pilot.xiAudit?.xiPending,...mirrored.map(r=>r.source)]).size,f.pilot.xiAudit?.xiPending.length+mirrored.length);
    assert.ok([...f.pilot.xiAudit?.xiPending,...mirrored.map(r=>r.source)].every(seq=>available.includes(seq)));
    for(const [k,r] of mirrored.entries()){
      const src=t.events.find(e=>e.seq===r.source),trigger=t.events.find(e=>e.seq===r.seq);
      assert.ok(src&&(src.type==="damage"||src.type==="heal")&&src.actor===j);
      assert.ok(trigger.origin?.skillId==="sk-3963"&&trigger.origin.branchId===src.type&&trigger.actor===owner);
      assert.equal(src.turn,g.turn.number);
      assert.ok(t.turn.number!==g.turn.number||t.turn.flags.includes(mirrorFlag(src.seq)));
      const next=mirrored[k+1]?.seq??t.sequence+1,actual=fresh.filter(e=>e.actor===owner&&e.seq>r.seq&&e.seq<next&&e.type===src.type);
      if(src.type==="damage"){
        assert.equal(t.players[j].life,"alive");
        assert.ok(actual.some(e=>e.amount===src.amount&&e.source===null&&e.nature==="normal"));
        seen.push("damage");if(src.amount>1)seen.push("multi-damage");
      }else{
        const p=g.players[owner];const hp=fresh.filter(e=>e.actor===owner&&e.seq<r.seq).reduce((n,e)=>n+(e.type==="heal"?e.amount:-e.amount),p.hp);
        const amount=Math.max(0,Math.min(src.amount,p.maxHp-hp));
        if(amount){assert.ok(actual.some(e=>e.amount===amount));seen.push("real-heal");}
        else assert.deepEqual(actual,[]);
        seen.push("heal");
      }
    }
    assert.equal(cues.filter(e=>["damage","heal"].includes(e.origin.branchId)).length,mirrored.length);
    if(available.some(seq=>!f.pilot.xiAudit?.xiPending.includes(seq)&&!mirrored.some(r=>r.source===seq))&&
      t.players[j].life==="dead"&&t.players[owner].life==="alive")seen.push("no-mirror-death");
  }
  // Active/queued decisions and consumed flags exhaust each actual damage point.
  for(const e of fresh.filter(e=>e.actor===owner&&e.type==="damage")){
    if(t.players[owner].life!=="dead"&&t.result===null&&e.turn===t.turn.number){
      const count=f.pilot.xiAudit?.xiOffers.filter(seq=>seq===e.seq).length+t.turn.flags.filter(x=>x===planFlag(e.seq)).length;
      assert.equal(count,e.amount);
      if(e.amount>1)seen.push("multi-plan");
    }
  }
  if(q?.kind!=="pick")return seen;
  const step=q.options[a.index].steps[0];
  if(!step||step.kind!=="xy"){
    if(q.actor===owner&&q.title.startsWith("天妒")&&!step){assert.equal(cues.filter(e=>e.origin.branchId==="base").length,0);return [...seen,"cancel"];}
    return seen;
  }
  assert.equal(q.actor,owner);assert.equal(a.type,"choose");
  if(step.stage==="choose"){
    assert.equal(b.pilot.tag,"xiChoose");assert.equal(g.turn.number,1);assert.equal(g.turn.phase,"prepare");
    assert.equal(g.xi3956,undefined);assert.notEqual(step.target,owner);
    assert.equal(t.xi3956.target,step.target);cue("choose");return [...seen,"choose"];
  }
  if(step.stage==="judge"){
    assert.equal(b.pilot.tag,"xiJudge");assert.equal(b.pilot.xiAudit?.xiJudgeSeq,step.event.seq);
    const e=g.events.find(e=>e.seq===step.event.seq);assert.equal(e.type,"damage");assert.equal(e.actor,owner);
    assert.ok(g.turn.flags.filter(x=>x===planFlag(e.seq)).length<e.amount);
    assert.ok(t.turn.number!==g.turn.number||t.turn.flags.filter(x=>x===planFlag(e.seq)).length===g.turn.flags.filter(x=>x===planFlag(e.seq)).length+1);
    if(step.accept){cue("judge");assert.ok(ms.some(m=>m.src===0&&m.dst===2));return [...seen,"judge"];}
    assert.equal(cues.filter(e=>e.origin.branchId==="judge").length,0);return [...seen,"cancel"];
  }
  if(step.stage==="envy"){
    assert.equal(b.pilot.tag,"xiEnvy");assert.equal(b.pilot.xiAudit?.xiJudgeCard,step.card);assert.ok(g.resolving.includes(step.card));
    assert.ok(ms.some(m=>m.id===step.card&&m.src===2&&m.dst===hand(owner)));
    cue("base");return [...seen,"base"];
  }
  assert.equal(step.stage,"finish");
  if(g.xi3956.plan==="red"){
    assert.equal(b.pilot.tag,"xiRed");const branch=step.target===g.xi3956.target?"double":"red",n=branch==="double"?2:1;
    assert.deepEqual(ms.filter(m=>m.src===0).slice(0,n).map(m=>m.dst),Array.from({length:n},()=>hand(step.target)));
    cue(branch);seen.push(branch);
  }else{
    assert.equal(b.pilot.tag,"xiBlack");let first=ms[0],p=g.players[step.target];
    assert.equal(first.dst,1);
    if(step.card===null){assert.equal(first.src,hand(step.target));assert.ok(p.hand.includes(first.id));}
    else {assert.equal(first.id,step.card);assert.ok(first.src===gear(step.target)&&Object.values(p.equipment).includes(first.id)||
      first.src===delay(step.target)&&p.delays.some(x=>x.card===first.id)||first.src===hand(owner)&&step.target===owner&&p.hand.includes(first.id));}
    cue("black");seen.push("black");
  }
  assert.equal(t.xi3956.plan,undefined);
  return seen;
}
function at(s,seed,rev){let m=newMatch(s,seed);while(m.state.revision<rev)m=submit(m,decideXi(m.state));return m;}
export function xiPrefixRuns(s){
  const out=[];
  for(const [seed,rev,title] of [[58,17,"筹策 · 是否判定"],[58,15,"天妒"]]){
    const m=at(s,seed,rev),g=m.state,v=perspective(g,g.prompt.actor),a=v.actions.at(-1);
    assert.ok(v.prompt.title.startsWith(title));assert.equal(v.prompt.options.at(-1).label,"放弃");
    const saved=encode(m),loaded=restore(s,saved);assert.deepEqual(loaded.state,g);
    for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:v.actions.length}]){
      assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
    }
    const no=submit(loaded,a);checkState(no.state);assert.ok(checkXi(g,no.state,a).includes("cancel"));
    out.push({seed,inputs:no.moves});
  }
  const death=at(s,91,86);
  assert.equal(death.state.players[death.state.xi3956.target].life,"dead");
  assert.equal(death.state.players[death.state.xi3956.actor].life,"alive");
  out.push({seed:91,inputs:death.moves});
  return out;
}
export function verifyXiHost(s=rankedPairs(xiKey)){
  const coverage=new Set(),receipts=[];
  for(const seed of [58,91]){
    let m=newMatch(s,seed),resumes=0,seen=new Set(),frames=[];
    while(m.state.prompt&&m.state.revision<1200){
      const g=m.state,a=decideXi(g),saved=encode(m);
      const p=rankedFrame(g).pilot;
      if(g.prompt.kind==="pick"&&["xiChoose","xiJudge","xiEnvy","xiRed","xiBlack"].includes(p.tag)){
        const v=perspective(g,(a.actor+1)%4);assert.deepEqual(v.actions,[]);assert.deepEqual(v.prompt.options,[]);
        m=restore(s,saved);assert.deepEqual(m.state,g);resumes++;
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:9999}]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
      }else if(p.xiAudit?.xiPending?.length){m=restore(s,saved);assert.deepEqual(m.state,g);resumes++;}
      m=submit(m,a);checkState(m.state);
      for(const x of checkXi(g,m.state,a))seen.add(x);
      frames.push({action:command(a),next:rankedFrame(m.state)});
    }
    const t=m.state,seat=t.players.findIndex(p=>p.general?.versionKey===xiKey),result=t.winners.includes(seat)?"win":"loss";
    assert.ok(seat>=0&&t.result!==null&&seen.has("choose")&&seen.has("base")&&seen.has("judge"));
    assert.deepEqual(restore(s,encode(m)).state,t);coverage.add(result);for(const x of seen)coverage.add(x);
    receipts.push({seed,seat,result,winner:t.result,death:t.players[seat].life==="dead",moves:t.revision,resumes,coverage:[...seen],hostSha256:createHash("sha256").update(JSON.stringify(frames)).digest("hex")});
  }
  for(const x of ["win","loss","choose","damage","heal","real-heal","multi-damage","multi-plan","no-mirror-death","judge","base","black","red","double"])assert.ok(coverage.has(x),x);
  return {receipts,prefixes:xiPrefixRuns(s).map(r=>({seed:r.seed,moves:r.inputs.length}))};
}
if(process.argv[1]?.endsWith("ranked-xi.mjs"))console.log(JSON.stringify(verifyXiHost(),null,2));
