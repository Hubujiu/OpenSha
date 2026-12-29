import {recordedReply} from '../engine/atomic/records.ts';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {newMatch,submit,restore,encode} from '../engine/match.ts';
import {project,command,certify,checkFrame} from '../engine/kernel.ts';
import {perspective} from '../engine/view.ts';
import {chooseBotAction} from '../engine/bot.ts';
import {ruleEdition,poolFromId} from '../content/identity-pool.ts';
import {unifiedIdentity,heroScenarioById} from '../standard/unified-identity.ts';
import {legacyFrame} from './legacy-replay.mjs';

const raw=readFileSync(new URL('fixtures/unified/identity-pool-2-5-save.json',import.meta.url),'utf8');
assert.equal(createHash('sha256').update(raw).digest('hex'),
  '64fc8fb065d3f697f241d615e9eaf39c5cc22bcd74474aea42ab2495a991d8c5');
const {scenario,seed}=JSON.parse(raw);
const old=heroScenarioById(scenario);
const keys=old.identity.generals.map(h=>h.versionKey);
const current=unifiedIdentity(keys);
const archived=restore(old,raw);
assert.equal(encode(archived),raw);
assert.equal(archived.moves.length,109);
assert.equal(ruleEdition(old),0);
assert.equal(ruleEdition(current),1);
assert.equal(current.id,scenario.replace('pool-2-','pool-3-'));
assert.deepEqual(heroScenarioById(current.id),current);
assert.deepEqual(current.identity,old.identity);
assert.equal(current.rulePack,old.rulePack);
assert.equal(poolFromId(scenario.replace('pool-2-','pool-4-')),undefined);
for(const table of [old,current]){
  for(const suffix of ['.', '.2047','.0','.02047','.unknown']){
    assert.throws(()=>heroScenarioById(table.id+suffix));
  }
}
assert.throws(()=>restore(current,raw),/Unsupported save/);
const previous=createHash('sha256');
const controls=[];
const mutations=[];
function play(table,inputs,exercise=false){
  let match=newMatch(table,exercise?21:seed);
  let required=0,passed=0;
  function reject(frame,move,label,mutate,rule){
    const next=structuredClone(move.next);
    mutate(next);
    assert.throws(()=>certify(frame,next,move.action),rule);
    mutations.push({label,revision:frame.revision,
      record:{initial:trace.initial,moves:[...trace.moves,{action:move.action,next}]}});
  }
  const trace={initial:project(match.state),moves:[]};
  const edition=ruleEdition(table);
  while(match.state.prompt){
    const g=match.state,frame=project(g);
    assert.equal(frame.evidenceVersion,edition+1);
    assert.equal(frame.ruleEdition,edition||undefined);
    assert(g.revision<3000);
    if(inputs){
      const {people,draw,discard,resolving,market,transfers,revision,prompt,actor,count,owner,turn,phase,result}=frame;
      const seats=people.map(p=>[p.general,p.hp,p.cap,p.role,p.life,p.hand,p.equipment,p.storage,p.delays,p.fields]);
      previous.update(JSON.stringify([g.rng,revision,prompt,actor,count,owner,turn,phase,result,seats,draw,discard,resolving,market,transfers])+'\n');
    }
    const view=perspective(g,g.prompt.actor);
    let a=inputs?inputs[g.revision]:chooseBotAction(view);
    const pass=exercise&&frame.pointOffer[1]>1;
    const must=exercise&&frame.pilot.tag==='recordDamage';
    if(must){
      assert(frame.pilot.damageChoices.length&&frame.pilot.damageChoices.every(n=>n>0));
      assert(g.prompt.options.every(o=>o.steps.length===1&&o.steps[0].target!=null));
      const fake={...g.prompt.options[0].steps[0],target:null};
      assert.throws(()=>recordedReply(g,fake),/Expired recorded choice/);
      const clone=structuredClone(g);
      clone.prompt.options.push({label:'放弃',steps:[fake]});
      assert.throws(()=>project(clone),/Invalid recorded offer/);
      required++;
      a=view.actions[0];
    }
    if(pass){
      a=view.actions.at(-1);
      assert.equal(g.prompt.options[a.index].label,'放弃');
      assert.equal(frame.pointOffer[1],2);
      assert.equal(g.events.findLast(e=>e.actor===g.prompt.actor&&e.type==='damage').amount,2);
      passed++;
    }
    match=submit(match,a);
    const move={action:command(a),next:project(match.state)};
    certify(frame,move.next,move.action);
    if(exercise&&move.next.pilot.tag==='recordDamage'&&!required){
      reject(frame,move,'required-pass',s=>{s.pilot.damageChoices.push(0);s.count++;},/recorded choices/);
      reject(frame,move,'substitute-pass',s=>{s.pilot.damageChoices[0]=0;},/recorded choices/);
    }
    if(pass){
      assert.deepEqual(move.next.pointOffer,[frame.pointOffer[0],1]);
      assert.equal(move.next.actor,frame.actor);
      assert.equal(match.state.prompt.title,g.prompt.title);
      for(const [label,offer] of [['lost',[]],['stutter',frame.pointOffer],['increased',[frame.pointOffer[0],3]],
          ['other-program',[300014,1]],['zero',[frame.pointOffer[0],0]]])
        reject(frame,move,'point-'+label,s=>{s.pointOffer=offer;},/per-point continuation/);
      reject(frame,move,'point-count',s=>{s.count++;},/per-point continuation/);
      const again=restore(table,encode(match));
      assert.deepEqual(project(again.state),move.next);
      match=again;
    }
    if(!exercise&&(g.revision===0||g.revision===12||!match.state.prompt)){
      const changed={...move.next,evidenceVersion:edition?1:2};
      if(edition){delete changed.ruleEdition;delete changed.pointOffer;}
      else {changed.ruleEdition=1;changed.pointOffer=[];}
      checkFrame(changed);
      assert.throws(()=>certify(frame,changed,move.action),/rejected rule edition/);
      controls.push({label:'edition-'+edition+'-'+g.revision,revision:g.revision,
        record:{initial:trace.initial,moves:[...trace.moves,{action:move.action,next:changed}]}});
      const saved=encode(match);
      match=restore(heroScenarioById(table.id),saved);
      assert.equal(encode(match),saved);
      assert.deepEqual(project(match.state),move.next);
    }
    trace.moves.push(move);
  }
  assert(match.state.result);
  if(inputs){
    assert.equal(encode(match),raw);
    assert.equal(match.state.result,'主忠');
    assert.equal(match.state.rng,3228831911);
    assert.deepEqual(match.state.players.map(p=>p.hp),[0,0,3,0,2]);
  }else assert.throws(()=>restore(old,encode(match)),/Unsupported save/);
  if(exercise){
    assert(required>0&&passed>0);
    assert(mutations.length>=8);
  }
  return trace;
}
const historical=play(old,archived.moves),latest=play(current),multi=play(current,null,true);
assert.equal(previous.digest('hex'),'9f9e09f0a5108693118704da40f041bfc71725eaf55d377313a53cb8d766a657');
assert.throws(()=>legacyFrame(latest.initial),/archived codec/);
const bad=[];
for(const [initial,patch] of [
  [historical.initial,{pointOffer:[]}],[latest.initial,{pointOffer:null}],
  [latest.initial,{pointOffer:undefined}],[latest.initial,{pointOffer:['1',2]}],
  [historical.initial,{ruleEdition:0}],[historical.initial,{ruleEdition:1}],
  [latest.initial,{ruleEdition:null}],[latest.initial,{ruleEdition:0}],
  [latest.initial,{ruleEdition:2}],[latest.initial,{ruleEdition:undefined}],
  [latest.initial,{ruleEdition:'1'}],[latest.initial,{evidenceVersion:3}],
]){
  const frame=JSON.parse(JSON.stringify({...initial,...patch}));
  assert.throws(()=>checkFrame(frame),/missing or unsupported replay evidence/);
  bad.push({frame,label:'edition-'+bad.length});
}
assert.equal(controls.length,6);
const stats={archived:historical.moves.length,current:latest.moves.length,multi:multi.moves.length,
  changes:controls.length,wire:bad.length,mutations:mutations.length};
if(process.argv.includes('--proof')){
  const dir=resolve('.nsh/verify/rule-editions');
  mkdirSync(dir,{recursive:true});
  const run=(args,input)=>{
    const exe=resolve('formal/.lake/build/bin/rules'+(process.platform==='win32'?'.exe':''));
    const p=spawnSync(exe,args,{input,encoding:'utf8',windowsHide:true});
    if(p.error)throw p.error;
    assert.equal(p.status,0,p.stderr);
    return p.stdout.trim();
  };
  const lines=xs=>xs.map(x=>JSON.stringify(x)+'\n').join('');
  const path=resolve(dir,'complete.ndjson');
  writeFileSync(path,lines([historical,latest,multi]));
  assert.equal(run(['verify',path]),'Lean accepted 3 complete matches, '+(stats.archived+stats.current+stats.multi)+' submitted moves.');
  assert.equal(run(['negative','identity'],lines(controls)),'rejected '+controls.length);
  const frames=resolve(dir,'wire.json');
  writeFileSync(frames,JSON.stringify({complete:[historical.initial,latest.initial],missing:bad}));
  assert.equal(run(['frame-fields',frames]),'checked 2 frames and rejected '+bad.length+' missing fields');
  assert.equal(run(['negative','identity'],lines(mutations)),'rejected '+mutations.length);
  stats.lean=3;
}
console.log('RULE_EDITIONS '+JSON.stringify(stats));
