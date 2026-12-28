// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,cpSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fingerprint} from './ir-lower.mjs';
import {lowerDrawStage,fixedStageFixture,validateDrawStageBook} from './draw-stage-lower.mjs';
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const baseline=resolve(process.argv[2]??'');
const git=(...args)=>execFileSync('git',['-C',baseline,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),'0e4568f17958e603f9d4dda75afa1f97fb6c429a');
assert.equal(git('rev-parse','HEAD^{tree}'),'f88fb1c3546b8a14e4b0a670fa5ff60f1cbcda3c');
assert.equal(git('status','--porcelain'),'');
const fixture=JSON.parse(readFileSync(new URL('./draw-stage-source.json',import.meta.url)));
const binding=fixture.binding;
assert(fixture.sourceOwnership.skills.includes(binding.skill));
assert.equal(fixture.sourceOwnership.characterId,binding.characterId);
const host={schema:'opensha.native.draw-stage/0',mode:'identity-offline',fixedMarker:60000,optionalId:6,modifierId:7,ordinaryOnly:true,maxOccurrencesPerTurn:1,fixedStageAuthority:'trusted-host-before-begin2'};
const lowered=lowerDrawStage(fixture.ir,binding,host);
let rejects=0;
for(const mutate of [
 x=>{x.effect[0].delta=2},x=>{x.guard={literal:true}},x=>{x.trigger.event='phaseDrawBegin1'},
 x=>{x.requirements.push('sourceTargetSelectionPolicy')},x=>{x.staticMetadata[0].field='content'},x=>{x.activation='forced'}
]){const ir=structuredClone(fixture.ir);mutate(ir);assert.throws(()=>lowerDrawStage(ir,{...binding,sourceIRDigest:fingerprint(ir)},host),/Unsupported draw-stage/);rejects++;}
for(const patch of [{maxOccurrencesPerTurn:2},{fixedStageAuthority:'client'},{ordinaryOnly:false},{fixedMarker:6},{mode:'online'}]){assert.throws(()=>lowerDrawStage(fixture.ir,binding,{...host,...patch}),/Unsupported draw-stage/);rejects++;}
const t=mkdtempSync(resolve(tmpdir(),'opensha-draw-stage-'));
const {basePack}=await import(pathToFileURL(resolve(baseline,'engine/generated.ts')));
const {readPack}=await import(pathToFileURL(resolve(baseline,'engine/ruleset/pack.ts')));
const notes=g=>g.journal.flatMap(x=>x?.step?.label?.automatic?.note?[x.step.label.automatic.note]:[]);
const rows=[];
try{
 for(const [kind,fixed] of [['normal',null],['fixed-zero',0],['fixed-three',3],['legacy-fixed-three',3],['early-fixed-three',3]]){
  const st=kind.startsWith('legacy')?{rules:basePack.rules.filter(r=>[6,7].includes(r.id)),labels:basePack.labels.filter(r=>[6,7].includes(r.id))}:lowered;
  const early=kind==='early-fixed-three';
  const added=fixed===null?{rules:[],labels:[]}:fixedStageFixture(binding,host,fixed,early?1:undefined);
  const pack={version:1,rules:[...basePack.rules.filter(r=>![6,7].includes(r.id)),...st.rules,...added.rules].sort((a,b)=>a.id-b.id),labels:[...basePack.labels.filter(r=>![6,7].includes(r.id)),...st.labels].sort((a,b)=>a.id-b.id)};
  readPack(JSON.stringify(pack));
  if(!kind.startsWith('legacy')){
   const stage=fixed===null?undefined:{count:fixed,turn:early?1:undefined};
   assert(validateDrawStageBook(pack,binding,lowered,stage));
   if(kind==='fixed-three'){for(const mutate of [
    x=>{x.rules.find(r=>r.id===host.fixedMarker).order.priority=-1},
    x=>{x.rules.find(r=>r.id===host.fixedMarker).bindTo={general:{name:'曹操'}}},
    x=>{x.rules.find(r=>r.id===host.fixedMarker+1).replace={fix:{n:2}}},
    x=>{x.rules.push({...x.rules.find(r=>r.id===host.modifierId),id:60999})},
    x=>{x.rules.push({...x.rules.find(r=>r.id===host.fixedMarker),point:'end'})},
   ]){const bad=structuredClone(pack);mutate(bad);assert.throws(()=>validateDrawStageBook(bad,binding,lowered,stage),/Unsupported draw-stage/);rejects++;}}
  }
  const root=resolve(t,kind);for(const f of ['engine','standard'])cpSync(resolve(baseline,f),resolve(root,f),{recursive:true});
  const p=resolve(root,'engine/generated.ts'),source=readFileSync(p,'utf8'),patched=source.replace(/^export const basePack = .* as const;$/m,'export const basePack = '+JSON.stringify(pack)+' as const;');assert.notEqual(source,patched);writeFileSync(p,patched);
  const E=await import(pathToFileURL(resolve(root,'engine/index.ts'))),{identity}=await import(pathToFileURL(resolve(root,'standard/identity.ts'))),{project}=await import(pathToFileURL(resolve(root,'engine/kernel.ts')));
  const s=identity();let found=false;
  for(let seed=0;seed<35&&!found;seed++){
   let m=E.newMatch(s,seed),owner=-1,offers=0,omits=0,marks=0,phaseDraws=[],forks=[],invalids=0,privacy=0,restores=0,markerInjectionRejects=0,forgedStateIgnored=0;
   const trace=createHash('sha256');
   while(m.state.prompt&&m.state.result===null&&m.state.revision<1000){
    const g=m.state,q=g.prompt,view=E.perspective(g,q.actor);
    let action=E.chooseBotAction(view);
    if(q.kind==='draft'&&owner<0){const index=view.candidates.findIndex(x=>x.name==='周瑜');if(index>=0){owner=q.actor;action=view.actions.find(x=>x.index===index);}}
    if(q.kind==='pick'&&q.title==='英姿'&&q.actor===owner){
     offers++;assert.equal(view.actions.length,2);const spectator=(owner+1)%5;
     assert.deepEqual(E.perspective(g,spectator).prompt.options,[]);privacy++;
     const old=sha(project(g));
     for(const option of view.actions){
      const b=E.submit(m,option),answer=b.state.journal.find(x=>x?.step?.label?.answer?.key.id===6)?.step.label.answer;
      assert(answer);
      const draw=b.state.events.find(e=>e.seq>g.sequence&&e.type==='draw'&&e.actor===owner);
      assert(draw);
      assert.equal(draw.amount,early||fixed===null?(answer.yes?3:2):fixed);
      if(early){assert(g.turn.number>1);assert(!g.ruleMarks.some(k=>k.owner===owner&&k.id===host.fixedMarker));}
      const restored=E.restore(s,E.encode(b));assert.deepEqual(project(restored.state),project(b.state));restores++;
      for(const [state,a] of [[m,{...option,actor:spectator}],[m,{...option,index:99}],[b,option]]){const r=E.trySubmit(state,a);assert(!r.accepted);assert.equal(r.match,state);invalids++;}
      forks.push({yes:answer.yes,actualDraw:draw.amount,save:sha(E.encode(b))});
     }
     if(early){
      const injected={actor:owner,at:g.revision,type:'activate',name:'rule#'+host.fixedMarker};
      for(const option of [injected,{...injected,actor:spectator},{...injected,at:g.revision-1}]){
       const r=E.trySubmit(m,option);assert(!r.accepted);assert.equal(r.match,m);markerInjectionRejects++;
      }
      const save=JSON.parse(E.encode(m));save.ruleMarks=[{owner,id:host.fixedMarker}];
      const restored=E.restore(s,JSON.stringify(save));assert.deepEqual(project(restored.state),project(g));forgedStateIgnored++;
     }
     assert.equal(sha(project(g)),old);
     action=view.actions[(offers%2===1)?0:1];
    }
    m=E.submit(m,action);E.checkState(m.state);trace.update(JSON.stringify({action,state:project(m.state)}));
    if(owner<0)continue;
    for(const n of notes(m.state)){
     if(n.omitted?.key.id===6&&n.omitted.key.owner===owner)omits++;
     if(n.execute?.key.id===host.fixedMarker&&n.execute.key.owner===owner)marks++;
    }
    const events=m.state.events.filter(e=>e.seq>g.sequence);const phase=events.find(e=>e.type==='phase'&&e.actor===owner&&e.phase==='draw');
    // For fixed trials the phase commit has no intervening optional prompt.
    if(phase&&fixed!==null&&!kind.startsWith('legacy')&&(!early||phase.turn===1)){
      const draw=events.find(e=>e.type==='draw'&&e.actor===owner&&e.seq>phase.seq);assert(draw);assert.equal(draw.amount,fixed);
      phaseDraws.push({rev:m.state.revision,turn:phase.turn,num:draw.amount});
      assert(m.state.ruleMarks.some(k=>k.owner===owner&&k.id===host.fixedMarker));
      assert(!m.state.ruleMarks.some(k=>k.owner!==owner&&k.id===host.fixedMarker));
      for(const option of [{actor:owner,at:m.state.revision,type:'activate',name:'rule#'+host.fixedMarker},{actor:(owner+1)%5,at:m.state.revision,type:'activate',name:'rule#'+host.fixedMarker},{...action,actor:owner}]){
       const r=E.trySubmit(m,option);assert(!r.accepted);assert.equal(r.match,m);markerInjectionRejects++;
      }
    }
   }
   if(owner<0||m.state.result===null)continue;
   if(early&&phaseDraws.length&&offers>0){assert.equal(marks,1);assert.equal(omits,1);assert.equal(phaseDraws.length,1);found=true;}
   else if(!early&&fixed!==null&&!kind.startsWith('legacy')&&phaseDraws.length){assert.equal(offers,0);assert.equal(marks,phaseDraws.length);assert.equal(omits,phaseDraws.length);found=true;}
   else if((fixed===null||kind.startsWith('legacy'))&&offers>0){assert.equal(forks.length,2*offers);found=true;}
   if(found){
    const restored=E.restore(s,E.encode(m));assert.deepEqual(project(restored.state),project(m.state));restores++;
    const row={kind,fixed,seed,owner,steps:m.state.revision,result:m.state.result,offers,omits,marks,phaseDraws,forks,invalids,privacy,restores,markerInjectionRejects,forgedStateIgnored,save:sha(E.encode(m)),trace:trace.digest('hex')};rows.push(row);console.log(JSON.stringify(row));
   }
  }
  assert(found,'No complete actual trial '+kind);
 }
 const receipt={scope:'native ordinary identity draw-stage capability; fixed branch is trusted synthetic host stage, not full upstream fixed skill/source scheduling',sourceSha:fixture.ir.sourceSha256,irSha:binding.sourceIRDigest,rejects,rows};
 if(process.env.DRAW_STAGE_RECEIPT)writeFileSync(process.env.DRAW_STAGE_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
 else assert.deepEqual(receipt,JSON.parse(readFileSync(new URL('./draw-stage-receipt.json',import.meta.url))));
 console.log('draw-stage:'+JSON.stringify({rejects,fullMatches:rows.length,steps:rows.reduce((n,r)=>n+r.steps,0)}));
}finally{rmSync(t,{recursive:true,force:true});}
