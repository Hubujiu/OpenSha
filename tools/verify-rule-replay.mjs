import {replayWire} from '../engine/generated.ts';
import {recordedReply} from '../engine/atomic/records.ts';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {newMatch,submit,restore,encode} from '../engine/match.ts';
import {project,command,authorize,certify,checkFrame} from '../engine/kernel.ts';
import {perspective} from '../engine/view.ts';
import {chooseBotAction} from '../engine/bot.ts';
import {poolFromId} from '../content/installed-pool.ts';
import {installedIdentity,heroScenarioById} from '../standard/unified-identity.ts';

const current=installedIdentity([2047,2086,3670,3998,3664].map(n=>'msgs-'+n+'-classic'));
assert.deepEqual(heroScenarioById(current.id),current);
assert.equal(poolFromId(current.id.replace('pool-3-','pool-4-')),undefined);
assert.equal(heroScenarioById(current.id.replace('pool-3-','pool-2-')),undefined);
for(const suffix of ['.', '.2047','.0','.02047','.unknown']){
  assert.throws(()=>heroScenarioById(current.id+suffix));
}
const controls=[];
const mutations=[];
function play(table,exercise=false){
  let match=newMatch(table,exercise?21:5);
  let required=0,passed=0,distributed=0;
  function reject(frame,move,label,mutate,rule){
    const next=structuredClone(move.next);
    mutate(next);
    assert.throws(()=>certify(frame,next,move.action),rule);
    mutations.push({label,revision:frame.revision,
      record:{initial:trace.initial,moves:[...trace.moves,{action:move.action,next}]}});
  }
  const trace={initial:project(match.state),moves:[]};
  while(match.state.prompt){
    const g=match.state,frame=project(g);
    assert.equal(frame.evidenceVersion,3);
    assert(Array.isArray(frame.pointOffer));
    assert(g.revision<3000);
    const view=perspective(g,g.prompt.actor);
    let a=chooseBotAction(view);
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
      // Do not allow another seat or another revision to supply this decision.
      for(const [kind,patch] of [['seat',{actor:(frame.actor+1)%5}],['revision',{stamp:frame.revision+1}]]){
        const action={...move.action,...patch};
        assert.throws(()=>authorize(frame,action),/command/);
        controls.push({label:kind+'-'+g.revision,revision:g.revision,
          record:{initial:trace.initial,moves:[...trace.moves,{...move,action}]}});
      }
      const saved=encode(match);
      match=restore(heroScenarioById(table.id),saved);
      assert.equal(encode(match),saved);
      assert.deepEqual(project(match.state),move.next);
    }
    trace.moves.push(move);
  }
  assert(match.state.result);
  assert.deepEqual(restore(heroScenarioById,encode(match)).state,match.state);
  if(exercise){
    assert(required>0&&passed>0);
    assert(distributed>0&&mutations.length>=14);
  }
  return trace;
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
  const mode=installedIdentity([3998,351,228,2047,1536].map(n=>'msgs-'+n+'-classic'));
  return [true,false].map(accept=>trial(mode,18,
    (g,v)=>g.revision===51?(accept?v.actions[0]:v.actions.at(-1)):null,(g,v,a,s,move,trace)=>{
      if(g.revision!==51)return;
      const q=g.prompt,h=g.stack.at(-1);
      assert.equal(q.title,'贲育 · 补牌');
      assert.equal(h.kind,'afterDamage');
      assert.deepEqual([g.players[q.actor].hand.length,g.players[h.source].hand.length],[1,9]);
      const draws=move.next.transfers.filter(m=>m.src===0&&m.dst===3+4*q.actor);
      assert.deepEqual(draws.map(m=>m.id),accept?g.drawPile.slice(-5).reverse():[]);
      const other=command(accept?v.actions.at(-1):v.actions[0]);
      modified(trace,s,{...move,action:other},'refill-choice-'+accept);
      if(accept){
        assert.equal(draws.length,5);
        // A hand capped at five would lose the last card of this batch.
        const next=structuredClone(move.next);
        const last=draws.at(-1).id;
        next.transfers=next.transfers.filter(m=>m.id!==last);
        next.people[q.actor].hand=next.people[q.actor].hand.filter(id=>id!==last);
        next.draw.push(last);
        modified(trace,s,{...move,next},'short-refill');
      }
      return true;
    }));
}

// These inputs stop immediately before a disallowed re-use, after a delegated
// evasion and after a conversion. The fixed prefixes are inputs, never states.
const transferControls=[];
function defenceTrials(){
  const logs=[];
  const control=(list,label,trace,s,move,reason)=>{
    checkFrame(move.next);
    assert.throws(()=>{authorize(s,move.action);certify(s,move.next,move.action);},reason);
    list.push({label,revision:s.revision,record:{initial:trace.initial,moves:[...trace.moves,move]}});
  };
  for(const kind of ['ban','assist-zc','converted-dodge']){
    const data=JSON.parse(readFileSync(new URL('fixtures/unified/'+kind+'-prefix.json',import.meta.url)));
    const {seed,rev,actions,keys}=data;
    assert.equal(actions.length,rev);
    const table=installedIdentity(keys);
    let checked=0;
    logs.push(trial(table,seed,(g,v)=>{
      if(g.revision<rev)return actions[g.revision];
      if(g.revision!==rev)return;
      if(kind==='ban')return v.actions.find(a=>a.card===62);
      if(kind==='converted-dodge')return v.actions[1];
    },(g,v,a,s,move,trace)=>{
      if(g.revision<rev)assert.deepEqual(a,actions[g.revision]);
      if(kind==='ban'&&g.revision===rev){
        checked++;
        assert.equal(g.prompt.kind,'evade');
        assert.deepEqual(s.pilot.banned,[61]);
        assert.deepEqual(v.actions.filter(a=>a.type==='respond').map(a=>a.card),[62,51]);
        assert.equal(s.aidedTarget,s.actor);
        assert.equal(a.card,62);
        const text=JSON.stringify(s);
        assert.throws(()=>submit({state:g,moves:actions},data.action),/Illegal action at step 18/);
        assert.equal(JSON.stringify(project(g)),text);
        const replay={...move,action:command(data.action)};
        control(mutations,'reuse-prohibited-response',trace,s,replay,/card or skill/);
        // A genuine response frame at the same step cannot be disguised as
        // aid for a seat without the corresponding delegation skill.
        const forged={...s,aidedTarget:2};
        checkFrame(forged);
        const prefix=trace.moves.slice(0,-1);
        const prev={...trace.moves.at(-1),next:forged};
        authorize(prefix.at(-1).next,prev.action);
        certify(prefix.at(-1).next,forged,prev.action);
        control(mutations,'forged-help', {...trace,moves:[...prefix,prev]},forged,replay,/card or skill/);
        return true;
      }
      if(kind==='assist-zc'&&g.revision===rev-1){
        checked++;
        assert.equal(g.prompt.kind,'assist');
        assert.equal(g.prompt.request.kind,'evade');
        assert.deepEqual([s.actor,s.aidedTarget,a.card,s.pilot.aims,s.pilot.slash],[1,0,58,[0],[4]]);
        assert.equal(move.next.prompt,3);
        assert.deepEqual(move.next.pilot.slash,[]);
        const replay=structuredClone(move);
        Object.assign(replay.next.pilot,{tag:'loyalty',slash:s.pilot.slash,dodges:[]});
        control(transferControls,'claim-after-assisted-defence',trace,s,replay,/Physical response allocation/);
        return true;
      }
      if(kind==='converted-dodge'&&g.revision===rev-1){
        checked++;
        assert.equal(g.prompt.kind,'evade');
        assert.deepEqual([a.as,a.card],['闪',38]);
        const t=move.next.pilot.transfer;
        assert.deepEqual([t.owner,t.target,t.stage,t.card,t.claim,t.menu],[0,4,'reply',38,'闪',[0,1,2,3]]);
        for(const [label,patch] of [['missing-face',{claim:undefined}],['other-face',{claim:'杀'}],
            ['extra-material',{materials:[38,18]}],['duplicate-material',{materials:[38,38]}],
            ['changed-recipient',{menu:[0,1,2,4]}]]){
          const next=structuredClone(move.next);
          Object.assign(next.pilot.transfer,patch);
          control(transferControls,label,trace,s,{...move,next},/Physical response allocation/);
        }
        return true;
      }
      if(kind==='converted-dodge'&&g.revision===rev){
        assert.equal(g.prompt.options[a.index].target,1);
        assert.equal(g.prompt.actor,0);
        assert(move.next.people[1].hand.includes(38));
        assert(!move.next.discard.includes(38));
        assert.deepEqual(move.next.transfers.filter(m=>m.id===38),[{id:38,src:2,dst:7,bottom:false}]);
        control(transferControls,'misdirected-card',trace,s,{...move,action:{...move.action,choice:2}},/Physical response allocation/);
        return true;
      }
    }));
    assert.equal(checked,1);
  }
  assert.equal(transferControls.length,7);
  return logs;
}

const latest=play(current),multi=play(current,true);
const bad=[];
function rejectFields(frame,label){
  assert.throws(()=>checkFrame(frame),/missing or unsupported replay evidence/,label);
  bad.push({frame,label});
}
for(const key of replayWire.frame.required){
  const f=structuredClone(latest.initial);
  assert(Object.hasOwn(f,key));
  delete f[key];
  rejectFields(f,"missing-frame-"+key);
}
for(const field of ["frame","pilot"]){
  function changed(key,value){
    const f=structuredClone(latest.initial);
    (field==="frame"?f:f.pilot)[key]=value;
    rejectFields(f,field+"-"+key);
  }
  for(const key of replayWire[field].optional)changed(key,null);
  changed("unknownExtension",false);
}
rejectFields({...latest.initial,pilot:{...latest.initial.pilot,tag:"unknownPrompt"}},"unknown-prompt");
for(const patch of [
  {pointOffer:null},{pointOffer:undefined},{pointOffer:['1',2]},{pointOffer:[1,-1]},
  {ruleEdition:0},{ruleEdition:1},{ruleEdition:null},{ruleEdition:'1'},
  ...[undefined,null,1,2,4,'3'].map(evidenceVersion=>({evidenceVersion})),
]){
  const frame=JSON.parse(JSON.stringify({...latest.initial,...patch}));
  rejectFields(frame,"schema-"+bad.length);
}
// Sparse windows have one exact payload when present. No scalar counters,
// missing arrays or unrelated fields can stand in for the typed ledgers.
const gift={id:1,other:0,stage:"cards",paid:[],shown:[],menu:[]};
const recovery={possible:[],required:[],played:[],menu:[]};
const payment={owner:0,program:1,uses:1,discount:0};
for(const patch of [
  {returns:[-1]},{returns:["0"]},{giftRefill:0},
  ...[false,1,{}, {...gift,stage:0},{...gift,other:-1},{...gift,menu:[[null]]},
    {...gift,shown:["1"]},{...gift,extra:1}].map(giftChoice=>({giftChoice})),
  ...[true,{}, {...recovery,played:[-1]},{...recovery,possible:[false]},
    {...recovery,menu:[[1.5]]},{...recovery,extra:1}].map(recovery=>({recovery})),
  ...[0,{}, {...payment,owner:-1},{...payment,extra:1}].map(row=>({paymentTracks:[row]})),
]){
  rejectFields({...latest.initial,pilot:{...latest.initial.pilot,...patch}},"ledger-"+bad.length);
}
assert.equal(controls.length,6);
const refills=refillTrials();
assert.equal(reserveControls.length,3);
const defences=defenceTrials();
const matches=[latest,multi,...refills,...defences];
const stats={refills:refills.map(t=>t.moves.length),current:latest.moves.length,multi:multi.moves.length,
  defences:defences.map(t=>t.moves.length),transferControls:transferControls.length,
  reserveControls:reserveControls.length,changes:controls.length,wire:bad.length,mutations:mutations.length};
if(process.argv.includes('--proof')){
  const dir=resolve('.nsh/verify/rule-replay');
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
  writeFileSync(frames,JSON.stringify({complete:[multi.initial,latest.initial],missing:bad}));
  assert.equal(run(['frame-fields',frames]),'checked 2 frames and rejected '+bad.length+' missing fields');
  writeFileSync(resolve(dir,'mutations.ndjson'),lines(mutations));
  assert.equal(run(['negative','identity'],lines(mutations)),'rejected '+mutations.length);
  writeFileSync(resolve(dir,'reserve.ndjson'),lines(reserveControls));
  assert.equal(run(['negative','reserve'],lines(reserveControls)),'rejected '+reserveControls.length);
  writeFileSync(resolve(dir,'transfer.ndjson'),lines(transferControls));
  assert.equal(run(['negative','transfer'],lines(transferControls)),'rejected '+transferControls.length);
  stats.lean=matches.length;
}
console.log('RULE_REPLAY '+JSON.stringify(stats));
