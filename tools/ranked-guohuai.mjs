import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,chooseBotAction,encode,restore,trySubmit,checkState} from "../engine/index.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {versionKey as guohuaiKey,key} from "../engine/abilities/msgs-2846.ts";
export {guohuaiKey};
const marks=g=>g.turn.flags.filter(x=>x.startsWith(key+"/"));
export function decideGuohuai(g){
  const q=g.prompt,v=perspective(g,q.actor),i=v.candidates.findIndex(h=>h.versionKey===guohuaiKey);
  if(g.draft&&i>=0)return v.actions[i];
  if(q.kind==="pick"&&q.title.startsWith("精策"))return v.actions[g.seed===4&&g.turn.number%2===0?1:0];
  const own=g.players[q.actor].general?.versionKey===guohuaiKey&&g.turn.seat===q.actor&&g.turn.phase==="play";
  if(own&&[11,22].includes(g.seed)){
    if(q.kind==="play")return v.actions.find(a=>a.type==="play"&&g.scenario.cards[a.card].name==="决斗")??chooseBotAction(v);
    if(q.kind==="duel")return v.actions.find(a=>a.type==="respond")??chooseBotAction(v);
  }
  return chooseBotAction(v);
}
export function checkGuohuai(g,t,a){
  if(g.draft)return [];
  const q=g.prompt,owner=g.players.findIndex(p=>p.general?.versionKey===guohuaiKey),p=g.players[owner];
  assert.ok(owner>=0);
  const actor=a.actor,own=g.turn.seat===owner&&g.turn.phase==="play"&&actor===owner;
  const face=a.as??g.scenario.cards[a.card]?.name;
  const use=own&&(a.type==="play"||a.type==="respond"&&
      (q.kind==="rescue"||q.kind==="borrow"||["闪","无懈可击"].includes(face)));
  const before=marks(g),after=marks(t),seen=[];
  const relevant=t.events.filter(e=>e.seq>g.sequence&&e.actor===owner&&e.turn===g.turn.number&&
    (e.type==="play"||e.type==="respond"&&["闪","无懈可击"].includes(e.as??g.scenario.cards[e.card].name)));
  if(g.turn.number===t.turn.number){
    assert.deepEqual(after.slice(0,before.length),before);
    assert.equal(after.length-before.length,Number(use));
    if(use)assert.deepEqual(after.slice(before.length),relevant.map(e=>key+"/"+e.seq));
    assert.equal(new Set(after).size,after.length);
  }else assert.deepEqual(after,[]);
  if(own&&a.type==="respond")seen.push(use?"counted:"+q.kind:"excluded:"+q.kind);
  if(own&&a.type==="recast")seen.push("recast");
  const offer=own&&a.type==="end"&&p.hp<=before.length&&!g.turn.flags.includes(key);
  assert.equal(rankedFrame(t).pilot.tag==="jingce2846",offer);
  if(own&&a.type==="end"&&!offer)seen.push("below");
  if(offer){
    assert.equal(t.prompt.actor,owner);assert.equal(t.prompt.options.length,2);assert.deepEqual(t.transfers,[]);
    seen.push(before.length===p.hp?"equal":"above");
  }
  if(q.kind==="pick"&&q.title.startsWith("精策")){
    assert.equal(a.type,"choose");assert.equal(actor,owner);assert.equal(own,true);
    assert.ok(before.length>=p.hp);assert.ok(!g.turn.flags.includes(key));
    const n=a.index===0?Math.min(2,g.drawPile.length+g.discardPile.length):0;
    assert.equal(t.transfers.filter(m=>m.src===0&&m.dst===3+4*owner).length,n);
    const cues=t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===guohuaiKey);
    assert.equal(cues.length,Number(a.index===0));
    if(cues.length)assert.deepEqual(cues[0].origin,{versionKey:guohuaiKey,skillId:"sk-2847",sourceId:"printed",branchId:"draw"});
    if(t.turn.number===g.turn.number)assert.ok(t.turn.flags.includes(key));
    seen.push(a.index===0?"draw":"decline");
  }
  return seen;
}
export function guohuaiPrefixRuns(s){
  let m=newMatch(s,11),drawn=false;
  while(m.state.prompt){
    const g=m.state,q=g.prompt;
    const decline=drawn&&q.kind==="pick"&&q.title.startsWith("精策");
    const a=decline?perspective(g,q.actor).actions[1]:decideGuohuai(g);
    m=submit(m,a);
    const observed=checkGuohuai(g,m.state,a);
    if(observed.includes("draw"))drawn=true;
    if(decline){assert.ok(observed.includes("decline"));return [{seed:11,inputs:m.moves}];}
  }
  throw Error("no real decline after an observed draw");
}
export const guohuaiSeeds=[11,4,31,22];
export function verifyGuohuaiHost(s=rankedPairs(guohuaiKey)){
  const cov=new Set(),receipts=[];
  for(const seed of guohuaiSeeds){
    let m=newMatch(s,seed),restores=0,frames=[],seen=new Set();
    while(m.state.prompt&&m.state.revision<1200){
      const g=m.state,a=decideGuohuai(g),saved=encode(m);
      if(g.prompt.kind==="pick"&&g.prompt.title.startsWith("精策")){
        const other=perspective(g,(a.actor+1)%4);
        assert.deepEqual(other.actions,[]);assert.deepEqual(other.prompt.options,[]);
        m=restore(s,saved);assert.deepEqual(m.state,g);restores++;
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:9999}]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
      }
      m=submit(m,a);checkState(m.state);
      for(const x of checkGuohuai(g,m.state,a))seen.add(x);
      frames.push({action:command(a),next:rankedFrame(m.state)});
    }
    const t=m.state,seat=t.players.findIndex(p=>p.general?.versionKey===guohuaiKey),result=t.winners.includes(seat)?"win":"loss";
    assert.ok(seat>=0&&t.result!==null&&seen.has("draw")&&restores>0);assert.deepEqual(restore(s,encode(m)).state,t);
    cov.add(result);for(const x of seen)cov.add(x);
    receipts.push({seed,seat,result,winner:t.result,death:t.players[seat].life==="dead",moves:t.revision,restores,coverage:[...seen],hostSha256:createHash("sha256").update(JSON.stringify(frames)).digest("hex")});
  }
  for(const x of ["win","loss","draw","decline","equal","above","below","recast","counted:counter","counted:rescue","counted:evade","excluded:duel"])assert.ok(cov.has(x),x);
  return {receipts,prefixes:guohuaiPrefixRuns(s).map(r=>({seed:r.seed,moves:r.inputs.length}))};
}
if(process.argv[1]?.endsWith("ranked-guohuai.mjs"))console.log(JSON.stringify(verifyGuohuaiHost(),null,2));
