// Real ordinary identity trajectories, no overlay applied to live Game.
// Synthetic explicit profiles are shadow-only tests, not Ma Jun rules.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {identity} from "../standard/identity.ts";
import {newMatch,submit,chooseBotAction,perspective,encode,restore,checkState} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {reach} from "../engine/rules.ts";
import {jingxieChoices,planJingxie,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
import {registry,emptyOverlay,grant,effective,weaponReach,decodeOverlay} from "../engine/abilities/physical-overlay.ts";
const mode=identity(5),cards=mode.cards,baseDigest=hash(JSON.stringify(cards));
const profile=[{id:"fixture/gear-135/v1",source:"fixture/skill",card:135,printed:{name:"诸葛连弩",suit:"♣",rank:1,slot:"weapon",value:1,consumable:false},ruleKey:"fixture/effective-gear",displayName:"测试器械",value:4},
 {id:"fixture/gear-148/v1",source:"fixture/skill",card:148,printed:{name:"八卦阵",suit:"♠",rank:2,slot:"armor",value:1,consumable:false},ruleKey:"fixture/effective-armor",displayName:"测试器械",value:2}];
const reg=registry(cards,profile),empty=emptyOverlay(),formal=process.argv.includes("--lean"),results=[];
function hash(raw){return createHash("sha256").update(raw).digest("hex");}
function board(g){
 const v=Array(cards.length).fill(-1),put=(ids,zone)=>{for(const id of ids){assert.equal(v[id],-1);v[id]=zone;}};
 put(g.drawPile,0);put(g.discardPile,1);put(g.resolving,2);
 for(const p of g.players){const z=3+4*p.seat;put(p.hand,z);put(Object.values(p.equipment),z+1);put(p.delays.map(x=>x.card),z+2);put(p.storage,z+3);put(p.fields??[],43+p.seat);}
 assert.ok(v.every(x=>x>=0));return v;
}
function verify(trace,seed){if(!formal)return null;const dir=mkdtempSync(join(tmpdir(),"opensha-overlay-"));
 try{const path=join(dir,`seed-${seed}.ndjson`);writeFileSync(path,trace);
 const p=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});assert.equal(p.status,0,p.stderr);return p.stdout.trim();}
 finally{rmSync(dir,{recursive:true,force:true});}}
for(let seed=0;seed<8;seed++){
 let m=newMatch(mode,seed),overlay=emptyOverlay(),count={views:0,ranges:0,grants:0,movements:0,changedOwner:0,shadowRange:0,rejections:0,decodes:0,ordinaryHostDenials:0},receipts=[];
 let trace={initial:project(m.state),moves:[]};
 while(m.state.prompt&&trace.moves.length<1500){
  const g=m.state;
  if(g.prompt.kind==="play"){assert.deepEqual(jingxieChoices(g,empty),[]);assert.equal(planJingxie(g,empty,{type:"activate",name:jingxieKey,actor:g.prompt.actor,at:g.revision}),null);count.ordinaryHostDenials++;}
  const a=chooseBotAction(perspective(g,g.prompt.actor));
  m=submit(m,a);checkState(m.state);const t=m.state,z=board(t);
  // Empty overlay preserves the exact existing engine projection at every
  // prompt, including duplicate named physical cards and no-equipped case.
  for(let id=0;id<cards.length;id++){
   assert.equal(effective(reg,empty,id,t.revision,5).card,cards[id]);count.views++;
  }
  for(const p of t.players){assert.equal(weaponReach(reg,empty,t.revision,5,z,p.seat,p.equipment.weapon,[],mode.baseRange),reach(mode,p));count.ranges++;}
  for(const entry of overlay.entries){
   const moved=t.transfers.filter(x=>x.id===entry.card);
   if(moved.length){count.movements+=moved.length;const installed=t.players.find(p=>Object.values(p.equipment).includes(entry.card));
     if(installed&&installed.seat!==entry.issuer)count.changedOwner++;
     const old=effective(reg,overlay,entry.card,g.revision,5),next=effective(reg,overlay,entry.card,t.revision,5);
     assert.deepEqual(old,next);assert.equal(next.physicalId,entry.card);
   }
  }
  for(const p of profile){
   if(overlay.entries.some(e=>e.card===p.card))continue;
   const move=t.transfers.find(x=>x.id===p.card&&x.dst>=4&&x.dst<24&&(x.dst-4)%4===0&&z[x.id]===x.dst);
   if(!move)continue;
   const owner=(move.dst-4)/4,auth={revision:t.revision,zones:z,seats:5,owner,skill:p.source},event={card:p.card,profile:p.id,source:p.source,issuer:owner,at:t.revision};
   const next=grant(reg,overlay,auth,event);assert.ok(next);count.grants++;
   for(const bad of [{...event,at:event.at-1},{...event,issuer:(owner+1)%5},{...event,card:p.card+1},{...event,profile:p.displayName},{...event,source:"wrong"}]){
    assert.equal(grant(reg,overlay,auth,bad),null);count.rejections++;
   }
   assert.equal(grant(reg,next,auth,event),null);count.rejections++;
   const decoded=decodeOverlay(reg,JSON.parse(JSON.stringify(next)),t.revision,5);assert.deepEqual(decoded,next);count.decodes++;
   overlay=decoded;receipts.push({card:p.card,owner,at:t.revision,physicalTransfer:{src:move.src,dst:move.dst}});
  }
  for(const p of t.players){const id=p.equipment.weapon;if(id!==undefined&&overlay.entries.some(e=>e.card===id)){
    const view=effective(reg,overlay,id,t.revision,5);assert.equal(weaponReach(reg,overlay,t.revision,5,z,p.seat,id),view.card.effect.value);
    assert.equal(weaponReach(reg,overlay,t.revision,5,z,p.seat,id,[id]),1);count.shadowRange++;
  }}
  assert.equal(hash(JSON.stringify(mode.cards)),baseDigest);trace.moves.push({action:command(a),next:project(t)});
 }
 assert.ok(m.state.result);assert.equal(encode(restore(mode,encode(m))),encode(m));
 const raw=JSON.stringify(trace)+"\n";results.push({seed,steps:trace.moves.length,winner:m.state.result,traceSHA:hash(raw),saveSHA:hash(encode(m)),...count,receipts,lean:verify(raw,seed)});
}
assert.ok(results.reduce((n,g)=>n+g.grants,0)>0);assert.ok(results.reduce((n,g)=>n+g.movements,0)>0);assert.ok(results.reduce((n,g)=>n+g.shadowRange,0)>0);
console.log(JSON.stringify({scope:"ordinary source trajectories; synthetic overlay is shadow-only",baseDigest,results},null,2));
