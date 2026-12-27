import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState,distance,legalActions,trySubmit} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {baiyiTrial} from "../standard/baiyi-pilot.ts";
import {jinglueTrial} from "../standard/jinglue-pilot.ts";
import {jinglueVersion} from "../engine/abilities/jinglue.ts";
import {baiyiKey} from "../engine/abilities/baiyi.ts";
const mode=baiyiTrial(),hash=x=>createHash("sha256").update(x).digest("hex"),start=Date.now();
const rotate=(r,a)=>{const i=r.indexOf(a);return [...r.slice(i),...r.slice(0,i)]};
const next=(r,a,alive)=>rotate(r,a).slice(1).concat(a).find(i=>alive[i]);
const rank=(r,first,a)=>rotate(r,first).indexOf(a);
function trial(seed){
 let m=newMatch(mode,seed),first=m.state.first,identities=m.state.players.map(p=>[p.seat,p.role]),trace={initial:project(m.state),moves:[]};
 let selected=false,fullDenied=0,cancel1=0,cancel2=0,restores=0,invalid=0,stale=0,limited=0,swap=null,post=null,negatives=0;
 while(m.state.prompt&&trace.moves.length<900){
  let g=m.state,q=g.prompt,p=g.players[q.actor],acts=legalActions(g),v=perspective(g,q.actor),a=chooseBotAction(v);
  let view=project(g).pilot.baiyi;
  if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===jinglueVersion);if(i>=0)a=acts[i];}
  selected||=g.players.some(p=>p.general?.versionKey===jinglueVersion);
  if(q.kind==="play"&&p.general?.versionKey===jinglueVersion){
   const skill=acts.find(a=>a.type==="activate"&&a.name===baiyiKey);
   if(p.hp>=p.maxHp&&!view.spent){assert.equal(skill,undefined);fullDenied++;}
   if(view.spent){assert.equal(skill,undefined);limited++;}
   if(skill&&!swap)a=skill;
  }
  if(q.kind==="pick"&&view.stage){
   assert.ok(view.menu.every(t=>t!==q.actor&&t!==first&&g.players[t].life==="alive"));
   assert.equal(view.menu.length+1,q.options.length);
   const cold=restore(mode,encode(m));assert.deepEqual(project(cold.state),project(g));m=cold;restores++;
   assert.equal(trySubmit(m,{type:"choose",actor:q.actor,index:q.options.length,at:g.revision}).accepted,false);invalid++;
   if(view.stage==="first"){
    if(!cancel1){a=acts.at(-1);cancel1++;}
    else {const before=rank(g.seatRing,first,q.actor);const i=view.menu.findIndex(t=>rank(g.seatRing,first,t)<before);a=acts[i<0?0:i];}
   }else{
    if(!cancel2){a=acts.at(-1);cancel2++;}
    else {const before=rank(g.seatRing,first,q.actor);const i=view.menu.findIndex(t=>rank(g.seatRing,first,t)>before);a=acts[i<0?0:i];}
   }
  }
  const b=project(g);try{m=submit(m,a);checkState(m.state);}catch(error){console.log("baiyi-error "+JSON.stringify({seed,revision:g.revision,prompt:q.kind,a,view,error:String(error)}));throw error;}
  const n=m.state,t=project(n),now=t.pilot.baiyi;
  assert.deepEqual(n.players.map(p=>[p.seat,p.role]),identities);
  if(q.kind==="pick"&&view.stage){
   assert.equal(trySubmit(m,a).accepted,false);stale++;
   if(a.index===view.menu.length){assert.equal(now.spent,false);assert.deepEqual(n.seatRing,g.seatRing);}
  }
  if(!view.spent&&now.spent){
   assert.equal(view.stage,"second");const x=view.first-1,y=view.menu[a.index];
   assert.ok(x!==y&&x!==first&&y!==first&&x!==q.actor&&y!==q.actor&&p.hp<p.maxHp);
   assert.deepEqual(n.seatRing,g.seatRing.map(i=>i===x?y:i===y?x:i));
   assert.deepEqual(n.ticks,[{kind:5,value:x*16+y}]);assert.equal(n.transfers.length,0);
   assert.equal(n.turn.round,g.turn.round);assert.equal(n.turn.seat,g.turn.seat);assert.equal(n.turn.anchor,g.turn.anchor);
   assert.deepEqual(t.people,b.people.map(p=>({...p,changes:[],edits:[]})));
   const changes=[];
   for(const p of g.players.filter(p=>p.life!=="dead"))for(const z of g.players.filter(z=>z.life!=="dead"&&z.seat!==p.seat)){
    const prior=distance(g,p.seat,z.seat),after=distance(n,p.seat,z.seat);if(prior!==after)changes.push({from:p.seat,to:z.seat,prior,after});
   }
   swap={revision:g.revision,actor:q.actor,hp:p.hp,cap:p.maxHp,x,y,before:g.seatRing,after:n.seatRing,round:g.turn.round,changes};
   assert.throws(()=>certify(b,{...t,seatRing:[...g.seatRing]},command(a)));negatives++;
   assert.throws(()=>certify(b,{...t,ticks:[{kind:5,value:x*16+first}]},command(a)));negatives++;
   const saved=encode(m),cold=restore(mode,saved);assert.deepEqual(project(cold.state),t);m=cold;restores++;
   assert.throws(()=>restore(jinglueTrial(true),saved));
  }
  if(swap&&!post){
   const alive=g.players.map(p=>p.life!=="dead");let anchor=g.turn.anchor,round=g.turn.round;
   for(const tick of n.ticks){
    if(tick.kind===4)alive[tick.value]=false;
    if(tick.kind===0){
     assert.equal(tick.value,next(n.seatRing,anchor,alive));
     const expectedRound=round+Number(rank(n.seatRing,first,tick.value)<=rank(n.seatRing,first,anchor));
     assert.equal(n.turn.round,expectedRound);post={revision:g.revision,anchor,seat:tick.value,round:expectedRound};
     break;
    }
   }
  }
  trace.moves.push({action:command(a),next:t});
 }
 const save=encode(m);if(m.state.result)assert.equal(encode(restore(mode,save)),save);
 if(process.argv.includes("--capture")){const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");mkdirSync(work,{recursive:true});writeFileSync(resolve(work,"baiyi-"+seed+".trace.ndjson"),JSON.stringify(trace)+"\n");writeFileSync(resolve(work,"baiyi-"+seed+".save.json"),save);}
 return {seed,steps:trace.moves.length,winner:m.state.result,selected,first,fullDenied,cancel1,cancel2,restores,invalid,stale,limited,swap,post,negatives,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(save)};
}
const crossAnchor=process.argv.includes("--cross-anchor"),nonLordOnly=crossAnchor||process.argv.includes("--nonlord-only");
let results=[],found=false;
for(let seed=0;seed<80&&results.length<24;seed++){
 const initial=newMatch(mode,seed).state;
 if(!initial.draft?.pool.some((row,i)=>(!nonLordOnly||i!==initial.first)&&(!crossAnchor||[2,3].includes(rank([0,1,2,3,4],initial.first,i)))&&row.some(p=>p.versionKey===jinglueVersion)))continue;
 const r=trial(seed);results.push(r);console.log("baiyi-trial "+JSON.stringify(r));
 if(r.winner&&r.swap?.changes.length&&r.post&&r.fullDenied&&r.cancel1&&r.cancel2&&r.limited&&(!nonLordOnly||r.swap.actor!==r.first)&&(!crossAnchor||rank(r.swap.before,r.first,r.swap.x)<rank(r.swap.before,r.first,r.swap.actor)&&rank(r.swap.before,r.first,r.swap.actor)<rank(r.swap.before,r.first,r.swap.y))){found=true;break;}
}
console.log("baiyi-summary "+JSON.stringify({elapsedMs:Date.now()-start,found,results}));
assert.ok(found,"No qualifying complete real non-lord Baiyi within bounded seed set");
