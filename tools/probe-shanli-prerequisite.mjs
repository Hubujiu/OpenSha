import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState,legalActions,trySubmit} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {baiyiTrial} from "../standard/baiyi-pilot.ts";
import {jinglueVersion,jinglueKey} from "../engine/abilities/jinglue.ts";
import {baiyiKey} from "../engine/abilities/baiyi.ts";
const mode=baiyiTrial(),hash=x=>createHash("sha256").update(x).digest("hex"),start=Date.now();
function run(seed){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},marks=[],prepares=[],swap=null,restores=0,invalid=0,stale=0;
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,p=g.players[q.actor],acts=legalActions(g),v=perspective(g,q.actor);let a=chooseBotAction(v);
  const prev=project(g),j=prev.pilot.jinglue,b=prev.pilot.baiyi;
  if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===jinglueVersion);if(i>=0)a=acts[i];}
  if(q.kind==="play"&&p.general?.versionKey===jinglueVersion){
   const move=acts.find(x=>x.type==="activate"&&x.name===baiyiKey),mark=acts.find(x=>x.type==="activate"&&x.name===jinglueKey);
   a=move??mark??a;
  }
  if(q.kind==="pick"&&b.stage)a=acts[0];
  if(q.kind==="pick"&&j.stage==="target"){
   const i=j.menu.findIndex(t=>t!==q.actor&&!j.visited.includes(t));
   const existing=j.menu.findIndex(t=>t!==q.actor);
   a=acts[i>=0?i:existing>=0?existing:0];
  }
  if(q.kind==="pick"&&j.stage==="card"){
   a=acts[0];m=restore(mode,encode(m));assert.deepEqual(project(m.state),prev);restores++;
   assert.equal(trySubmit(m,{type:"choose",actor:q.actor,index:q.options.length,at:g.revision}).accepted,false);invalid++;
  }
  m=submit(m,a);checkState(m.state);
  const n=m.state,t=project(n),nj=t.pilot.jinglue,nb=t.pilot.baiyi;
  if(!b.spent&&nb.spent)swap={revision:g.revision,actor:q.actor,round:g.turn.round};
  if(!j.mark.length&&nj.mark.length){
   assert.equal(j.stage,"card");assert.equal(nj.mark[1],j.target-1);assert.equal(nj.mark[2],j.menu[a.index]);
   assert.deepEqual(nj.visited,[...new Set([...j.visited,nj.mark[1]])]);
   assert.equal(trySubmit(m,a).accepted,false);stale++;
   marks.push({revision:g.revision,actor:q.actor,target:nj.mark[1],card:nj.mark[2],visited:nj.visited});
  }else assert.deepEqual(nj.visited,j.visited,"history changed without actual committed physical mark");
  let owner=prev.owner,alive=prev.people.map(x=>x.life!==2),round=prev.round;
  const rotate=(r,x)=>{const i=r.indexOf(x);return [...r.slice(i),...r.slice(0,i)];};
  let anchor=prev.anchor,turn=prev.turn;
  for(const tick of t.ticks){
   if(tick.kind===4)alive[tick.value]=false;
   if(tick.kind===0){const rotated=rotate(t.seatRing,t.first);
    round=turn===0?1:round+Number(rotated.indexOf(tick.value)<=rotated.indexOf(anchor));anchor=owner=tick.value;turn++;}
   if(tick.kind===1&&alive[tick.value]){owner=tick.value;turn++;}
   if(tick.kind===2&&tick.value===0&&n.players[owner].general?.versionKey===jinglueVersion){
    assert.deepEqual(j.visited,nj.visited);assert.equal(b.spent,nb.spent);
    prepares.push({revision:g.revision,owner,round,visited:nj.visited,spent:nb.spent,eligible:nj.visited.length>=2&&nb.spent&&alive[owner]});
   }
  }
  trace.moves.push({action:command(a),next:t});
 }
 const save=encode(m);if(m.state.result)assert.equal(encode(restore(mode,save)),save);
 return {seed,steps:trace.moves.length,winner:m.state.result,marks,prepares,swap,restores,invalid,stale,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(save)};
}
let covered=false,results=[];
for(let seed=0;seed<120&&results.length<36;seed++){
 if(!newMatch(mode,seed).state.draft?.pool.some(xs=>xs.some(x=>x.versionKey===jinglueVersion)))continue;
 const r=run(seed);results.push(r);
 console.log("shanli-prerequisite "+JSON.stringify(r));
 if(r.winner&&r.prepares.some(x=>x.eligible&&x.visited.filter(t=>t!==x.owner).length>=2)&&r.prepares.some(x=>!x.eligible)){covered=true;break;}
}
console.log("shanli-prerequisite-summary "+JSON.stringify({covered,elapsedMs:Date.now()-start,tries:results.length}));
assert.ok(covered,"No completed actual two-other-role marks, Baiyi and subsequent prepare sample within explicit bounded search");
