// Runs in the separately compiled tree. Both earlier profiles and additions
// go through the same compiler, draft, match API and replay format.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {poolKeys} from '../../content/identity-pool.ts';
import {admitCatalog,productionCatalog,catalogSource} from '../../engine/skill-dsl/catalog.ts';
import {admittedIdentity,heroScenarioById,unifiedIdentity} from '../../standard/unified-identity.ts';
import {newMatch,restore,encode,submit} from '../../engine/match.ts';
import {project,command,authorize} from '../../engine/kernel.ts';
import {checkState} from '../../engine/invariants.ts';
import {perspective} from '../../engine/view.ts';
import {chooseBotAction} from '../../engine/bot.ts';
import {challengePrograms} from '../../engine/skill-dsl/installed.ts';

const plan=JSON.parse(readFileSync('plan.json','utf8'));
const {baseline,checks,additions}=plan;
assert.equal(plan.scope,'isolated-identity-build');
assert.deepEqual(poolKeys,[...baseline,...additions]);
const pool=admittedIdentity(productionCatalog);
assert.deepEqual(pool,unifiedIdentity());
assert.deepEqual(heroScenarioById(pool.id),pool);
const verified=admitCatalog(readFileSync('compiled/catalog.json','utf8'),true);
assert.deepEqual(verified,productionCatalog);
const names=new Set(checks.map(c=>c.versionKey));
const result={games:[],source:plan.source,versions:poolKeys.length,initial:verified.heroes.flatMap(r=>r.skills).length,
  forged:0,cold:0,commands:0,negative:0,steps:0,activations:[],prices:[]};
const logs=[],negative=[];
const peersOf=active=>challengePrograms.filter(a=>active.some(p=>p.title===a.title&&p.key!==a.key));
const peerKeys=new Set(peersOf(checks.flatMap(c=>c.compiled.flatMap(s=>s.executables))).map(p=>p.key));
result.limits={spent:0,playDenied:0,separateTargets:0,foreignTitles:0};
function deny(fn){assert.throws(fn);result.forged++;}
deny(()=>admittedIdentity(structuredClone(verified)));
for(const check of checks){
  const {versionKey,revision,profile,compiled,evidence}=check;
  const h=verified.heroes.find(v=>v.versionKey===versionKey);
  assert(h);
  const expected={...profile,versionKey};
  if(Object.hasOwn(h.profile,'revision'))expected.revision=revision;
  assert.deepEqual(h.profile,expected);
  assert.deepEqual(h.skills.map(s=>s.key),compiled.map(s=>s.key));
  for(const [i,s] of h.skills.entries()){
    const ref=evidence[i].material;
    assert.equal(s.reference.material,ref.materialId);
    assert.equal(s.reference.skillRevision,ref.skillRevision);
    assert.equal(s.reference.ruleFingerprint,ref.ruleFingerprint);
    assert.deepEqual(s.programs.map(p=>p.executable),compiled[i].executables);
    assert(s.programs.every(p=>p.capabilities.length>0));
  }
  const hero=JSON.parse(catalogSource).heroes.find(v=>v.versionKey===versionKey);
  for(const mutate of [x=>x.profile.hp++,x=>x.versionKey+='9',x=>x.skills.pop(),x=>x.skills[0].reference.skillRevision++,
    x=>x.skills[0].reference.mode='国战',x=>x.skills[0].programs.pop()]){
    const copy=structuredClone(hero);
    mutate(copy);deny(()=>admitCatalog(JSON.stringify({version:3,heroes:[copy]})));
  }
}
function cold(match){
  const bytes=encode(match),copy=restore(heroScenarioById(match.state.scenario.id),bytes);
  assert.equal(encode(copy),bytes);
  assert.deepEqual(project(copy.state),project(match.state));
  result.cold++;
  return copy;
}
function play(keys,seed,preferCard){
  const table=admittedIdentity(verified,keys);
  let match=cold(newMatch(table,seed));
  const trace={initial:project(match.state),moves:[]};
  const seen=new Set(),paid=new Map();
  let restored=false,pending,repeat;
  while(match.state.prompt&&trace.moves.length<3000){
    const g=match.state,q=g.prompt,p=g.players[q.actor],turn=g.turn.number;
    checkState(g);
    const frame=project(g),view=perspective(g,q.actor);
    for(const a of view.actions){authorize(frame,command(a));result.commands++;}
    let a=chooseBotAction(view);
    const key=p.general?.versionKey;
    const reviewed=name=>names.has(key)||peerKeys.has(name);
    const activate=view.actions.find(x=>x.type==='activate'&&reviewed(x.name)&&p.general.skills.includes(x.name)&&
      (peerKeys.has(x.name)||!seen.has([q.actor,turn,x.name].join('/'))));
    const take=pending;
    pending=undefined;
    if(take){
      assert.equal(q.kind,'pick');
      const options=q.options.flatMap((option,index)=>{
        const step=option.steps.find(x=>x.kind==='challenge'&&x.stage==='target'&&x.id===take.id);
        return step?[{index,step}]:[];
      });
      assert(options.length);
      const id=[turn,q.actor,take.id].join('/');
      const spent=paid.get(id)??new Set();
      if(spent.size){
        assert.equal(take.frequency,'target');
        assert(options.every(o=>!spent.has(o.step.target)),'Spent target offered again');
        result.limits.separateTargets++;
      }
      const selected=options.find(o=>preferCard===(o.step.card!==undefined))??options[0];
      a=view.actions.find(x=>x.type==='choose'&&x.index===selected.index);
      assert(a);
      spent.add(selected.step.target);paid.set(id,spent);
      result.prices.push({seed,turn,revision:g.revision,key:take.key,price:selected.step.price,target:selected.step.target});
    }else if(activate){
      a=activate;
      seen.add([q.actor,turn,a.name].join('/'));
      const plan=challengePrograms.find(t=>t.versionKey===key&&t.key===a.name);
      if(plan)pending=plan;
      result.activations.push({seed,revision:g.revision,key:a.name});
    }
    const input=command(a);
    match=submit(match,a);
    const next=project(match.state);
    if(repeat){
      negative.push({record:{initial:trace.initial,moves:[...trace.moves,{action:repeat,next}]},
        revision:g.revision,label:repeat.name+'/quota'});
      repeat=undefined;
    }
    if(a.type==='activate'&&reviewed(a.name)){
      const other=challengePrograms.find(t=>pending&&t.title===pending.title&&t.key!==pending.key);
      if(other)result.limits.foreignTitles++;
      const altered={...input,name:other?.key??a.name+'/foreign'};
      assert.throws(()=>authorize(frame,altered),/rejected card or skill/);
      if(!negative.some(t=>t.label===a.name)){
        negative.push({record:{initial:trace.initial,moves:[...trace.moves,{action:altered,next}]},
          revision:g.revision,label:a.name});
      }
      if(!restored||pending){match=cold(match);restored=true;}
    }
    if(take&&g.turn.number===match.state.turn.number&&match.state.turn.phase==='play'&&match.state.result===null){
      const last=result.prices.at(-1);
      const flag=take.frequency==='play'?take.key:take.key+'-'+last.target;
      assert(match.state.turn.flags.includes(flag));
      result.limits.spent++;
      if(take.frequency==='play'&&match.state.prompt?.kind==='play'&&match.state.prompt.actor===q.actor){
        const actions=perspective(match.state,q.actor).actions;
        assert(!actions.some(x=>x.type==='activate'&&x.name===take.key));
        const forbidden=command({at:next.revision,actor:next.actor,type:'activate',name:take.key});
        assert.throws(()=>authorize(next,forbidden),/rejected card or skill/);
        if(!negative.some(t=>t.label===take.key+'/quota'))repeat=forbidden;
        result.limits.playDenied++;
      }
    }
    trace.moves.push({action:input,next});
    if(g.draft&&!match.state.draft){
      assert.deepEqual(match.state.players.map(x=>x.general.versionKey).sort(),[...keys].sort());
      match=cold(match);
    }
  }
  checkState(match.state);
  assert(match.state.result,'Unfinished trial');
  match=cold(match);
  logs.push(JSON.stringify(trace));
  result.steps+=trace.moves.length;
  result.games.push({seed,keys,steps:trace.moves.length,sha256:createHash('sha256').update(encode(match)).digest('hex')});
}

// Put rules with identical captions but different budgets at the same table.
for(const c of checks){
  const active=c.compiled.flatMap(x=>x.executables).filter(p=>p.timing==='play');
  const peers=peersOf(active);
  const keys=[...new Set([c.versionKey,...peers.map(a=>a.versionKey),...names,...poolKeys])].slice(0,5);
  const missing=()=>peers.some(p=>!result.games.some(g=>g.keys.includes(c.versionKey)&&
    g.keys.includes(p.versionKey)&&result.prices.some(x=>x.seed===g.seed&&x.key===p.key)))||
    (peers.some(p=>p.frequency==='target')&&!result.limits.separateTargets)||active.some(p=>!result.activations.some(x=>x.key===p.key)||
    p.prices?.some((_,i)=>!result.prices.some(x=>x.key===p.key&&x.price===i)));
  if(!result.games.some(g=>g.keys.includes(c.versionKey)))play(keys,101+result.games.length,true);
  for(let i=0;i<24&&missing();i++)play(keys,301+result.games.length,true);
  assert(!missing(),'Missing real activation or price '+c.versionKey);
}
assert(result.games.length>0);
result.negative=negative.length;
writeFileSync('accepted.ndjson',logs.join('\n')+'\n');
writeFileSync('rejected.ndjson',negative.map(n=>JSON.stringify(n)+'\n').join(''));
writeFileSync('play.json',JSON.stringify(result,null,2)+'\n');
console.log('STAGED_IDENTITY '+JSON.stringify({games:result.games.length,steps:result.steps,cold:result.cold,
  wrongSource:result.forged,negative:result.negative,activations:result.activations.length,prices:result.prices.length}));
