import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,encode,restore,trySubmit,checkState} from "../engine/index.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {decideThird} from "../tests/h3-third.ts";
import {discardOptions} from "../engine/rules.ts";
import {label} from "../engine/abilities/jobs.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {basePack} from "../engine/generated.ts";
export const duKey="msgs-3776-classic";
export const decideDu=g=>decideThird(g,duKey,g.seed%2);
const hand=i=>3+4*i,gear=i=>4+4*i,zone=i=>43+i;
const heart=(g,ids)=>ids.filter(id=>g.scenario.cards[id].suit==="♥");
const skills=(g,t)=>t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===duKey);
function bounty(g){const b=g.duReward;if(!b)return;assert.notEqual(b.owner,b.holder);
  assert.equal(g.players[b.owner].general.versionKey,duKey);
  assert.notEqual(g.players[b.holder].life,"dead");assert.ok(b.cards.length);
  assert.equal(new Set(b.cards).size,b.cards.length);assert.deepEqual(heart(g,b.cards),b.cards);
  assert.deepEqual(g.players[b.holder].fields,b.cards);
}
export function checkDu(g,t,a){
  const b=rankedFrame(g),f=rankedFrame(t),q=g.prompt,cues=skills(g,t),ms=t.transfers;
  assert.deepEqual(b.book,basePack.rules);assert.deepEqual(f.book,basePack.rules);
  bounty(g);bounty(t);
  const owner=g.players.findIndex(p=>p.general?.versionKey===duKey);
  if(owner<0)return [];
  const observed=[];
  const cue=branch=>{const xs=cues.filter(e=>e.origin.branchId===branch);assert.equal(xs.length,1);assert.equal(xs[0].actor,owner);
    assert.equal(xs[0].origin.sourceId,"printed");assert.equal(xs[0].origin.skillId,["prevent","inspect"].includes(branch)?"sk-3777":"sk-3778");};
  const old=g.duReward;
  if(old&&t.players[old.holder].life==="dead"&&g.players[old.holder].life!=="dead"){
    assert.equal(t.duReward,undefined);
    if(cues.some(e=>e.origin.branchId==="recover")){
      cue("recover");
      for(const id of old.cards){const i=ms.findIndex(m=>m.id===id&&m.src===zone(old.holder)&&m.dst===2);
        assert.ok(i>=0&&ms[i+1].id===id&&ms[i+1].src===2&&ms[i+1].dst===hand(owner));}
      observed.push("recover");
    }else assert.ok(ms.filter(m=>m.src===zone(old.holder)).every(m=>m.dst===1));
  }
  if(q?.kind==="discard"&&g.turn.flags.includes("andong/"+q.actor)){
    const p=g.players[q.actor],hearts=heart(g,p.hand),opts=discardOptions(g,p);
    assert.ok(opts.choices.every(id=>!hearts.includes(id)));
    assert.ok(opts.allowance>=Math.max(0,p.hp)+hearts.length);
    assert.ok(a.type==="discard"&&!hearts.includes(a.card));
    if(hearts.length)observed.push("exempt");
  }
  if(q?.kind!=="pick"||!/^(安东|应势)/.test(q.title))return observed;
  assert.equal(a.type,"choose");
  const step=q.options[a.index].steps[0];
  if(!step||step.kind==="applyDamage"){
    assert.ok(q.title==="安东"||q.title.startsWith("应势"));
    assert.equal(cues.filter(e=>e.origin.branchId!=="recover").length,0);
    assert.ok(!ms.some(m=>m.dst>=43));
    return [...observed,"cancel"];
  }
  assert.equal(step.kind,"dz");
  if(step.stage==="answer"){
    assert.equal(b.pilot.tag,"duOffer");assert.equal(f.pilot.tag,"duAnswer");
    assert.equal(q.actor,owner);assert.equal(t.prompt.actor,step.hit.source);assert.deepEqual(ms,[]);
    assert.equal(cues.length,0);return observed;
  }
  if(step.stage==="inspect"){
    assert.equal(b.pilot.tag,"duAnswer");assert.equal(f.pilot.tag,"duInspect");
    assert.equal(q.actor,step.hit.source);assert.equal(t.prompt.actor,owner);assert.deepEqual(ms,[]);
    const preview=perspective(t,owner);assert.equal(preview.prompt.options[0].label,
      g.players[step.hit.source].hand.map(id=>label(g,id)).join("、")||"没有手牌");
    for(const p of t.players)if(p.seat!==owner){const view=perspective(t,p.seat);assert.deepEqual(view.prompt.options,[]);assert.deepEqual(view.actions,[]);}
    assert.equal(cues.length,0);return observed;
  }
  if(step.stage==="prevent"){
    assert.equal(b.pilot.tag,"duAnswer");assert.equal(q.actor,step.hit.source);
    cue("prevent");assert.equal(t.players[owner].hp,g.players[owner].hp);
    assert.ok(t.turn.number!==g.turn.number||t.turn.flags.includes("andong/"+q.actor));
    return [...observed,"prevent"];
  }
  if(step.stage==="take"){
    assert.equal(b.pilot.tag,"duInspect");assert.equal(q.actor,owner);
    const src=step.hit.source,cards=heart(g,g.players[src].hand);
    assert.deepEqual(ms.filter(m=>m.src===hand(src)&&m.dst===hand(owner)).map(m=>m.id),cards);
    cue("inspect");assert.ok(t.changes[owner].some(d=>d.kind===0&&d.amount===step.hit.damage));
    return [...observed,"inspect",...(cards.some(id=>t.players[owner].hand.includes(id))?["gain"]:[])];
  }
  if(step.stage==="post"){
    assert.equal(b.pilot.tag,"duPost");assert.equal(q.actor,owner);assert.equal(g.turn.phase,"play");assert.equal(old,undefined);
    const p=g.players[owner],cards=heart(g,[...p.hand,...Object.values(p.equipment)]);
    assert.ok(cards.length);assert.deepEqual(t.duReward,{owner,holder:step.target,cards});
    assert.deepEqual(ms.map(m=>[m.id,m.src,m.dst]),cards.flatMap(id=>[[id,p.hand.includes(id)?hand(owner):gear(owner),2],[id,2,zone(step.target)]]));
    assert.deepEqual(t.events.filter(e=>e.seq>g.sequence&&e.type==="reveal"&&e.actor===step.target).map(e=>e.card),cards);
    cue("post");return [...observed,"post",...(cards.some(id=>Object.values(p.equipment).includes(id))?["gear"]:[])];
  }
  assert.equal(step.stage,"reward");assert.equal(b.pilot.tag,"duClaim");assert.ok(old&&step.hit.slash&&step.hit.target===old.holder&&step.hit.source===q.actor);
  assert.equal(q.options[a.index].card,step.card);assert.equal(step.card,old.cards[a.index]);
  assert.deepEqual(ms.slice(0,2).map(m=>[m.id,m.src,m.dst]),[[step.card,zone(old.holder),2],[step.card,2,hand(q.actor)]]);
  const remain=old.cards.filter(id=>id!==step.card);assert.deepEqual(t.duReward,remain.length?{...old,cards:remain}:undefined);
  cue("claim");return [...observed,"claim"];
}
function at(s,seed,rev){let m=newMatch(s,seed);while(m.state.revision<rev)m=submit(m,decideDu(m.state));return m;}
export function duPrefixRuns(s){
  const out=[];
  for(const [seed,revision,title] of [[31,63,"安东"],[31,87,"应势 · 选择其他角色"],[31,101,"应势 · 获得一张酬"]]){
    const m=at(s,seed,revision),g=m.state,v=perspective(g,g.prompt.actor),a=v.actions.at(-1);
    assert.equal(v.prompt.title,title);assert.equal(v.prompt.options.at(-1).label,"放弃");
    const saved=encode(m),loaded=restore(s,saved);assert.deepEqual(loaded.state,g);
    for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:v.actions.length}]){
      assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
    }
    const no=submit(loaded,a);checkState(no.state);assert.ok(checkDu(g,no.state,a).includes("cancel"));
    out.push({seed,inputs:no.moves});
  }
  return out;
}
export function verifyDuHost(s=rankedPairs(duKey)){
  const coverage=new Set(),receipts=[];
  for(const seed of [31,38,27]){
    let m=newMatch(s,seed),resumes=0,seen=new Set(),frames=[];
    while(m.state.prompt&&m.state.revision<1200){
      const g=m.state,a=decideDu(g),saved=encode(m);
      if(g.prompt.kind==="pick"&&/^(安东|应势)/.test(g.prompt.title)){
        const v=perspective(g,(a.actor+1)%4);assert.deepEqual(v.actions,[]);assert.deepEqual(v.prompt.options,[]);
        m=restore(s,saved);assert.deepEqual(m.state,g);resumes++;
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:9999}]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
      }
      m=submit(m,a);checkState(m.state);
      for(const x of checkDu(g,m.state,a))seen.add(x);
      frames.push({action:command(a),next:rankedFrame(m.state)});
    }
    const t=m.state,seat=t.players.findIndex(p=>p.general?.versionKey===duKey),result=t.winners.includes(seat)?"win":"loss";
    assert.ok(seat>=0&&t.result!==null&&(seen.has("prevent")||seen.has("inspect"))&&seen.has("post"));
    assert.deepEqual(restore(s,encode(m)).state,t);coverage.add(result);for(const x of seen)coverage.add(x);
    receipts.push({seed,seat,result,winner:t.result,death:t.players[seat].life==="dead",moves:t.revision,resumes,coverage:[...seen],hostSha256:createHash("sha256").update(JSON.stringify(frames)).digest("hex")});
  }
  for(const x of ["win","loss","prevent","inspect","gain","exempt","post","gear","claim","recover"])assert.ok(coverage.has(x),x);
  return {receipts,prefixes:duPrefixRuns(s).map(r=>({seed:r.seed,moves:r.inputs.length}))};
}
if(process.argv[1]?.endsWith("ranked-du.mjs"))console.log(JSON.stringify(verifyDuHost(),null,2));
