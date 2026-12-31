// Runs in the separately compiled tree. Both earlier profiles and additions
// go through the same compiler, draft, match API and replay format.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {poolKeys} from '../../content/installed-pool.ts';
import {admitCatalog,installedCatalog,catalogSource} from '../../engine/skill-dsl/catalog.ts';
import {admittedIdentity,heroScenarioById,installedIdentity} from '../../standard/unified-identity.ts';
import {newMatch,restore,encode,submit} from '../../engine/match.ts';
import {project,command,authorize} from '../../engine/kernel.ts';
import {checkState} from '../../engine/invariants.ts';
import {perspective} from '../../engine/view.ts';
import {chooseBotAction} from '../../engine/bot.ts';
import {swapJudge} from '../../engine/judge.ts';
import {challengePrograms} from '../../engine/skill-dsl/installed.ts';
import {drawDeficit} from '../../engine/atomic/events.ts';
import {trialWitnesses} from './witnesses.mjs';

const plan=JSON.parse(readFileSync('plan.json','utf8'));
const {baseline,checks,additions}=plan;
assert.equal(plan.scope,'isolated-identity-build');
assert.deepEqual(poolKeys,[...baseline,...additions]);
const pool=admittedIdentity(installedCatalog);
assert.deepEqual(pool,installedIdentity());
assert.deepEqual(heroScenarioById(pool.id),pool);
const verified=admitCatalog(readFileSync('compiled/catalog.json','utf8'),true);
assert.deepEqual(verified,installedCatalog);
const names=new Set(checks.map(c=>c.versionKey));
const result={games:[],source:plan.source,versions:poolKeys.length,initial:verified.heroes.flatMap(r=>r.skills).length,
  forged:0,cold:0,commands:0,negative:0,steps:0,activations:[],prices:[],duels:[]};
const logs=[],negative=[];
const programs=checks.flatMap(c=>c.compiled.flatMap(s=>s.executables));
const witnessed=trialWitnesses(plan);
const published=programs.filter(a=>additions.includes(a.versionKey));
result.responses=[];
function passiveChoice(g,p,q){
  if(q.kind!=='pick')return;
  for(const a of published.filter(x=>x.versionKey===p.general.versionKey)){
    if(a.point==='retrial'){
      const offered=q.options.flatMap((option,index)=>option.steps.filter(x=>x.kind==='swapJudge'&&x.queryId===a.id)
        .map(step=>({index,step,zone:p.hand.includes(step.card)?'hand':'equipment'})));
      if(!offered.length)continue;
      assert(q.title.startsWith(a.announce+' · ')&&!q.title.includes('/sk-'));
      const selected=offered.find(o=>!result.responses.some(x=>x.key===a.key&&x.zone===o.zone))??offered[0];
      const {step,index,zone}=selected;
      assert.equal(step.name,a.announce);
      assert.equal(step.obtain,a.value==='obtain');
      assert(a.conditions.find(c=>c.fact==='zone').allowed.includes(zone));
      assert(!p.storage.includes(step.card));
      const unbound={...step};
      delete unbound.queryId;
      for(const forged of [unbound,{...step,queryId:0},{...step,obtain:!step.obtain},{...step,name:a.key}]){
        const copy=structuredClone(g);
        assert.throws(()=>swapJudge(copy,forged),/Expired retrial source/);
        assert.deepEqual(project(copy),project(g));
      }
      return {index,zone,a};
    }
    if(a.point==='injured'){
      const options=q.options.flatMap((o,index)=>o.steps.some(x=>x.kind==='logSkill'&&x.origin?.versionKey===a.versionKey&&
        x.origin.sourceId==='printed'&&x.origin.skillId===a.key.slice(a.versionKey.length+1))?[index]:[]);
      // Prefer an actual hand deficit over an announcement that draws zero.
      const index=options.find(i=>q.options[i].steps.some(s=>{
        if(s.kind!=='eventCondition'||s.id!==a.id)return false;
        const op=a.blocks[s.block][s.index],target=g.players[s.recipient];
        return op[0]==='drawTo'&&target&&drawDeficit(target.hand.length,op[2]==='hp'?target.hp:target.maxHp,op[3])>0;
      }))??options[0];
      if(index>=0)return {index,zone:'event',a};
    }
  }
}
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
function play(keys,seed,preferCard,recruit){
  assert(!result.games.some(g=>g.seed===seed));
  const table=admittedIdentity(verified,keys);
  let match=cold(newMatch(table,seed));
  const trace={initial:project(match.state),moves:[],menus:[]};
  const begin=result.commands;
  const seen=new Set(),paid=new Map();
  let restored=false,pending,repeat,duel;
  while(match.state.prompt&&trace.moves.length<3000){
    const g=match.state,q=g.prompt,p=g.players[q.actor],turn=g.turn.number;
    checkState(g);
    const frame=project(g),view=perspective(g,q.actor);
    const menu=view.actions.map(command);
    for(const input of menu){authorize(frame,input);result.commands++;}
    trace.menus.push(menu);
    let a=chooseBotAction(view);
    const key=p.general?.versionKey;
    const reviewed=name=>names.has(key)||peerKeys.has(name);
    const activate=view.actions.find(x=>x.type==='activate'&&reviewed(x.name)&&p.general.skills.includes(x.name)&&
      (peerKeys.has(x.name)||!seen.has([q.actor,turn,x.name].join('/'))));
    const response=!pending&&!duel&&passiveChoice(g,p,q);
    const take=pending;
    pending=undefined;
    let charge,chargedBy=q.actor;
    if(take){
      assert(!duel);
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
      const {price,target}=selected.step;
      spent.add(target);paid.set(id,spent);
      result.prices.push({seed,turn,revision:g.revision,key:take.key,price,target});
      if(take.compare?.settle==='payment'){
        duel={plan:take,actor:q.actor,target,turn};
        assert(!g.turn.flags.includes(take.key));
      }else charge=take;
    }else if(duel){
      // These programs debit their quota after both cards are committed.
      // No command can withdraw or read the opponent's unsubmitted card.
      const {plan,actor,target,first}=duel;
      assert.equal(turn,duel.turn);
      assert(!g.turn.flags.includes(plan.key));
      assert.equal(q.actor,first===undefined?actor:target);
      assert.equal(q.kind,'pick');
      assert.equal(a.type,'choose');
      const step=q.options[a.index].steps[0];
      assert(step.kind==='challenge'&&step.id===plan.id&&step.actor===actor&&step.target===target);
      assert(p.hand.includes(step.card));
      if(first===undefined){
        assert.equal(step.stage,'owner');
        duel.first=step.card;
      }else{
        assert.equal(step.stage,'peer');
        assert.equal(step.first,first);
        assert(g.players[actor].hand.includes(first));
        assert.notEqual(first,step.card);
        if(!result.duels.some(x=>x.key===plan.key))match=cold(match);
        charge=plan;chargedBy=actor;
        result.duels.push({seed,turn,revision:g.revision,key:plan.key,actor,target,cards:[first,step.card]});
        duel=undefined;
      }
    }else if(response){
      a=view.actions.find(x=>x.type==='choose'&&x.index===response.index);
      assert(a);
      if(!witnessed.has(response.a.key))match=cold(match);
    }else if(recruit&&q.kind==='assist'&&g.players[q.request.actor].general.versionKey===recruit.versionKey){
      a=view.actions.find(x=>x.type==='respond')??a;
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
    if(response){
      const {a:plan,zone}=response;
      const notices=match.state.events.filter(e=>e.seq>g.sequence&&e.type==='skill'&&e.actor===q.actor&&
        e.origin?.versionKey===key&&e.origin.sourceId==='printed'&&e.origin.skillId===plan.key.slice(key.length+1));
      assert(notices.length&&notices.every(e=>e.name===(plan.announce??plan.title)),'Wrong printed source '+plan.key);
      const hit=zone==='event'?g.events.findLast(e=>e.type==='damage'&&e.actor===q.actor):undefined;
      if(zone==='event')assert(hit?.amount>0);
      result.responses.push({seed,revision:g.revision,key:plan.key,zone,...hit?{hit:hit.seq,amount:hit.amount}:{}});
    }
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
    if(charge?.compare?.settle==='payment'){
      const {actor,target,cards}=result.duels.at(-1);
      const reveals=match.state.events.filter(e=>e.seq>g.sequence&&e.type==='reveal').slice(0,2);
      assert.deepEqual(reveals.map(e=>[e.actor,e.card]),[[actor,cards[0]],[target,cards[1]]]);
      assert(match.state.events.some(e=>e.seq>g.sequence&&e.type==='skill'&&e.actor===actor&&
        e.origin?.versionKey===charge.versionKey&&e.origin?.skillId===charge.skillId));
    }
    if(charge&&g.turn.number===match.state.turn.number&&match.state.turn.phase==='play'&&match.state.result===null){
      const last=result.prices.at(-1);
      const flag=charge.frequency==='play'?charge.key:charge.key+'-'+last.target;
      assert(match.state.turn.flags.includes(flag));
      result.limits.spent++;
      if(charge.frequency==='play'&&match.state.prompt?.kind==='play'&&match.state.prompt.actor===chargedBy){
        const actions=perspective(match.state,chargedBy).actions;
        assert(!actions.some(x=>x.type==='activate'&&x.name===charge.key));
        const forbidden=command({at:next.revision,actor:next.actor,type:'activate',name:charge.key});
        assert.throws(()=>authorize(next,forbidden),/rejected card or skill/);
        if(!negative.some(t=>t.label===charge.key+'/quota'))repeat=forbidden;
        result.limits.playDenied++;
      }
    }
    trace.moves.push({action:input,next});
    witnessed.record(g,a,match.state,trace);
    if(g.draft&&!match.state.draft){
      assert.deepEqual(match.state.players.map(x=>x.general.versionKey).sort(),[...keys].sort());
      match=cold(match);
    }
  }
  checkState(match.state);
  assert(!duel&&!pending);
  assert(match.state.result,'Unfinished trial');
  match=cold(match);
  logs.push(JSON.stringify(trace));
  result.steps+=trace.moves.length;
  const seats=match.state.players.map(p=>p.general.versionKey);
  assert.deepEqual([...seats].sort(),[...keys].sort());
  const traceSha256=createHash('sha256').update(logs.at(-1)).digest('hex');
  result.games.push({seed,keys,seats,steps:trace.moves.length,commands:result.commands-begin,traceSha256,
    sha256:createHash('sha256').update(encode(match)).digest('hex')});
}

// Keep these interaction witnesses independent of additions to the input list.
// These are ordinary, fully played scenarios with choices from the public API.
const versions=pages=>pages.map(n=>'msgs-'+n+'-classic');
const swaps=versions([1178,1166,351,1536,1416]);
if(swaps.every(key=>names.has(key))){
  play(swaps,102,true);
  const own=result.responses.filter(r=>r.seed===102&&r.key.startsWith(swaps[0]+'/'));
  assert(own.some(r=>r.zone==='hand')&&own.some(r=>r.zone==='equipment'));
  assert(own.some(r=>r.amount>1&&own.filter(t=>t.hit===r.hit).length===r.amount));
}
const limits=versions([1058,1065,351,1536,458]);
if(limits.slice(0,4).every(key=>names.has(key))){
  play(limits,302,true);
  assert(result.limits.playDenied>0&&result.limits.separateTargets>0);
}
// Put rules with identical captions but different budgets at the same table.
for(const c of checks){
  const active=c.compiled.flatMap(x=>x.executables).filter(p=>p.timing==='play');
  const peers=peersOf(active);
  const keys=[...new Set([c.versionKey,...peers.map(a=>a.versionKey),...names,...poolKeys])].slice(0,5);
  const missing=()=>peers.some(p=>!result.games.some(g=>g.keys.includes(c.versionKey)&&
    g.keys.includes(p.versionKey)&&result.prices.some(x=>x.seed===g.seed&&x.key===p.key)))||
    (peers.some(p=>p.frequency==='target')&&(!result.limits.separateTargets||!result.limits.playDenied))||active.some(p=>!result.activations.some(x=>x.key===p.key)||
    !c.installed&&!witnessed.has(p.key)||p.compare?.settle==='payment'&&!result.duels.some(x=>x.key===p.key)||
    p.prices?.some((_,i)=>!result.prices.some(x=>x.key===p.key&&x.price===i)));
  if(!result.games.some(g=>g.keys.includes(c.versionKey)))play(keys,1101+result.games.length,true);
  for(let i=0;i<24&&missing();i++)play(keys,2301+result.games.length,true);
  assert(!missing(),'Missing real activation or price '+c.versionKey);
}
// Supply an actual source of judgments and damage for newly admitted
// respondents. Check the prompt, the printed attribution and the commitment.
for(const c of checks.filter(c=>!c.installed)){
  const passives=published.filter(a=>a.versionKey===c.versionKey&&['injured','retrial'].includes(a.point));
  if(!passives.length)continue;
  const keys=[...new Set([c.versionKey,'msgs-2027-classic','msgs-1166-classic','msgs-2047-classic',
    ...additions,...poolKeys])].slice(0,5);
  const covered=()=>passives.every(a=>witnessed.has(a.key));
  for(let i=0;i<12&&!covered();i++)play(keys,4901+result.games.length,true);
  assert(covered(),'Missing actual printed response from '+c.versionKey);
}
// Exercise unannounced recruitment queries with legal helpers. The seed
// range is separate so a one-group trial uses the same first opportunity.
for(const [index,a] of published.filter(p=>p.point==='recruit').entries()){
  const helpers=verified.heroes.filter(h=>h.profile.faction===a.value).map(h=>h.versionKey);
  const keys=[...new Set([a.versionKey,...helpers,...poolKeys])].slice(0,5);
  for(let i=0;i<12&&!witnessed.has(a.key);i++)play(keys,6103+12*index+i,true,a);
}
assert(result.games.length>0);
result.witnesses=witnessed.finish(result.games);
result.negative=negative.length;
writeFileSync('accepted.ndjson',logs.join('\n')+'\n');
writeFileSync('rejected.ndjson',negative.map(n=>JSON.stringify(n)+'\n').join(''));
writeFileSync('play.json',JSON.stringify(result,null,2)+'\n');
console.log('STAGED_IDENTITY '+JSON.stringify({games:result.games.length,steps:result.steps,cold:result.cold,
  wrongSource:result.forged,negative:result.negative,activations:result.activations.length,prices:result.prices.length}));
