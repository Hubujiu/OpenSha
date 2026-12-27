import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,encode,restore,trySubmit,checkState,legalActions} from "../engine/index.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {decideThird} from "../tests/h3-third.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {basePack} from "../engine/generated.ts";
export const zhongKey="msgs-263-classic",expel=zhongKey+"/sk-273";
export const decideZhong=g=>decideThird(g,zhongKey,g.seed%2);
const zone=i=>43+i,hand=i=>3+4*i;
export function checkZhong(g,t,a){
  const b=rankedFrame(g),f=rankedFrame(t),q=g.prompt,p=g.players[a.actor];
  assert.deepEqual(b.book,basePack.rules);assert.deepEqual(f.book,basePack.rules);
  const cues=t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===zhongKey);
  if(a.type==="activate"&&a.name===expel){
    assert.ok(p.spent.includes(zhongKey+"/sk-265")&&!g.turn.flags.includes(expel));
    assert.equal(f.pilot.tag,"zhongExpel");assert.deepEqual(t.transfers,[]);assert.deepEqual(cues,[]);
    return [];
  }
  if(q?.kind!=="pick"||!/^(权计|自立|排异)/.test(q.title))return [];
  assert.equal(a.type,"choose");assert.equal(p.general.versionKey,zhongKey);
  assert.equal(q.actor,a.actor);
  const step=q.options[a.index].steps[0],owner=a.actor;
  if(!step){
    assert.ok(q.title==="权计"||q.title.startsWith("排异"));
    assert.deepEqual(cues,[]);
    assert.ok(!t.transfers.some(m=>m.dst===zone(owner)||m.src===zone(owner)));
    return ["cancel"];
  }
  assert.equal(step.kind,"dz");
  if(step.stage==="drawOne"){
    assert.equal(b.pilot.tag,"zhongOffer");
    assert.equal(b.pilot.zhongHit,step.seq);assert.equal(b.pilot.zhongPoint,step.point);
    const hit=g.events.find(e=>e.seq===step.seq);
    assert.ok(hit.type==="damage"&&hit.actor===owner&&hit.amount===b.pilot.zhongAmount&&step.point<hit.amount);
    const flag=zhongKey+"/sk-264/"+step.seq+"/"+step.point;
    assert.ok(!g.turn.flags.includes(flag)&&t.turn.flags.includes(flag));
    assert.equal(f.pilot.tag,"zhongStore");
    for(const field of ["zhongHit","zhongPoint","zhongAmount"])assert.equal(f.pilot[field],b.pilot[field]);
    assert.equal(cues.length,1);assert.deepEqual(cues[0].origin,{versionKey:zhongKey,skillId:"sk-264",sourceId:"printed",branchId:"store"});
    assert.equal(t.transfers.filter(m=>m.src===0&&m.dst===hand(owner)).length,1);
    assert.deepEqual(t.players[owner].fields??[],p.fields??[]);
    return ["store",...(step.point===1?["multi-point"]:[])];
  }
  if(step.stage==="store"){
    assert.equal(b.pilot.tag,"zhongStore");assert.equal(step.card,p.hand[a.index]);
    assert.ok(t.transfers.some(m=>m.id===step.card&&m.src===hand(owner)&&m.dst===2));
    assert.ok(t.transfers.some(m=>m.id===step.card&&m.src===2&&m.dst===zone(owner)));
    assert.deepEqual(t.players[owner].fields,[...p.fields??[],step.card]);assert.deepEqual(cues,[]);
    return [];
  }
  if(step.stage==="draw"||step.stage==="heal"){
    assert.equal(b.pilot.tag,"zhongWake");assert.equal(g.turn.seat,owner);assert.equal(g.turn.phase,"prepare");
    assert.ok((p.fields?.length??0)>=3&&!p.spent?.includes(zhongKey+"/sk-265"));
    assert.equal(t.players[owner].maxHp,p.maxHp-1);
    assert.ok(t.players[owner].spent.includes(zhongKey+"/sk-265"));
    assert.equal(cues.length,1);assert.deepEqual(cues[0].origin,{versionKey:zhongKey,skillId:"sk-265",sourceId:"printed",branchId:step.stage});
    if(step.stage==="heal")assert.ok(p.hp<p.maxHp&&t.changes[owner].some(d=>d.kind===2&&d.amount===1));
    else assert.ok(t.transfers.filter(m=>m.src===0&&m.dst===hand(owner)).length>=2);
    return [step.stage,"awake"];
  }
  assert.equal(step.stage,"expel");assert.equal(b.pilot.tag,"zhongExpel");
  assert.ok(p.spent.includes(zhongKey+"/sk-265")&&!g.turn.flags.includes(expel));
  const opts=p.fields.flatMap(card=>g.players.filter(t=>t.life==="alive").map(t=>({card,target:t.seat})));
  assert.deepEqual(q.options.slice(0,-1).map(o=>({card:o.steps[0].card,target:o.steps[0].target})),opts);
  assert.deepEqual(opts[a.index],{card:step.card,target:step.target});
  assert.ok(t.transfers.some(m=>m.id===step.card&&m.src===zone(owner)&&m.dst===1));
  assert.deepEqual(t.players[owner].fields,p.fields.filter(id=>id!==step.card));
  const draws=t.transfers.filter(m=>m.src===0&&m.dst===hand(step.target));assert.equal(draws.length,2);
  const strike=step.target!==owner&&g.players[step.target].hand.length+2>p.hand.length;
  assert.equal(cues.length,1);assert.deepEqual(cues[0].origin,{versionKey:zhongKey,skillId:"sk-273",sourceId:"sk-265",branchId:strike?"strike":"supply"});
  assert.equal(t.changes[step.target].some(d=>d.kind===0&&d.amount===1),strike);
  assert.ok(t.turn.flags.includes(expel));return [strike?"strike":"supply","derived"];
}
function at(s,seed,rev){let m=newMatch(s,seed);while(m.state.revision<rev)m=submit(m,decideZhong(m.state));return m;}
export function zhongPrefixRuns(s){
  const out=[];
  for(const [seed,revision,title] of [[1,30,"权计"],[1,105,"排异 · 移去一张权"]]){
    const m=at(s,seed,revision),g=m.state,v=perspective(g,g.prompt.actor);
    assert.equal(v.prompt.title,title);
    const a=v.actions.at(-1);assert.equal(v.prompt.options.at(-1).label,"放弃");
    const saved=encode(m),loaded=restore(s,saved);assert.deepEqual(loaded.state,g);
    for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:v.actions.length}]){
      assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
    }
    const no=submit(loaded,a);checkState(no.state);assert.deepEqual(checkZhong(g,no.state,a),["cancel"]);
    out.push({seed,inputs:no.moves});
  }
  const before=at(s,1,103),after=at(s,1,104),actor=before.state.prompt.actor;
  assert.ok(!before.state.players[actor].spent?.includes(zhongKey+"/sk-265"));
  assert.ok(legalActions(before.state).every(a=>a.name!==expel));
  assert.ok(legalActions(after.state).some(a=>a.name===expel));
  const illegal={type:"activate",name:expel,actor,at:103};
  assert.equal(trySubmit(before,illegal).accepted,false);
  return out;
}
export function verifyZhongHost(s=rankedPairs(zhongKey)){
  const coverage=new Set(),receipts=[];
  for(const seed of [1,4]){
    let m=newMatch(s,seed),resumes=0,seen=new Set(),frames=[];
    while(m.state.prompt&&m.state.revision<1200){
      const g=m.state,a=decideZhong(g),saved=encode(m);
      if(g.prompt.kind==="pick"&&/^(权计|自立|排异)/.test(g.prompt.title)){
        const v=perspective(g,(a.actor+1)%4);assert.deepEqual(v.actions,[]);assert.deepEqual(v.prompt.options,[]);
        m=restore(s,saved);assert.deepEqual(m.state,g);resumes++;
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:9999}]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
      }
      m=submit(m,a);checkState(m.state);
      for(const x of checkZhong(g,m.state,a))seen.add(x);
      frames.push({action:command(a),next:rankedFrame(m.state)});
    }
    const t=m.state,seat=t.players.findIndex(p=>p.general?.versionKey===zhongKey),result=t.winners.includes(seat)?"win":"loss";
    assert.ok(seat>=0&&t.result!==null&&seen.has("store")&&seen.has("awake")&&seen.has("derived"));
    assert.deepEqual(restore(s,encode(m)).state,t);coverage.add(result);for(const x of seen)coverage.add(x);
    receipts.push({seed,seat,result,winner:t.result,death:t.players[seat].life==="dead",moves:t.revision,resumes,coverage:[...seen],hostSha256:createHash("sha256").update(JSON.stringify(frames)).digest("hex")});
  }
  for(const x of ["win","loss","store","multi-point","draw","heal","strike","supply","awake","derived"])assert.ok(coverage.has(x),x);
  return {receipts,prefixes:zhongPrefixRuns(s).map(r=>({seed:r.seed,moves:r.inputs.length}))};
}
if(process.argv[1]?.endsWith("ranked-zhong.mjs"))console.log(JSON.stringify(verifyZhongHost(),null,2));
