// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {canonical,fingerprint} from './ir-lower.mjs';
import {NativeLifecycle,sourceGraph} from './lifecycle-port.mjs';
const ref=resolve(process.argv[2]??''),git=(...args)=>execFileSync('git',['-C',ref,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),'0e4568f17958e603f9d4dda75afa1f97fb6c429a');
assert.equal(git('rev-parse','HEAD^{tree}'),'f88fb1c3546b8a14e4b0a670fa5ff60f1cbcda3c');
assert.equal(git('status','--porcelain'),'');
const api=await import(pathToFileURL(resolve(ref,'engine/index.ts'))),skills=await import(pathToFileURL(resolve(ref,'engine/abilities/loadout.ts'))),{laboratory}=await import(pathToFileURL(resolve(ref,'standard/lab.ts')));
const source=JSON.parse(readFileSync(new URL('./lifecycle-source.json',import.meta.url))),digest=fingerprint(source);
assert.equal(digest,'d29aa3f3b32a8d2a1c160eb76ed235e14a51778e3ef95a5f0e0a3e777e3b145a');
const graph=sourceGraph(source,digest);
const key=q=>graph.key(q);
assert.notEqual(key('standard/yingzi'),key('refresh/reyingzi'));
assert.equal(source.sourceNameEvidence[0].display,source.sourceNameEvidence[1].display);
assert.deepEqual(graph.edges('extra/drlt_duorui').map(x=>[x.kind,x.to]),[['group',key('extra/duorui_clear')],['call:addTempSkill',key('extra/drlt_duorui1')]]);
assert.deepEqual(graph.edges('shenhua/zhiba').map(x=>[x.kind,x.to]),[['global',key('shenhua/zhiba_global')],['subSkill',key('shenhua/zhiba_global')]]);
assert.deepEqual(graph.edges('shenhua/hunzi').map(x=>x.to),[key('refresh/reyingzi'),key('shenhua/gzyinghun')]);
let graphRejects=0;
for(const f of [
 ()=>graph.node('英姿',key('standard/yingzi')),
 ()=>graph.node('standard/yingzi',key('refresh/reyingzi')),
 ()=>graph.node('refresh/reyingzi',key('standard/yingzi')),
 ()=>graph.node('shenhua/zhiba',key('shenhua/zhiba_global')),
 ()=>graph.key('not-a-skill'),
 ...[
  x=>x.nodes.push(x.nodes[0]),x=>x.nodes[0].key=x.nodes[1].key,x=>x.edges[0].to='missing',
  x=>x.edges[0].kind='execute',x=>x.edges.push(x.edges[0])
 ].map(mutate=>()=>{const x=structuredClone(source);mutate(x);sourceGraph(x,fingerprint(x));}),
 ()=>{const x=structuredClone(source);x.edges.pop();sourceGraph(x,digest);}
]){assert.throws(f,/Native lifecycle/);graphRejects++;}
const notes=g=>g.journal.flatMap(x=>x?.step?.label?.automatic?.note?[x.step.label.automatic.note]:[]);
const newEvents=(g,t)=>t.events.filter(e=>e.seq>g.sequence);
const sha=x=>createHash('sha256').update(x).digest('hex');
const matches=[];
function run(kind,seed,protectTarget){
 const s=kind==='loan'?laboratory(['张辽·神','貂蝉','孙权']):laboratory(['孙策','关羽','孙权']);
 let host=new NativeLifecycle(api,skills,s,seed,'native-'+kind+'-'+seed,source,digest);
 let loanEver=false,removed=false,awakened=false,borrowed=0,donorAfter=0,borrowerAfter=0,suppressed=0,awakeningTriggers=0,postDraw=0,grantTurn=0,awakenTurn=0,checkpointRejects=0,liveRejects=0,restores=0,cancelForks=0;
 const trace=createHash('sha256');
 const guard=fn=>{const previous=host.checkpoint();assert.throws(fn);assert.deepEqual(host.checkpoint(),previous);liveRejects++;};
 const cold=()=>{
  const c=host.checkpoint();
  for(const mutate of [x=>{x.nativeHash='0'.repeat(64)},x=>{x.sourceDigest='0'.repeat(64)},x=>{x.ledger.records.push({kind:'grant',id:'forged'})},
    x=>{x.ledger.records.push(x.ledger.records[0])},
    x=>{x.match=x.match+'-other'},
    x=>{const save=JSON.parse(x.nativeSave);save.moves.at(-1)[0]++;x.nativeSave=JSON.stringify(save);}
   ]){
   const bad=structuredClone(c);mutate(bad);assert.throws(()=>NativeLifecycle.restore(api,skills,s,source,digest,bad));checkpointRejects++;
  }
  if(c.ledger.active){
   const bad=structuredClone(c);bad.ledger.active.owner=(bad.ledger.active.owner+1)%3;assert.throws(()=>NativeLifecycle.restore(api,skills,s,source,digest,bad));checkpointRejects++;
  }
  host=NativeLifecycle.restore(api,skills,s,source,digest,c);assert.deepEqual(host.checkpoint(),c);restores++;
 };
 while(host.match.state.prompt&&host.match.state.result===null&&host.match.state.revision<900){
  const g=host.match.state,q=g.prompt,v=api.perspective(g,q.actor);let a=api.chooseBotAction(v),expectedBiyue=null;
  if(kind==='loan'){
   if(q.kind==='play'&&q.actor===0&&!loanEver){const x=v.actions.find(x=>x.type==='play'&&x.target===1&&['杀','火杀','雷杀','决斗'].includes(x.as??s.cards[x.card]?.name));if(x)a=x;}
   if(q.kind==='evade'&&q.actor===1&&!loanEver){const x=v.actions.find(x=>x.type==='pass');if(x)a=x;}
   if(protectTarget&&loanEver&&!donorAfter&&q.kind==='play'){
    // Only actual legal ends; preserve the target until its restored trigger.
    const x=v.actions.find(x=>x.type==='end');if(x)a=x;
   }
   if(q.kind==='pick'&&q.title==='夺锐'){
    const i=q.options.findIndex(o=>o.steps[0]?.kind==='seizure'&&o.steps[0].choice?.skill==='闭月');
    const cancel=v.actions.find(x=>q.options[x.index]?.steps.length===0);
    if(i>=0&&!loanEver){
     assert(cancel);
     const fork=NativeLifecycle.restore(api,skills,s,source,digest,host.checkpoint());
     fork.step(cancel);assert.equal(fork.active(),null);assert(fork.receipts().some(r=>r.kind==='cancel'));
     assert(!fork.match.state.players[0].seized&&!fork.match.state.players[1].withheld);assert.deepEqual(fork.match.state.players[0].disabled,g.players[0].disabled);assert(!fork.match.state.transfers.some(m=>m.src===4&&m.dst===1));cancelForks++;
     a=v.actions.find(x=>x.index===i);
     guard(()=>host.step({...a,actor:1}));guard(()=>host.step({...a,index:999}));guard(()=>host.step({...a,at:g.revision-1}));
    }else a=cancel??a;
   }
   if(q.kind==='pick'&&q.title==='闭月'){
    if(q.actor===0&&loanEver&&!removed){borrowed++;a=v.actions[0];expectedBiyue={owner:0,id:401};assert(skills.has(g.players[0],'闭月')&&!skills.has(g.players[1],'闭月'));}
    if(q.actor===1&&removed){donorAfter++;a=v.actions[0];expectedBiyue={owner:1,id:1};assert(skills.has(g.players[1],'闭月')&&!skills.has(g.players[0],'闭月'));}
   }
  }else{
   const p=g.players[0];
   if(q.kind==='play'&&q.actor!==0&&p.life==='alive'&&p.hp>1&&!awakened){const x=v.actions.find(x=>x.type==='play'&&x.target===0&&['杀','火杀','雷杀','决斗'].includes(x.as??s.cards[x.card]?.name));if(x)a=x;}
   if(q.kind==='play'&&q.actor!==0&&p.hp<=1&&!awakened){const x=v.actions.find(x=>x.type==='end');if(x)a=x;}
   if(q.kind==='evade'&&q.actor===0&&p.hp>1&&!awakened){const x=v.actions.find(x=>x.type==='pass');if(x)a=x;}
   if(q.kind==='pick'&&q.actor===0&&q.title.includes('英魂')&&awakened){awakeningTriggers++;a=v.actions[0];}
  }
  host.step(a);const t=host.match.state;
  if(expectedBiyue){
   const {owner,id}=expectedBiyue;
   assert(notes(t).some(n=>n.execute?.key.id===id&&n.execute.key.owner===owner&&n.execute.effect?.draw?.n===1));
   assert(newEvents(g,t).some(e=>e.type==='draw'&&e.actor===owner&&e.amount===1));
  }
  trace.update(canonical({action:a,state:t,receipts:host.receipts()}));
  if(kind==='loan'){
   const grant=host.receipts().find(r=>r.kind==='grant'),remove=host.receipts().find(r=>r.kind==='remove');
   if(grant&&!loanEver){loanEver=true;grantTurn=grant.turn;assert.equal(host.active().owner,0);assert.equal(host.active().target,1);guard(()=>host.step(a));cold();}
   if(remove&&!removed){removed=true;assert.equal(remove.reason,'target-turn-end');assert.equal(host.active(),null);guard(()=>host.step(a));cold();}
   for(const n of notes(t)){
    if(n.opened?.event.point==='end'&&n.opened.event.actor===1&&g.players[0].seized?.skill==='闭月'&&!n.opened.keys.some(k=>k.owner===1&&k.id===1))suppressed++;
    if(n.opened?.event.point==='end'&&n.opened.event.actor===0&&removed&&!n.opened.keys.some(k=>k.owner===0&&k.id===401))borrowerAfter++;
   }
  }else{
   const awaken=host.receipts().find(r=>r.kind==='awaken');
   if(awaken&&!awakened){awakened=true;awakenTurn=t.turn.number;assert.equal(awaken.maxHpBefore,4);assert.equal(awaken.maxHpAfter,3);guard(()=>host.step(a));cold();}
   if(awakened&&t.turn.seat===0&&t.turn.number>awakenTurn&&newEvents(g,t).some(e=>e.type==='draw'&&e.actor===0&&e.amount===3))postDraw++;
  }
 }
 if(host.match.state.result===null)return null;
 if(kind==='loan'&&(!loanEver||!removed||!borrowed||!suppressed||!donorAfter||!borrowerAfter||cancelForks!==1))return null;
 if(kind==='awaken'&&(!awakened||!awakeningTriggers||!postDraw))return null;
 assert.equal(host.receipts().filter(r=>r.kind===(kind==='loan'?'grant':'awaken')).length,1);
 cold();
 return {kind,seed,steps:host.match.state.revision,result:host.match.state.result,grantTurn,borrowed,suppressed,donorAfter,borrowerAfter,awakenTurn,awakeningTriggers,postDraw,liveRejects,checkpointRejects,restores,cancelForks,receipts:host.receipts(),save:sha(api.encode(host.match)),trace:trace.digest('hex')};
}
for(const kind of ['loan','awaken']){
 let found;
 for(let seed=0;seed<20&&!found;seed++)found=run(kind,seed,true);
 assert(found,'no complete native lifecycle trial '+kind);matches.push(found);console.log(JSON.stringify(found));
}
const receipt={scope:'actual native historical laboratory lifecycle command/replay witness; static source graph exact IDs not upstream runtime equivalence',sourceDigest:digest,graphRejects,matches};
if(process.env.LIFECYCLE_RECEIPT)writeFileSync(process.env.LIFECYCLE_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
else assert.deepEqual(receipt,JSON.parse(readFileSync(new URL('./lifecycle-receipt.json',import.meta.url))));
console.log('lifecycle:'+JSON.stringify({graphRejects,matches:matches.length,steps:matches.reduce((n,m)=>n+m.steps,0)}));
