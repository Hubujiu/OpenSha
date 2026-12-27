import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,chooseBotAction,encode,restore,trySubmit,checkState,legalActions} from "../engine/index.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {pair1532,jiyuTargets,jiyuCards,blocked1532,mayGui} from "../engine/abilities/msgs-1532.ts";
export const sunLiuKey=pair1532.versionKey;
const [gui,jiyu]=pair1532.skills;
const suit=(g,id)=>["♠","♥","♣","♦"].indexOf(g.scenario.cards[id].suit);
const stateKeys=g=>g.turn.flags.filter(f=>f.startsWith("jiyu/")||f===jiyu||f===gui);
export function decideSunLiu(g){
  const q=g.prompt,v=perspective(g,q.actor),i=v.candidates.findIndex(h=>h.versionKey===sunLiuKey);
  if(g.draft&&i>=0)return v.actions[i];
  if(q.kind==="pick"&&/^(瑰藻|讥谀)/.test(q.title)){
    if(q.title==="瑰藻"&&g.seed%2&&q.options[1]?.label==="回复一点体力")return v.actions[1];
    if(q.title==="讥谀 · 令一名角色弃牌"){
      const pick=v.actions.find((a,i)=>q.options[i]?.target!==q.actor&&q.options[i]?.target!==undefined);
      if(pick)return pick;
    }
    return v.actions[0];
  }
  return v.actions.find(a=>a.type==="activate"&&a.name===jiyu)??chooseBotAction(v);
}
export function checkSunLiu(g,t,a){
  if(g.draft)return [];
  const q=g.prompt,b=rankedFrame(g),f=rankedFrame(t),s=b.pilot.sunLiuAudit,n=f.pilot.sunLiuAudit,seen=[];
  assert.ok(s&&n);
  const actor=g.players.findIndex(p=>p.general?.versionKey===sunLiuKey);
  assert.ok(actor>=0);
  const p=g.players[actor],used=t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===sunLiuKey);
  const mark=(id)=>"jiyu/"+actor+"/"+suit(g,id);
  const blocked=(x,id)=>x.turn.flags.includes("jiyu/"+actor+"/"+suit(x,id));
  if(g.turn.seat===actor){
    if(a.type==="play"||a.type==="respond"&&["counter","rescue","borrow","evade"].includes(q.kind)){
      if(a.actor===actor)assert.ok((a.materials??[a.card]).every(id=>!blocked(g,id)));
    }
    if(q.actor===actor&&q.kind==="play"){
      assert.ok(legalActions(g).filter(a=>a.type==="play").every(a=>(a.materials??[a.card]).every(id=>!blocked(g,id))));
      if(g.turn.flags.includes("jiyu/stop")){assert.ok(!legalActions(g).some(a=>a.type==="activate"&&a.name===jiyu));seen.push("stop");}
    }
  }
  if(g.turn.number===t.turn.number&&g.turn.seat===actor){
    const scraps=[...s.scraps,...(a.type==="discard"&&q.kind==="discard"&&a.actor===actor?[a.card]:[])];
    assert.deepEqual(n.scraps,scraps);
  }else assert.deepEqual(n.scraps,[]);
  const flip=[];
  if(b.pilot.tag==="sunLiuPay"){
    const id=s.cards[a.index],target=q.actor;
    assert.deepEqual(s.cards,jiyuCards(g,target));
    assert.ok(!g.turn.flags.includes("jiyu/target/"+target));
    assert.equal(t.transfers.filter(m=>m.id===id&&m.src===3+4*target&&m.dst===1).length,1);
    const spade=suit(g,id)===0;
    assert.deepEqual(t.changes[target].filter(x=>x.kind===1).map(x=>x.amount),spade?[1]:[]);
    if(spade)flip.push({kind:9,value:id});
    assert.deepEqual(used.map(e=>e.origin.branchId),[spade?"spade":"lock"]);
    seen.push(spade?"spade":"lock");
    if(target===actor)seen.push("self");
    if(g.turn.number===t.turn.number){
      for(const flag of [jiyu,"jiyu/target/"+target,mark(id)])assert.ok(t.turn.flags.includes(flag));
    }
  }
  for(const [i,p] of t.players.entries())assert.deepEqual(t.edits[i].filter(e=>e.kind===9),i===actor?flip:[]);
  if(a.type==="activate"&&a.name===jiyu){
    assert.equal(f.pilot.tag,"sunLiuTarget");assert.deepEqual(n.targets,jiyuTargets(g,p).map(x=>x.seat));
    assert.ok(!g.turn.flags.includes("jiyu/stop"));
    if(g.turn.flags.includes(jiyu))seen.push("repeat");
  }
  if(b.pilot.tag==="sunLiuTarget"){
    if(a.index===q.options.length-1){assert.equal(used.length,0);assert.deepEqual(stateKeys(g),stateKeys(t));seen.push("target-cancel");}
    else{
      const target=s.targets[a.index];
      assert.equal(f.pilot.tag,"sunLiuPay");assert.equal(t.prompt.actor,target);assert.deepEqual(n.cards,jiyuCards(g,target));
    }
  }
  if(n.pending){assert.ok(t.prompt.kind==="rescue"||t.prompt.kind==="pick"&&t.prompt.title==="同伴阵亡");seen.push("budget-pending");if(t.prompt.kind==="rescue")seen.push("budget-rescue");}
  if(s.pending&&!n.pending)seen.push("budget-resumed");
  if(g.turn.number===t.turn.number&&g.turn.seat===actor&&!n.pending&&(s.pending||b.pilot.tag==="sunLiuPay")&&
     t.result===null&&t.players[actor].life==="alive"&&t.turn.phase==="play"){
    assert.equal(t.turn.flags.includes("jiyu/stop"),!legalActions({...t,prompt:{kind:"play",actor}}).some(a=>a.type==="play"&&t.players[actor].hand.includes(a.card)));
    if(t.turn.flags.includes("jiyu/stop"))seen.push("stop");
  }
  if(f.pilot.tag==="sunLiuGui"){assert.ok(mayGui(t,t.players[actor]));assert.ok(n.scraps.length>=2);assert.equal(new Set(n.scraps.map(id=>suit(t,id))).size,n.scraps.length);}
  if(b.pilot.tag==="sunLiuGui"){
    assert.ok(mayGui(g,p));
    const heal=a.index===1&&q.options.length===3,draw=a.index===0;
    assert.deepEqual(used.map(e=>e.origin.branchId),heal?["heal"]:draw?["draw"]:[]);
    assert.equal(t.transfers.filter(m=>m.src===0&&m.dst===3+4*actor).length,draw?Math.min(1,g.drawPile.length+g.discardPile.length):0);
    assert.deepEqual(t.changes[actor].filter(x=>x.kind===2).map(x=>x.amount),heal?[1]:[]);
    seen.push(heal?"heal":draw?"draw":"gui-cancel");
  }
  return seen;
}
export const sunLiuSeeds=[1,80];
export function sunLiuPrefixes(s){
  const out=[];
  for(const tag of ["sunLiuTarget","sunLiuGui"]){
    let m=newMatch(s,1),cues=0;
    while(m.state.prompt){
      const g=m.state,p=rankedFrame(g).pilot;
      const cancel=cues>0&&p.tag===tag;
      const a=cancel?legalActions(g).at(-1):decideSunLiu(g);
      m=submit(m,a);
      const seen=checkSunLiu(g,m.state,a);
      cues+=m.state.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===sunLiuKey).length;
      if(cancel){assert.ok(seen.includes(tag==="sunLiuTarget"?"target-cancel":"gui-cancel"));out.push({seed:1,inputs:m.moves});break;}
    }
  }
  let m=newMatch(s,103),rescue=false;
  while(m.state.prompt){
    const g=m.state,a=decideSunLiu(g);
    m=submit(m,a);const seen=checkSunLiu(g,m.state,a);
    if(seen.includes("budget-rescue"))rescue=true;
    if(rescue&&seen.includes("budget-resumed")){out.push({seed:103,inputs:m.moves});break;}
  }
  assert.equal(out.length,3);return out;
}
export function verifySunLiuHost(s=rankedPairs(sunLiuKey)){
  const receipts=[],coverage=new Set();
  for(const seed of sunLiuSeeds){
    let m=newMatch(s,seed),frames=[],resumes=0,seen=new Set();
    while(m.state.prompt&&m.state.revision<1200){
      const g=m.state,q=g.prompt,saved=encode(m),a=decideSunLiu(g);
      if(q.kind==="pick"&&/^(瑰藻|讥谀)/.test(q.title)||rankedFrame(g).pilot.sunLiuAudit?.pending){
        const v=perspective(g,(a.actor+1)%4);assert.deepEqual(v.actions,[]);if(q.kind==="pick")assert.deepEqual(v.prompt.options,[]);
        m=restore(s,saved);assert.deepEqual(m.state,g);resumes++;
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},...(q.kind==="pick"?[{index:9999}]:[])]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
      }
      m=submit(m,a);checkState(m.state);for(const x of checkSunLiu(g,m.state,a))seen.add(x);
      frames.push({action:command(a),next:rankedFrame(m.state)});
    }
    const t=m.state,seat=t.players.findIndex(p=>p.general?.versionKey===sunLiuKey),result=t.winners.includes(seat)?"win":"loss";
    assert.ok(seat>=0&&t.result!==null&&resumes>0&&seen.has("spade")&&seen.has("lock"));assert.deepEqual(restore(s,encode(m)).state,t);
    coverage.add(result);for(const x of seen)coverage.add(x);
    receipts.push({seed,seat,result,winner:t.result,death:t.players[seat].life==="dead",moves:t.revision,resumes,coverage:[...seen],hostSha256:createHash("sha256").update(JSON.stringify(frames)).digest("hex")});
  }
  for(const x of ["win","loss","spade","lock","draw","heal","repeat","stop","self","budget-pending","budget-resumed"])assert.ok(coverage.has(x),x);
  return {receipts,prefixes:sunLiuPrefixes(s).map(r=>({seed:r.seed,moves:r.inputs.length}))};
}
if(process.argv[1]?.endsWith("ranked-sunliu.mjs"))console.log(JSON.stringify(verifySunLiuHost(),null,2));
