// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {NativePhysicalCost,validatePhysicalCostIR} from './physical-cost-port.mjs';
import {fingerprint} from './ir-lower.mjs';
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const native=resolve(process.argv[2]??''),bridge=resolve(process.argv[3]??'');
const checkRef=(dir,head,tree)=>{
 const git=(...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim();
 assert.equal(git('rev-parse','HEAD'),head);if(tree)assert.equal(git('rev-parse','HEAD^{tree}'),tree);
 assert.equal(git('status','--porcelain'),'');
};
checkRef(native,'0e4568f17958e603f9d4dda75afa1f97fb6c429a','f88fb1c3546b8a14e4b0a670fa5ff60f1cbcda3c');
checkRef(bridge,'b91e54ffbf853452bdfaf3e3ec68022816bb0ccf');
const api=await import(pathToFileURL(resolve(native,'engine/index.ts'))),{identity}=await import(pathToFileURL(resolve(native,'standard/identity.ts'))),{project}=await import(pathToFileURL(resolve(native,'engine/kernel.ts'))),{NonameChoiceJournal:J}=await import(pathToFileURL(resolve(bridge,'tools/noname-bridge/journal.mjs')));
const source=JSON.parse(readFileSync(new URL('./physical-cost-source.json',import.meta.url)));
const trusted={upstream:source.upstream,sourceBlob:source.sourceBlob,compilerSha:source.compilerSha,sourceIRDigest:source.sourceIRDigest};
const contract=validatePhysicalCostIR(source,trusted);
assert.equal(contract.productionEligible,false);assert(contract.triggerHeld);
let schemaRejects=0;
for(const mutate of [
 x=>x.cost[0].chooseonly=false,x=>x.cost[0].max=3,x=>x.cost[0].min=0,x=>x.cost[0].who='eventPlayer',x=>x.cost[0].zone='hej',x=>x.cost[0].discardable=false,x=>x.cost[0].optional=false,
 x=>x.effect.reverse(),x=>x.effect[0].selection='foreign',x=>x.effect[1].count=2,x=>x.requirements.pop(),x=>x.productionEligible=true,x=>x.trigger.event='phaseUse'
]){
 const bad=structuredClone(source);mutate(bad.ir);bad.sourceIRDigest=fingerprint(bad.ir);assert.throws(()=>validatePhysicalCostIR(bad,{...trusted,sourceIRDigest:bad.sourceIRDigest}),/Physical cost port/);schemaRejects++;
}
const tampered=structuredClone(source);tampered.ir.staticMetadata[0].sha256='0'.repeat(64);tampered.sourceIRDigest=fingerprint(tampered.ir);assert.throws(()=>validatePhysicalCostIR(tampered,trusted),/trusted source manifest mismatch/);schemaRejects++;
const rows=[];
for(const target of ['single-hand','mixed-two','cancel-two']){
 let found=false;
 for(let seed=0;seed<80&&!found;seed++){
  const scenario=identity();let m=api.newMatch(scenario,seed),owner=-1,receipt;
  const trace=createHash('sha256');
  const apply=a=>{m=api.submit(m,a);api.checkState(m.state);trace.update(JSON.stringify({a,state:project(m.state)}));};
  while(m.state.prompt&&m.state.result===null&&m.state.revision<1000){
   const g=m.state,q=g.prompt,v=api.perspective(g,q.actor);
   let a=api.chooseBotAction(v);
   if(q.kind==='draft'&&owner<0){const index=v.candidates.findIndex(x=>x.name==='孙权');if(index>=0){owner=q.actor;a=v.actions.find(x=>x.index===index);}}
   if(!receipt&&q.kind==='play'&&owner===q.actor){
    const act=v.actions.find(x=>x.type==='activate'&&x.name==='制衡');
    const equip=v.actions.find(x=>x.type==='play'&&g.scenario.cards[x.card].family==='装备');
    if(target==='mixed-two'&&Object.values(g.players[owner].equipment).length===0&&equip){apply(equip);continue;}
    const p=g.players[owner],pool=[...p.hand,...Object.values(p.equipment)],eligible=target==='single-hand'?p.hand.length>0:pool.length>=2;
    const hasMixed=target!=='mixed-two'||p.hand.length&&Object.values(p.equipment).length;
    if(act&&eligible&&hasMixed){
     const matchId='native-cost-'+target+'-'+seed,secret='7'.repeat(64);
     const before=m;let port=new NativePhysicalCost(api,J,source,trusted,m,act,matchId,secret);
     const activation=port.match;let rejects=0,restores=0,privacy=0,branchSelect=0;
     const observer=(owner+1)%5,targetView=()=>port.view(owner).privateChoice;
     const request=(option,view=targetView())=>({match:matchId,event:view.event,stamp:view.stamp,option});
     const guard=(fn)=>{const stage=port.stage,save=api.encode(port.match),ownerView=port.view(owner);assert.throws(fn);assert.equal(port.stage,stage);assert.equal(api.encode(port.match),save);assert.deepEqual(port.view(owner),ownerView);rejects++;};
     let checkpointRejects=0,portRestarts=0;
     const cold=()=>{const r=port.restoreEvidence(scenario);assert.deepEqual(project(r.state),project(port.match.state));restores++;
      if(port.stage==='selecting'||port.stage==='reserved'){
       const cp=port.checkpoint(),beforeView=port.view(owner);
       if(port.stage==='reserved'){
        for(const mutate of [x=>{x.owner=observer},x=>{x.turn++},x=>{x.selected=[]},x=>{x.nativeState='0'.repeat(64)},x=>{x.journal.head='0'.repeat(64)},x=>{x.event='forged'}]){
         const bad=structuredClone(cp);mutate(bad);assert.throws(()=>NativePhysicalCost.restore(api,J,source,trusted,scenario,bad));checkpointRejects++;
        }
       }
       port=NativePhysicalCost.restore(api,J,source,trusted,scenario,cp);
       assert.deepEqual(port.view(owner),beforeView);assert.equal(api.encode(port.match),api.encode(r));portRestarts++;
      }
      return r;
     };
     const concealed=()=>{assert(!port.view(observer).privateChoice);assert.equal(api.perspective(port.match.state,observer).prompt.options.length,0);privacy++;};
     const oldActions=[];
     const choose=(option)=>{
      const req=request(option.id);oldActions.push(req);guard(()=>port.submit(observer,req));guard(()=>port.submit(owner,{...req,stamp:'0'.repeat(64)}));guard(()=>port.submit(owner,{...req,option:'o999'}));port.submit(owner,req);guard(()=>port.submit(owner,req));
     };
     concealed();cold();
     const n=target==='single-hand'?1:2;
     const selected=[];
     for(let i=0;i<n;i++){
      const view=targetView(),zone=target==='mixed-two'&&i===1?'equipment':'hand';
      const op=view.options.find(o=>o.control==='select'&&o.cards.at(-1)?.zone===zone)??view.options.find(o=>o.control==='select');
      assert(op);if(target==='mixed-two')assert.equal(op.cards.at(-1).zone,zone);
      choose(op);selected.push(op.cards.at(-1));branchSelect++;concealed();cold();
      assert.deepEqual(port.match.state.players[owner].hand,activation.state.players[owner].hand);
      assert.deepEqual(port.match.state.players[owner].equipment,activation.state.players[owner].equipment);
      assert.equal(port.match.state.transfers.length,0);
     }
     if(n===2)assert(!targetView().options.some(o=>o.control==='select'));
     const afterSelect=port.match;
     if(target==='cancel-two'){
      choose(targetView().options.find(o=>!o.accepted));
      assert.equal(port.stage,'cancelled');assert.deepEqual(port.match.state.players[owner].hand,activation.state.players[owner].hand);assert.deepEqual(port.match.state.players[owner].equipment,activation.state.players[owner].equipment);
      assert.equal(port.match.state.transfers.length,0);cold();
      guard(()=>port.commitPayment({matchId,match:afterSelect}));
     }else{
      choose(targetView().options.find(o=>o.control==='finish'));
      assert.equal(port.stage,'reserved');assert.equal(api.encode(port.match),api.encode(afterSelect));
      const confirmed=targetView().result;assert.deepEqual(confirmed.cards,selected.map(c=>c.id));
      const restored=cold();
      guard(()=>port.commitPayment({matchId:matchId+'-foreign',match:restored}));
      guard(()=>port.commitPayment({matchId,match:activation}));
      guard(()=>port.commitPayment({matchId,match:before}));
      // Same encoded command history is insufficient if a host presents a
      // forged state object. The actual cold replay is authoritative.
      for(const mutate of [
       state=>{state.turn.number++},
       state=>{state.players[owner].hand=state.players[owner].hand.filter(id=>id!==Number(selected[0].id.slice(1)))},
       state=>{state.prompt.actor=observer},
      ]){
       const state=structuredClone(restored.state);mutate(state);const forged={state,moves:restored.moves};
       assert.equal(api.encode(forged),api.encode(restored));
       guard(()=>port.commitPayment({matchId,match:forged}));
      }
      const legitimate=port.commitPayment({matchId,match:restored});
      assert.equal(port.stage,'paid');cold();
      guard(()=>port.commitPayment({matchId,match:restored}));
      assert.equal(legitimate.state.events.filter(e=>e.seq>restored.state.sequence&&e.type==='discard'&&e.actor===owner).length,n);
      assert(legitimate.state.events.some(e=>e.seq>restored.state.sequence&&e.type==='draw'&&e.actor===owner&&e.amount===n));
     }
     // Replay all actual native commands, not a synthetic event/state.
     let replay=before;
     for(const action of port.match.moves.slice(before.moves.length)){replay=api.submit(replay,action);api.checkState(replay.state);trace.update(JSON.stringify({a:action,state:project(replay.state)}));}
     assert.equal(api.encode(replay),api.encode(port.match));assert.deepEqual(project(replay.state),project(port.match.state));
     m=port.match;
     receipt={owner,branchSelect,selectedZones:selected.map(x=>x.zone),paid:target!=='cancel-two'?n:0,cancelled:target==='cancel-two',rejects,restores,privacy,checkpointRejects,portRestarts,offerRevision:activation.state.revision,selectedRevision:afterSelect.state.revision,endRevision:m.state.revision};
     continue;
    }
   }
   apply(a);
  }
  if(receipt&&m.state.result!==null){api.checkState(m.state);const end=api.restore(scenario,api.encode(m));assert.deepEqual(project(end.state),project(m.state));receipt.restores++;rows.push({target,seed,...receipt,steps:m.state.revision,result:m.state.result,trace:trace.digest('hex'),save:sha(api.encode(m))});found=true;console.log(JSON.stringify(rows.at(-1)));}
 }
 assert(found,'No complete trial '+target);
}
const receipt={scope:'source select-only/pay/reward shape against actual historical native legal activation/pick/payment, not source changeSkillsAfter scheduling or native source grant',sourceIRDigest:source.sourceIRDigest,schemaRejects,rows};
if(process.env.PHYSICAL_COST_RECEIPT)writeFileSync(process.env.PHYSICAL_COST_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
else assert.deepEqual(receipt,JSON.parse(readFileSync(new URL('./physical-cost-receipt.json',import.meta.url))));
console.log('physical-cost:'+JSON.stringify({schemaRejects,games:rows.length,steps:rows.reduce((n,r)=>n+r.steps,0)}));
