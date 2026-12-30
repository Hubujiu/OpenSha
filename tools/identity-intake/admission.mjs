// Compare a staged, compiled catalog with the live receipt and the original
// source pins. Never load the staged TypeScript in this process.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync,openSync,readFileSync,readSync} from 'node:fs';
import {delimiter,isAbsolute} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {singleLedgers} from '../../engine/skill-dsl/channels.ts';
import {ruleIdentity} from '../../content/identity-profiles.ts';
import {atomicCapabilities} from '../../engine/atomic/registry.ts';
import {candidatePrograms,digest} from '../skill-materials/programs.mjs';
import {challengeOperations,eventOperations,packOperations} from '../ability-inventory/instructions.mjs';
import {physicalFrame,reportedReceipt} from './receipts.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url),'utf8'));
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function fields(value,keys){
  assert.deepEqual(Object.keys(value).sort(),keys.split(' ').sort(),'Unexpected catalog fields');
}

function program(a){
  return {id:a.id,owner:a.versionKey??'',key:a.key??'',skillId:a.skillId??'',point:a.point??a.timing??'',
    boundSkill:a.bindTo?.skill?.name??'',boundGeneral:a.bindTo?.general?.name??'',body:canonical(a)};
}

function hero(versionKey,profile,skills){
  const {skills:printed,versionKey:profileKey,revision,...persona}=profile;
  return {versionKey,profileKey,name:persona.name,profile:canonical(persona),printed,skills};
}

function edition(e){
  fields(e,'versionKey profile skills');
  const {versionKey,profile,skills}=e;
  if(Object.hasOwn(profile,'revision'))assert(Number.isSafeInteger(profile.revision),'Invalid explicit revision');
  const rows=skills.map(s=>{
    fields(s,'key reference programs');
    fields(s.reference,'material mode generalPageId generalRevision skillPageId skillRevision types ruleFingerprint');
    for(const p of s.programs)fields(p,'kind executable capabilities');
    return {key:s.key,reference:s.reference,rules:s.programs.map(p=>program(p.executable))};
  });
  return {hero:hero(versionKey,profile,rows),revision:profile.revision??null,
    formats:skills.map(s=>s.programs.map(p=>p.kind)),capabilities:skills.flatMap(s=>s.programs.map(p=>p.capabilities))};
}

function review(c){
  const {versionKey,profile,revision,mode,evidence,compiled,sourceDigest,heroDigest}=c;
  assert.equal(evidence.length,compiled.length,'Cannot pair submitted slots with source receipts');
  assert(!Object.hasOwn(profile,'revision'),'Plan profiles use their separately reviewed revision');
  const declared=Object.hasOwn(profile,'versionKey');
  const slots=compiled.map(({key,executables},i)=>{
    const {materialId,mode,generalPageId,generalRevision,skillPageId,skillRevision,types,ruleFingerprint}=evidence[i].material;
    const reference={material:materialId,mode,generalPageId,generalRevision,skillPageId,skillRevision,types,ruleFingerprint};
    return {key,reference,rules:executables.map(program)};
  });
  const sources=evidence.map(e=>{
    const {versionKey,skillId,ordinal,derived}=e.material;
    return {versionKey,skillId,ordinal,derived,profileSha256:e.profileSha256,skillSha256:e.skillSha256,receipt:digest([e])};
  });
  return {hero:hero(versionKey,{versionKey,...profile},slots),declared,revision,mode,sources,sourceDigest,heroDigest};
}

// Inspect the reviewed trees, independently of the catalog compiler's
// capability declarations. Lean maps the operations to the atomic registry.
function operations(kind,rule){
  if(kind==='challenge')return [...challengeOperations(rule)];
  if(kind==='event')return [...eventOperations(rule)];
  if(kind==='query')return [rule.point];
  if(kind==='library')return [...packOperations(rule)].map(name=>
    name==='mark'&&rule.markScope==='match'?'retainMark':name);
  if(kind==='action'){
    const names=new Set(['confirmAction']);
    if(rule.cards.max)names.add('selectCards');
    if(rule.targets.count)names.add('selectTargets');
    if(rule.cards.pay!=='none')names.add(({give:'giftCards',store:'store',discard:'payCards'})[rule.cards.pay]);
    const inspect=body=>{
      for(const [op,,children] of body){
        names.add(op);
        if(op==='differentSuit'||op==='progress')inspect(children);
      }
    };
    inspect(rule.body);
    return [...names];
  }
  // Other families can only be checked against the immutable old prefix.
  return [];
}

// Reconstruct full groups from individually pinned source programs and the
// preserved assignment table. The order in program-reviews.json is *not*
// the printed slot order. Do not infer permits from the submitted checks.
function permits(){
  const generals=read('generals'),skills=read('skills');
  const records=candidatePrograms({generals,skills},read('evidence'));
  const byPage=new Map([...records.values()].map(r=>[r.source.source.pageId,r]));
  const result=[];
  for(const [versionKey,revision,mode,printed] of read('legacy-versions')){
    if(mode!=='经典'||!printed.length)continue;
    const rows=printed.map(([page])=>byPage.get(page));
    if(!rows.every((r,i)=>r&&r.versionKey===versionKey&&r.source.version===mode&&
        r.source.generalSource.revisionId===revision&&r.source.ordinal===String(i+1)&&
        r.source.name===printed[i][1]&&printed[i][2]==='技能'))continue;
    const {source,hp,gender,faction,identity}=rows[0];
    const profile={skills:rows.map(r=>r.key),name:source.generalName,hp,gender,faction,
      ...identity==='legacy'?{}:{versionKey}};
    const evidence=rows.map(r=>r.evidence);
    const raw=rows.map(r=>({key:r.key,source:{url:r.source.generalSource.revisionUrl,revision,scope:'general-page'},
      programs:r.chain}));
    const compiled=rows.map(r=>({key:r.key,executables:r.executable}));
    const row=review({versionKey,profile,revision,mode,evidence,compiled,
      sourceDigest:digest(evidence),heroDigest:digest({versionKey,profile,skills:raw})});
    const inspected=rows.flatMap(r=>r.executable.map((a,i)=>operations(r.kinds[i],a)));
    result.push({review:row,formats:rows.map(r=>r.kinds),operations:inspected});
  }
  return result;
}

const command=c=>({stamp:c.stamp,actor:c.actor,body:canonical(c)});

// Old editions still emit their printed rule names. New editions always
// emit qualified identities. The trial uses exactly five candidates, one
// per seat. Unpicked seats must stay blank during the five draft commands.
const aliases=new Map(productionCatalog.heroes.map(h=>[h.versionKey,ruleIdentity(h.profile)]));
function checkSeats(game,{initial,moves}){
  assert(game,'Unreported replay');
  assert.equal(moves.length,game.steps,'Wrong per-game move count');
  const expected=game.seats.map(key=>aliases.get(key)??key);
  const seated=Array(5).fill('');
  assert.deepEqual(initial.pool,expected.map(key=>[key]),'Mismatched opening candidates');
  assert.deepEqual(initial.people.map(p=>p.general),seated,'Preselected opening seat');
  for(const [i,{action,next}] of moves.entries()){
    if(i<5){
      assert.equal(seated[action.actor],'','Repeated draft seat');
      assert.equal(action.choice,0,'Unexpected draft choice');
      seated[action.actor]=expected[action.actor];
    }
    assert.equal(next.revision,i+1,'Wrong accepted revision');
    assert.deepEqual(next.people.map(p=>p.general),seated,'Mismatched replay seats');
  }
  assert.deepEqual(seated,expected,'Incomplete draft');
}

// Hash every line, retaining the bytes of at most one trace at a time.
// No private moves enter the report.
function framesFrom(path,witnesses,games){
  const lineDigests=[],frames=[];
  if(path===undefined&&!witnesses.length)return {lineDigests,frames};
  assert(typeof path==='string'&&isAbsolute(path),'Expected the absolute accepted.ndjson path');
  const fd=openSync(path,'r'),buffer=Buffer.alloc(128*1024);
  try{
    let bytes=0,pieces=[],hash=createHash('sha256');
    function consume(chunk,last){
      const trace=lineDigests.length+1;
      hash.update(chunk);
      bytes+=chunk.length;
      pieces.push(Buffer.from(chunk));
      if(!last)return;
      assert(bytes,'Empty replay line');
      lineDigests.push(hash.digest('hex'));
      const entry=JSON.parse(Buffer.concat(pieces).toString('utf8'));
      checkSeats(games[trace-1],entry);
      for(const w of witnesses){
        if(w.trace!==trace)continue;
        const move=entry.moves[w.revision];
        if(!move||w.revision<5)continue;
        frames.push({trace,index:w.revision,nextRevision:move.next.revision,
          people:move.next.people.map(p=>p.general),command:command(move.action),
          physical:physicalFrame(entry.moves,w.revision)});
      }
      bytes=0;
      pieces=[];
      hash=createHash('sha256');
    }
    for(let size;(size=readSync(fd,buffer,0,buffer.length,null))>0;){
      const part=buffer.subarray(0,size);
      let start=0;
      for(let i=part.indexOf(10);i>=0;i=part.indexOf(10,start)){
        consume(part.subarray(start,i),true);
        start=i+1;
      }
      consume(part.subarray(start),false);
    }
    if(bytes)consume(Buffer.alloc(0),true);
  }finally{closeSync(fd);}
  assert.equal(lineDigests.length,games.length,'Missing accepted replay');
  return {lineDigests,frames};
}

function request(plan,programs,observed,accepted){
  const {schema,scope,source,baseline,additions,checks}=plan;
  const claims=checks.map(c=>({review:review(c),installed:c.installed}));
  const staged=programs.map(edition);
  const {versions,initial,games,steps,negative,cold,commands,forged,lean}=observed;
  assert(Array.isArray(observed.witnesses),'Missing slot evidence');
  const witnesses=observed.witnesses.map(w=>({versionKey:w.versionKey,key:w.key,program:w.program,
    point:w.point,seed:w.seed,trace:w.trace,revision:w.revision,actor:w.actor,command:command(w.command),
    sha256:w.sha256,receipt:reportedReceipt(w)}));
  const traces=framesFrom(accepted,witnesses,games);
  const atoms=atomicCapabilities.map(({operation,id})=>({operation,id})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return {production:productionCatalog.heroes.map(edition),permits:permits(),atoms,
    schema,scope,source,digest:digest(checks),baseline,claims,additions,staged,
    observed:{source:observed.source,versions,initial,games,steps,negative,cold,commands,forged,lean,witnesses,...traces}};
}

function lake(args,input){
  const env={...process.env};
  if(env.LEAN_BIN)env.PATH=env.LEAN_BIN+delimiter+env.PATH;
  const command=process.platform==='win32'?'lake.exe':'lake';
  const result=spawnSync(command,args,{cwd:fileURLToPath(new URL('../../formal/',import.meta.url)),
    env,input,encoding:'utf8',windowsHide:true,timeout:180000,maxBuffer:32*1024*1024});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('Identity admission checker failed ('+(result.signal??result.status)+')\n'+
    (result.stderr??'').slice(-1800)+(result.stdout??'').slice(-1800));
  return result.stdout;
}

// Exercise the decoder and checker together. These edits are downstream
// of the host's compiler and cannot be rejected by its assertion helpers.
function controls(request){
  const cases=[];
  const reject=(label,stage,key,edit)=>{
    // Send only the changed top-level field, relative to the original.
    const input={[key]:structuredClone(request[key])};
    edit(input);
    assert(!isDeepStrictEqual(request[key],input[key]),'Ineffective admission control '+label);
    cases.push({label,stage,input});
  };
  const first=q=>q.claims[0].review;
  const hero=q=>q.staged[0].hero;
  const slot=q=>hero(q).skills[0];
  const rule=q=>slot(q).rules[0];
  reject('foreign scope','plan','scope',q=>q.scope='installed-identity-pool');
  reject('detached games','plan','observed',q=>q.observed.source+='x');
  reject('forged baseline','plan','baseline',q=>q.baseline.pop());
  reject('forged installed status','plan','claims',q=>q.claims[0].installed=!q.claims[0].installed);
  reject('duplicated group','plan','claims',q=>q.claims.push(q.claims[0]));
  reject('foreign source mode','plan','claims',q=>first(q).mode='国战');
  reject('stale owner revision','plan','claims',q=>first(q).revision++);
  reject('removed source','plan','claims',q=>first(q).sources.pop());
  reject('derived skill','plan','claims',q=>first(q).sources[0].derived=true);
  reject('unreviewed program','plan','claims',q=>first(q).hero.skills[0].rules[0].id++);
  reject('lost slot','catalog','staged',q=>hero(q).skills.pop());
  reject('foreign printed key','catalog','staged',q=>hero(q).printed[0]+='/other');
  reject('wrong reference owner','catalog','staged',q=>slot(q).reference.generalPageId++);
  reject('duplicated rule ID','catalog','staged',q=>rule(q).id=q.staged[1].hero.skills[0].rules[0].id);
  reject('wrong program owner','catalog','staged',q=>rule(q).owner='foreign');
  reject('display name in place of a skill','catalog','staged',q=>{
    const {hero}=q.staged.find(e=>e.hero.skills.some(s=>s.rules.some(p=>p.boundSkill)));
    const p=hero.skills.flatMap(s=>s.rules).find(p=>p.boundSkill);
    p.boundSkill='';p.boundGeneral=hero.name;
  });
  reject('unregistered capability','catalog','staged',q=>q.staged[0].capabilities[0]=['unregistered']);
  for(const id of singleLedgers)reject('overlapping ledger '+id,'catalog','staged',q=>{
    const programs=q.staged.flatMap(e=>e.capabilities);
    assert.equal(programs.filter(ids=>ids.includes(id)).length,1);
    programs.find(ids=>!ids.includes(id)).push(id);
  });
  reject('changed old body','build','staged',q=>rule(q).body+='x');
  reject('missing edition','build','staged',q=>q.staged.pop());
  reject('reordered catalog','build','staged',q=>[q.staged[0],q.staged[1]]=[q.staged[1],q.staged[0]]);
  if(request.additions.length){
    reject('undeclared addition','plan','additions',q=>q.additions.pop());
    reject('lost new revision','build','staged',q=>q.staged.at(-1).revision=null);
    reject('unearned registered capability','build','staged',q=>{
      const row=q.staged.at(-1).capabilities;
      row[0]=[request.atoms.find(a=>!row[0].includes(a.id)&&!singleLedgers.includes(a.id)).id];
    });
    reject('foreign new format','build','staged',q=>q.staged.at(-1).formats[0][0]='history');
  }
  if(request.additions.length>1)reject('shuffled additions','build','staged',q=>{
    const i=request.production.length;
    [q.staged[i],q.staged[i+1]]=[q.staged[i+1],q.staged[i]];
  });
  reject('duplicated seat','games','observed',q=>q.observed.games[0].keys[0]=q.observed.games[0].keys[1]);
  reject('version never tested','games','observed',q=>{
    const target=first(request).hero.versionKey;
    for(const game of q.observed.games){
      const i=game.keys.indexOf(target);
      if(i>=0){
        game.keys[i]=request.baseline.find(k=>!game.keys.includes(k));
        game.seats[game.seats.indexOf(target)]=game.keys[i];
      }
    }
  });
  reject('stale steps','games','observed',q=>q.observed.games[0].steps++);
  reject('missing accepted replay','games','observed',q=>q.observed.lean.games--);
  reject('forged rejection tally','games','observed',q=>q.observed.lean.rejected++);
  if(request.observed.witnesses.length){
    const witness=edit=>q=>edit(q.observed.witnesses[0]);
    reject('missing skill witness','games','observed',q=>q.observed.witnesses.pop());
    reject('reused skill witness','games','observed',q=>q.observed.witnesses.push(q.observed.witnesses[0]));
    reject('foreign skill witness','games','observed',witness(w=>w.key+='/other'));
    reject('wrong skill owner','games','observed',witness(w=>w.versionKey+='9'));
    reject('foreign rule witness','games','observed',witness(w=>w.program=0));
    reject('wrong event point','games','observed',witness(w=>w.point='foreign'));
    reject('foreign seed','games','observed',witness(w=>w.seed++));
    reject('zero trace number','games','observed',witness(w=>w.trace=0));
    reject('stale witness revision','games','observed',witness(w=>w.revision++));
    reject('wrong witness seat','games','observed',witness(w=>w.actor=(w.actor+1)%5));
    reject('altered witness command','games','observed',witness(w=>w.command.body+='x'));
    reject('different save','games','observed',witness(w=>w.sha256+='x'));
    reject('different accepted trace','games','observed',q=>q.observed.lineDigests[0]+='x');
    reject('out-of-order move','games','observed',q=>q.observed.frames[0].nextRevision++);
    for(const [i,w] of request.observed.witnesses.entries()){
      const [kind]=Object.keys(w.receipt.outcome);
      const change=(label,edit)=>reject(label+' '+w.key,'games','observed',q=>{
        const r=q.observed.witnesses[i].receipt;
        edit(r.outcome[kind],r);
      });
      // Leave the command and the line digest intact. These claims have
      // to fail by comparison with the independently extracted transition.
      change('wrong branch',(_,r)=>r.branch+='-other');
      change('wrong recipient',o=>{
        const k=kind==='recruit'?'helper':'target';
        if(kind==='retrial')o.zone=o.zone==='hand'?'equipment':'hand';
        else o[k]=(o[k]+1)%5;
      });
      change('wrong payment',o=>{
        if(kind==='health')o.hp++;
        else if(kind==='retrial')[o.old,o.card]=[o.card,o.old];
        else if(kind==='equipment')o.card=(o.card+1)%162;
        else if(kind==='contest')o.cards.reverse();
        else o.cards[0]=(o.cards[0]+1)%162;
      });
      if(kind==='injured'){
        change('wrong injury',o=>o.amount++);
        change('premature effect',(o,r)=>o.effect=r.event);
        if(w.receipt.outcome.injured.cards.length>1)change('short draw',o=>o.cards.pop());
      }else if(kind==='recruit')change('wrong demand',o=>o.need='slash');
      else if(kind==='equipment'||kind==='health')change('wrong price',o=>o.price++);
      const frame=(label,edit)=>reject(label+' '+w.key,'games','observed',q=>{
        const f=q.observed.frames.find(f=>f.trace===w.trace&&f.index===w.revision);
        edit(f.physical);
      });
      frame('no physical commitment',f=>{
        if(kind==='health')f.people[w.actor].changes=[];
        else f.transfers=[];
      });
      if(w.point==='play'||w.point==='recruit')frame('detached activation',f=>f.recent.at(kind==='contest'?2:0).name+='-other');
      if(kind==='retrial')frame('wrong swap order',f=>[f.transfers[0],f.transfers[1]]=[f.transfers[1],f.transfers[0]]);
      if(kind==='recruit')frame('wrong caller',f=>f.aidedTarget=(w.actor+1)%5);
    }
  }
  return cases;
}

export function verifyAdmission(plan,programs,verification,accepted){
  const base=request(plan,programs,verification,accepted);
  const tests=controls(base);
  const lines=[base,...tests.map(t=>t.input)].map(q=>JSON.stringify(q));
  lake(['build','OpenSha.IdentityAdmission']);
  const output=lake(['env','lean','-DautoImplicit=false','-DwarningAsError=true','--run','IdentityAdmissionChecks.lean'],
    lines.join('\n')+'\n').trim().split(/\r?\n/).map(s=>JSON.parse(s));
  assert.equal(output.length,lines.length,'Incomplete admission run');
  const slots=programs.flatMap(h=>h.skills);
  const expected={schema:1,baseline:productionCatalog.heroes.length,requested:plan.checks.length,
    additions:plan.additions.length,installed:programs.length,initial:slots.length,
    rules:slots.flatMap(s=>s.programs).length,games:verification.games.length,steps:verification.steps,
    rejected:verification.negative,witnesses:verification.witnesses.length};
  assert.deepEqual(output[0],expected,'Lean rejected the isolated identity build');
  for(const [i,t] of tests.entries())assert.equal(output[i+1],t.stage,'Wrong admission result for '+t.label);
  return {...output[0],negativeControls:tests.length};
}
