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
  let required=0,passed=0,distributed=0;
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
    const pass=exercise&&frame.pointOffer.length===2&&frame.pointOffer[1]>1;
    const batch=exercise&&frame.pointOffer.length>2;
    if(exercise&&frame.pointOffer.length===2&&!pass)a=view.actions[0];
    if(batch){
      const cards=frame.pointOffer.slice(2);
      assert.deepEqual([...new Set(view.prompt.options.map(o=>o.card))],cards);
      const seats=g.players.filter(p=>p.life!=='dead');
      for(const card of cards){
        const targets=view.prompt.options.filter(o=>o.card===card).map(o=>o.target);
        assert.deepEqual(targets.sort(),seats.map(p=>p.seat).sort());
      }
      for(const p of g.players)if(p.seat!==frame.actor){
        const other=perspective(g,p.seat);
        assert.deepEqual(other.actions,[]);
        assert.deepEqual(other.prompt,{kind:'pick',actor:frame.actor,title:'选择中',options:[]});
      }
      const clone=structuredClone(g);
      clone.prompt.options[0].steps[0].actor=(frame.actor+1)%g.players.length;
      assert.throws(()=>project(clone),/Invalid private card choice/);
      const chosen=view.prompt.options.findIndex(o=>o.card===cards.at(-1)&&o.target===frame.actor);
      assert(chosen>=0);
      a=view.actions[chosen];
    }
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
    if(batch){
      const [id,amount,...cards]=frame.pointOffer;
      assert(!match.state.events.some(e=>e.seq>g.sequence&&e.type==='reveal'&&cards.includes(e.card)));
      assert.equal(move.next.transfers[0].id,cards.at(-1));
      assert(match.state.players[frame.actor].hand.includes(cards.at(-1)));
      if(cards.length===2){
        assert.deepEqual(move.next.pointOffer,[id,amount,cards[0]]);
        if(!distributed++){
          for(const delta of [1,-frame.count/2]){
            const action={...move.action,choice:move.action.choice+delta};
            assert(action.choice>=0&&action.choice<frame.count);
            assert.throws(()=>certify(frame,move.next,action),/per-point continuation/);
            mutations.push({label:delta===1?'wrong-seat':'wrong-card',revision:g.revision,
              record:{initial:trace.initial,moves:[...trace.moves,{action,next:move.next}]}});
          }
          reject(frame,move,'lost-remainder',s=>{s.pointOffer=[];},/per-point continuation/);
          reject(frame,move,'wrong-remainder',s=>{s.pointOffer[2]=cards[1];},/per-point continuation/);
        }
        const saved=encode(match);
        match=restore(table,saved);
        assert.equal(encode(match),saved);
        assert.deepEqual(project(match.state),move.next);
      }
    }
    if(exercise&&!distributed&&move.next.pointOffer.length===4){
      const ids=move.next.pointOffer.slice(2);
      assert.deepEqual(ids,g.drawPile.slice(-2).reverse());
      reject(frame,move,'reordered-private-cards',s=>{s.pointOffer.splice(2,2,...ids.reverse());},/per-point continuation/);
      reject(frame,move,'duplicate-private-card',s=>{s.pointOffer[2]=s.pointOffer[3];},/per-point continuation/);
    }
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
    assert(distributed>0&&mutations.length>=14);
  }
  return trace;
}
// Complete both editions with the same human decisions through the
// changed window. The two random continuations can then diverge.
function pair(pages){
  const spec=unifiedIdentity(pages.map(n=>'msgs-'+n+'-classic'));
  return [heroScenarioById(spec.id.replace('pool-3-','pool-2-')),spec];
}
function trial(table,seed,choose,check){
  let m=newMatch(table,seed);
  const trace={initial:project(m.state),moves:[]};
  while(m.state.prompt){
    const g=m.state,view=perspective(g,g.prompt.actor);
    assert(g.revision<3000);
    const a=choose(g,view)??chooseBotAction(view);
    const before=project(g);
    m=submit(m,a);
    const move={action:command(a),next:project(m.state)};
    certify(before,move.next,move.action);
    if(check(g,view,a,before,move,trace)){
      const text=encode(m);
      m=restore(table,text);
      assert.equal(encode(m),text);
      assert.deepEqual(project(m.state),move.next);
    }
    trace.moves.push(move);
  }
  assert(m.state.result);
  return trace;
}
function modified(trace,before,move,label,revision=before.revision){
  assert.throws(()=>certify(before,move.next,move.action),/rejected/);
  reserveControls.push({label,revision,record:{initial:trace.initial,moves:[...trace.moves,move]}});
}
const reserveControls=[];
function refillTrials(){
  const checked=[];
  const logs=pair([3998,351,228,2047,1536]).map((table,edition)=>trial(table,18,
    (g,v)=>g.revision===51?v.actions[0]:null,(g,v,a,s,move,trace)=>{
      if(g.revision!==51)return;
      const q=g.prompt,h=g.stack.at(-1);
      assert.equal(q.title,'贲育 · 补牌');
      assert.equal(h.kind,'afterDamage');
      assert.deepEqual([g.players[q.actor].hand.length,g.players[h.source].hand.length],[1,9]);
      const cards=g.drawPile.slice(-4-edition).reverse();
      const draws=move.next.transfers.filter(m=>m.src===0&&m.dst===3+4*q.actor);
      assert.deepEqual(draws.map(m=>m.id),cards);
      assert.equal(cards.length,4+edition);
      modified(trace,s,{...move,action:command(v.actions.at(-1))},'refill-pass-'+edition);
      if(edition===1){
        const old=checked[0];
        assert.deepEqual(old.before.people,s.people);
        const next={...old.next,ruleEdition:1,evidenceVersion:2,pointOffer:[]};
        checkFrame(next);
        modified(trace,s,{...move,next},'old-hand-cap');
      }
      checked.push({before:s,next:move.next});
      return true;
    }));
  assert.equal(checked.length,2);
  return logs;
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
const refills=refillTrials();
assert.equal(reserveControls.length,3);
const matches=[historical,latest,multi,...refills];
const stats={refills:refills.map(t=>t.moves.length),archived:historical.moves.length,current:latest.moves.length,multi:multi.moves.length,
  reserveControls:reserveControls.length,changes:controls.length,wire:bad.length,mutations:mutations.length};
if(process.argv.includes('--proof')){
  const dir=resolve('.nsh/verify/rule-editions');
  mkdirSync(dir,{recursive:true});
  const run=(args,input)=>{
    const exe=resolve('formal/.lake/build/bin/rules'+(process.platform==='win32'?'.exe':''));
    const p=spawnSync(exe,args,{input,encoding:'utf8',windowsHide:true});
    if(p.error)throw Error(p.stderr||p.error.message);
    assert.equal(p.status,0,p.stderr);
    return p.stdout.trim();
  };
  const lines=xs=>xs.map(x=>JSON.stringify(x)+'\n').join('');
  const path=resolve(dir,'complete.ndjson');
  writeFileSync(path,lines(matches));
  assert.equal(run(['verify',path]),'Lean accepted '+matches.length+' complete matches, '+matches.reduce((n,t)=>n+t.moves.length,0)+' submitted moves.');
  assert.equal(run(['negative','identity'],lines(controls)),'rejected '+controls.length);
  const frames=resolve(dir,'wire.json');
  writeFileSync(frames,JSON.stringify({complete:[historical.initial,latest.initial],missing:bad}));
  assert.equal(run(['frame-fields',frames]),'checked 2 frames and rejected '+bad.length+' missing fields');
  writeFileSync(resolve(dir,'mutations.ndjson'),lines(mutations));
  assert.equal(run(['negative','identity'],lines(mutations)),'rejected '+mutations.length);
  writeFileSync(resolve(dir,'reserve.ndjson'),lines(reserveControls));
  assert.equal(run(['negative','reserve'],lines(reserveControls)),'rejected '+reserveControls.length);
  stats.lean=matches.length;
}
console.log('RULE_EDITIONS '+JSON.stringify(stats));
