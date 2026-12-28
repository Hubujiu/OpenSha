// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

export const sha256=b=>createHash('sha256').update(b).digest('hex');
const H=x=>sha256(Buffer.from(JSON.stringify(x)));
const eq=(a,b)=>assert.deepEqual(a,b);
const ck64=x=>assert.match(x,/^[a-f0-9]{64}$/),ck40=x=>assert.match(x,/^[a-f0-9]{40}$/);
const pos=x=>assert.ok(Number.isSafeInteger(x)&&x>0), int=x=>{assert.match(x,/^[0-9]+$/);const n=Number(x);assert.ok(Number.isSafeInteger(n));return n;};
const sort=(a,b)=>a<b?-1:a>b?1:0;
const keys=(o,k)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));eq(Object.keys(o).sort(),k.split(' ').sort());};
const REF='8bacf20aa4be118c50b573678a53b12bf7e34280',TREE='295b698d6407be077fbb1d3b25c6d5237e4f1490';
const SOURCE={commit:REF,tree:TREE};
const ROOTS=new Set(['player','trigger','event','game','get','lib','_status','ui','ai']);
const SYN=new Set(['named-root','named-parameter','const-alias']);
const UNKNOWN=new Set(['dynamic-member','derived-receiver','unknown-receiver']);
const ACCESS=new Set(['alias','call','control','delete','read','read-write','write']);
const CATEGORIES=new Set(['control-candidate','control-write','presentation-candidate','query-candidate','state-read','state-write','unknown','write-candidate']);
const DEFS=['key','qualified','parent','pack','core','path','blob','definitionLine','propertySha256'];
const OCC=[...DEFS,'role','api','root','access','category','qualification','line','column','endLine','endColumn','extra'];
const GROUPS=['key','qualified','role','api','access','qualification','category','occurrences'];
const AGG=['api','root','access','qualification','category','occurrences','skills','roles','examples'];
export const inputs={
 registry:'registry.json',closure:'closure.json',definitions:'definitions.csv',occurrences:'occurrences.csv',roleGroups:'skill-role-api.csv',aggregation:'api-aggregation.csv',sourceIssues:'source-issues.json',matrixSummary:'summary.json',atomicObserved:'atomic-observed-summary.json',queryObserved:'query-observed-summary.json'
};
// Strict canonical CSV parser: all fields quoted, escaped double quotes, LF records,
// embedded newline allowed only in quoted field, and exact header. Never eval source.
export function* csvRows(bytes,header){
 const s=bytes.toString('utf8');let i=0,seenHeader=false;
 while(i<s.length){
   const r=[];
   for(;;){
     assert.equal(s[i++],'"','expected quoted field');let field='',start=i;
     while(true){const z=s.indexOf('"',start);assert.ok(z>=0,'unterminated field');field+=s.slice(start,z);if(s[z+1]==='"'){field+='"';start=z+2;continue;}i=z+1;break;}
     r.push(field);
     if(s[i]==='\n'){i++;break;}assert.equal(s[i++],',','record separator');
   }
   if(!seenHeader){eq(r,header);seenHeader=true;continue;}
   eq(r.length,header.length);yield Object.fromEntries(header.map((h,j)=>[h,r[j]]));
 }
 assert.ok(seenHeader,'missing CSV header');
}
const readJson=b=>JSON.parse(b.toString('utf8'));
const sourceIdentity=n=>({key:n.key,qualified:n.qualified,parent:n.parent??'',pack:n.pack,core:String(n.core),path:n.source.path,blob:n.source.blob,definitionLine:String(n.source.line),propertySha256:n.source.propertySha256});
const groupTuple=r=>[r.key,r.role,r.api,r.access,r.qualification,r.category];
const globalTuple=r=>[r.api,r.access,r.qualification,r.category];
const inc=(o,k,n=1)=>o[k]=(o[k]??0)+n;
const qualified=r=>ROOTS.has(r.root)&&SYN.has(r.qualification)&&r.access!=='control';
const groupUnknown=r=>UNKNOWN.has(r.qualification)||r.category==='unknown'||r.role==='<dynamic-role>';
function verifiedSource(o){eq(o.commit,REF);eq(o.tree,TREE);}
function validateManifest(raw,pin,files){
 ck64(pin);eq(sha256(raw),pin);const m=readJson(raw);
 keys(m,'schema source matrix pins atomic media applicationReviews query');eq(m.schema,'opensha/noname-api-coverage-review/1');eq(m.source,SOURCE);
 eq(Object.keys(m.pins).sort(),Object.keys(inputs).sort());eq(Object.keys(files).sort(),Object.keys(inputs).sort());
 for(const k of Object.keys(inputs)){ck64(m.pins[k]);eq(sha256(files[k]),m.pins[k],k+' immutable input digest');}
 keys(m.matrix,'candidate tree run job artifactId artifactSha256');ck40(m.matrix.candidate);ck40(m.matrix.tree);ck64(m.matrix.artifactSha256);[m.matrix.run,m.matrix.job,m.matrix.artifactId].forEach(pos);
 return m;
}
function atomicProof(m,raw){
 const e=m.atomic;keys(e,'candidate tree run job artifactId artifactSha256 native typedDomain candidates actualExactOccurrences actualWholeSkillComparisons');
 ck40(e.candidate);ck40(e.tree);ck64(e.artifactSha256);[e.run,e.job,e.artifactId].forEach(pos);
 eq(e.typedDomain,{schema:'opensha/noname-atomic-operation/1',sourceActors:['owner','eventTarget'],testedLiteralAmounts:[1,2]});
 eq(e.candidates,[{api:'player.draw',method:'draw',sourceEvidence:'actual-event-proposal-only'},{api:'player.loseHp',method:'loseHp',sourceEvidence:'ordinary-synthetic-content-and-boundary-only'}]);eq(e.actualExactOccurrences,0);eq(e.actualWholeSkillComparisons,0);
 const a=readJson(raw);eq(a.schema,'opensha/noname-atomic-native-receipt/1');verifiedSource(a.source);eq(a.native,e.native);ck40(e.native.commit);ck40(e.native.tree);
 eq(a.source.files,{player:{path:'apps/core/noname/library/element/player.js',blob:'4351b4824b6c4b7128d1009d9c981271734c78fe'},content:{path:'apps/core/noname/library/element/content.ts',blob:'b8bbd780a0085f8d6a9ae54787bf9583e8633bc0'}});
 eq(a.methods.map(t=>[t.name,t.file,t.from,t.to]),[['draw','player',7894,7950],['loseHp','player',9142,9156],['loseHpContent','content',12284,12308],['changeHpContent','content',12348,12397]]);a.methods.forEach(t=>ck64(t.sha256));
 eq(a.methods.map(t=>t.sha256),['c576e041d95409a9a48caa0cde32edfe0b4d5fef8b857eafeef5ff070774c8d6','31d073f3c7812ef29abe24307ee0c3b8f324e6841b48663dc652b03a78a22463','651834a0b4bfdebd2312d544468ede5fd42e2c11a1ffaff9b8617f81b2290243','6842374e09c03eda14444ddcd2a558374af3b2a4ff37c927e5d6d30d570ca620']);
 for(const n of [1,2]){const p=a.proposals.find(x=>x.n===n);assert.ok(p);eq(p.draw.num,n);eq(p.lose.num,n);eq(p.before-p.after,n);eq(p.shieldBefore,p.shieldAfter);}
 eq(a.rows.map(x=>x.amount),[1,2]);a.rows.forEach(x=>{pos(x.steps);pos(x.invalid);pos(x.restore);ck64(x.save);ck64(x.trace);});
 eq(a.rows.reduce((s,x)=>s+x.steps,0),6);eq(a.rows.reduce((s,x)=>s+x.invalid,0),24);eq(a.rows.reduce((s,x)=>s+x.restore,0),8);eq(a.unsupportedRejects,13);eq(a.tamper,2);
 eq(a.scope.sourceDraw,'actual event proposal only');eq(a.scope.productionEligible,false);eq(a.scope.sourceCompleteGameplayEqual,false);
 keys(m.media,'voiceRouter presentationCallsNeverExempt');eq(m.media.presentationCallsNeverExempt,true);eq(m.media.voiceRouter.actualExactOccurrences,0);
 return new Set(e.candidates.map(t=>t.api));
}
function queryProof(m,raw){
 const q=m.query;keys(q,'candidate tree run job receipt apis native exactSourceOccurrences');ck40(q.candidate);ck40(q.tree);pos(q.run);pos(q.job);eq(q.exactSourceOccurrences,0);
 keys(q.receipt,'ref path blob');ck40(q.receipt.ref);ck40(q.receipt.blob);
 eq(q.apis,['player.countCards','player.getCards','get.owner','get.position','get.type','get.type2']);
 eq(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),q.receipt.blob);
 const a=readJson(raw);eq(a.schema,'opensha-noname-read-query-receipt/1');eq(a.candidateCommit,q.candidate);eq(a.candidateTree,q.tree);eq(a.actualWorkflow.runId,q.run);eq(a.actualWorkflow.jobId,q.job);eq(a.actualWorkflow.status,'success');eq(a.sourceCommit,REF);
 eq(a.nativeCommit,q.native.commit);eq(a.nativeTree,q.native.tree);eq(a.semantics,q.apis);eq(a.moves,587);eq(a.coldRestores,63);eq(a.matches,4);
 eq(a.productionEligible,false);eq(a.mediaReads,0);eq(a.scopeLimits.fullUpstreamBootstrap,false);eq(a.scopeLimits.formalHeroAcceptance,false);eq(a.scopeLimits.foreignHandUnfilteredCountOnly,true);eq(a.scopeLimits.sourceDOMOrderUnproved,true);eq(a.scopeLimits.rawPhysicalTypeRequiresExactBinding,true);eq(a.scopeLimits.unknownSourceFaceHeld,true);
 return new Set(q.apis);
}
function buildClosureRegistry(reg,closure,registryPin){
 eq(reg.schema,'opensha-noname-registry/1');verifiedSource(reg.upstream);
 eq(closure.schema,'opensha-noname-skill-closure/1');verifiedSource(closure.upstream);eq(closure.registrySha256,registryPin);
 eq(closure.summary.accepted,0);eq(closure.ambient.state,'unknown-runtime-registration');assert.ok(Array.isArray(closure.ambient.globals)&&Array.isArray(closure.ambient.unknown));
 const nodes=new Map(),byId=new Map(),heroes=new Map();
 for(const n of closure.nodes){
   assert.ok(!nodes.has(n.key));ck40(n.source.blob);ck64(n.source.propertySha256);pos(n.source.line);eq(n.key,n.qualified+'@'+n.source.path+':'+n.source.line+':'+n.source.propertySha256);
   nodes.set(n.key,n);if(!byId.has(n.id))byId.set(n.id,[]);byId.get(n.id).push(n.key);
 }
 const bindings=id=>{const a=(byId.get(id)??[]).slice().sort(sort);return {state:a.length===1?'resolved':a.length?'ambiguous':'missing',candidates:a};};
 for(const n of nodes.values()){
   if(n.parent)assert.ok(nodes.has(n.parent));assert.ok(Array.isArray(n.unknown)&&Array.isArray(n.references));
   for(const r of n.references){const x=bindings(r.target);eq(r.state,x.state);eq(r.candidates,x.candidates);}
 }
 const walk=roots=>{const visited=new Set(),todo=roots.slice();while(todo.length){const k=todo.pop();if(visited.has(k))continue;visited.add(k);const n=nodes.get(k);assert.ok(n);for(const r of n.references)todo.push(...r.candidates);}return [...visited].sort(sort);};
 const regBy=new Map(reg.characters.map(h=>[h.canonicalId,h]));eq(regBy.size,reg.characters.length);
 for(const c of closure.characters){
   const h=regBy.get(c.canonicalId);assert.ok(h&&!heroes.has(c.canonicalId));eq(c.profileSource,h.source);eq(c.playability,'unimplemented-not-accepted');eq(h.playability,'unimplemented-not-accepted');
   eq(c.roots,(h.skills??[]).map(id=>({id,...bindings(id)})));eq(c.reachable,walk(c.roots.flatMap(r=>r.candidates)));
   const issues=new Set();if(h.skills===null)issues.add('dynamic-roster-skills');if(h.qualification!=='static-metadata-only')issues.add('roster-qualification-hold');
   for(const r of c.roots)if(r.state!=='resolved')issues.add('root-'+r.state);
   for(const k of c.reachable){const n=nodes.get(k);if(n.core)issues.add('core-specialist');if(n.unknown.length)issues.add('unknown-dynamic-reference');for(const r of n.references)if(r.state!=='resolved')issues.add('dependency-'+r.state);}
   eq(c.issues,[...issues].sort(sort));eq(c.staticState,issues.size?'held':'enumerated-not-proven');
   heroes.set(c.canonicalId,{...c,mode:h.mode,printed:h.skills??null});
 }
 eq(heroes.size,regBy.size);eq(nodes.size,closure.summary.nodes);
 return {nodes,heroes,walk,ambient:closure.ambient};
}
function joinMatrix(files,closure,summary,atomicApis,queryApis){
 const defs=new Map(),groups=new Map(),agg=new Map(),pathCandidates=new Set(),qualPaths=new Set(),callPaths=new Set(),byAccess={},byQual={},byCategory={},byRoot={};
 let occurrenceCount=0,qualifiedCount=0;
 for(const d of csvRows(files.definitions,DEFS)){const n=closure.nodes.get(d.key);assert.ok(n&&!defs.has(d.key),'foreign or duplicate definition');eq(d,sourceIdentity(n));defs.set(d.key,{source:d,groups:[],issues:[]});}
 eq(defs.size,closure.nodes.size);
 const sourceIssues=readJson(files.sourceIssues);eq(sourceIssues.length,summary.sourceIssues);
 for(const s of sourceIssues){if(s.key){const d=defs.get(s.key);assert.ok(d);eq(s.path,d.source.path);d.issues.push(s.kind);}else{const ds=[...defs.values()].filter(d=>d.source.path===s.path);assert.ok(ds.length);for(const d of ds)d.issues.push('file:'+s.kind);}}
 for(const r of csvRows(files.occurrences,OCC)){
   const def=defs.get(r.key);assert.ok(def,'foreign definition occurrence');eq(Object.fromEntries(DEFS.map(k=>[k,r[k]])),def.source);
   assert.ok(r.role&&r.api&&r.root&&ACCESS.has(r.access)&&CATEGORIES.has(r.category));assert.ok(SYN.has(r.qualification)||UNKNOWN.has(r.qualification)||r.qualification==='syntax-only');
   const line=int(r.line),column=int(r.column),endLine=int(r.endLine),endColumn=int(r.endColumn);pos(column);pos(endColumn);assert.ok(line>=Number(r.definitionLine)&&endLine>=line&&(endLine>line||endColumn>=column));
   occurrenceCount++;inc(byAccess,r.access);inc(byQual,r.qualification);inc(byCategory,r.category);
   const syn=qualified(r);if(syn){qualifiedCount++;inc(byRoot,r.root);qualPaths.add(r.api);if(r.access==='call')callPaths.add(r.api);}
   const tuple=groupTuple(r),k=JSON.stringify(tuple);
   let g=groups.get(k);
   if(!g){g={nodeKey:r.key,qualified:r.qualified,role:r.role,api:r.api,access:r.access,qualification:r.qualification,category:r.category,count:0,ranges:[],unknown:groupUnknown(r),atomicCandidateNameOnly:syn&&r.access==='call'&&r.category==='write-candidate'&&atomicApis.has(r.api),queryCandidateNameOnly:syn&&r.access==='call'&&r.category==='query-candidate'&&queryApis.has(r.api)};groups.set(k,g);def.groups.push(k);}
   g.count++;g.ranges.push([line,column,endLine,endColumn,r.root,r.extra]);
   const akey=JSON.stringify(globalTuple(r));let a=agg.get(akey);
   if(!a){a={api:r.api,root:r.root,access:r.access,qualification:r.qualification,category:r.category,count:0,skills:new Set(),roles:new Set(),examples:[]};agg.set(akey,a);}
   a.count++;a.skills.add(r.key);a.roles.add(r.role);
   if(a.examples.length<3)a.examples.push({key:r.key,role:r.role,path:r.path,line,column});
 }
 const groupIds=new Map(),seenGroups=new Set();
 for(const r of csvRows(files.roleGroups,GROUPS)){
   const k=JSON.stringify(groupTuple(r)),g=groups.get(k);assert.ok(g&&!seenGroups.has(k),'missing/duplicate role dependency');eq(g.qualified,r.qualified);eq(g.count,int(r.occurrences));seenGroups.add(k);
   g.occurrenceSetSha256=H(g.ranges);g.groupId=H([k,g.occurrenceSetSha256,g.count]);g.duplicateRangeCount=g.ranges.length-new Set(g.ranges.map(x=>JSON.stringify(x))).size;delete g.ranges;
   assert.ok(!groupIds.has(g.groupId));groupIds.set(g.groupId,g);if(g.atomicCandidateNameOnly||g.queryCandidateNameOnly)pathCandidates.add(g.api);
 }
 eq(seenGroups.size,groups.size);
 const seenAgg=new Set();for(const r of csvRows(files.aggregation,AGG)){
   const k=JSON.stringify(globalTuple(r)),a=agg.get(k);assert.ok(a&&!seenAgg.has(k),'missing/duplicate aggregate');seenAgg.add(k);eq(a.root,r.root);
   eq(a.count,int(r.occurrences));eq(a.skills.size,int(r.skills));eq([...a.roles].sort(sort).join('|'),r.roles);eq(a.examples,JSON.parse(r.examples));
 }
 eq(seenAgg.size,agg.size);
 eq(defs.size,summary.definitions.all);eq(occurrenceCount,summary.occurrences);eq(groups.size,summary.skillRoleRows);eq(agg.size,summary.qualifiedAggregateRows);eq(qualifiedCount,summary.qualifiedSyntacticReferences);eq(qualPaths.size,summary.distinctQualifiedSyntacticAPI);
 eq(byAccess,summary.byAccess);eq(byQual,summary.byQualification);eq(byCategory,summary.byCategory);eq(byRoot,summary.byRoot);
 return {defs,groups,groupIds,stats:{definitionCount:defs.size,sourceIssues:sourceIssues.length,occurrences:occurrenceCount,roleDependencyGroups:groups.size,globalSyntaxGroups:agg.size,qualifiedSyntaxPaths:qualPaths.size,qualifiedCallablePaths:callPaths.size,qualifiedOccurrences:qualifiedCount,narrowNameOnlyCandidatePaths:pathCandidates.size}};
}
// Future application receipt is a structural staging interface. Without an independently
// runnable raw source/native/proof verifier, even a shape-valid reviewed row is HELD.
export function stageApplicationReview(row,group){
 keys(row,'schema groupId source operation sourceBehavior nativeBehavior independentRawReview');eq(row.schema,'opensha/noname-api-application-review/1');eq(row.groupId,group.groupId);
 eq(row.source,{key:group.nodeKey,role:group.role,api:group.api,access:group.access,qualification:group.qualification,category:group.category,occurrenceSetSha256:group.occurrenceSetSha256,count:group.count});
 assert.ok(!group.unknown&&group.atomicCandidateNameOnly,'only current explicit typed operation staging scope');keys(row.operation,'schema api n who');eq(row.operation.schema,'opensha/noname-atomic-operation/1');eq(row.operation.api,group.api);assert.ok([1,2].includes(row.operation.n)&&['owner','eventTarget'].includes(row.operation.who));
 for(const [name,v] of [['actual-source-operation-transition',row.sourceBehavior],['actual-native-operation-transition',row.nativeBehavior]]){keys(v,'kind run job rawTraceSha256 positive negative restored semanticProjectionSha256');eq(v.kind,name);pos(v.run);pos(v.job);ck64(v.rawTraceSha256);ck64(v.semanticProjectionSha256);pos(v.positive);pos(v.negative);pos(v.restored);}
 eq(row.sourceBehavior.semanticProjectionSha256,row.nativeBehavior.semanticProjectionSha256);
 keys(row.independentRawReview,'verifierSha256 receiptSha256 nativeProofSha256');Object.values(row.independentRawReview).forEach(ck64);
 return {groupId:group.groupId,state:'structural-only-hold-until-independent-raw-verifier',verifiedOccurrenceCount:0};
}
export function evaluate(manifest,independentPin,files){
 const m=validateManifest(manifest,independentPin,files),atomic=atomicProof(m,files.atomicObserved),query=queryProof(m,files.queryObserved);
 const reg=readJson(files.registry),c=readJson(files.closure),scope=readJson(files.matrixSummary);eq(scope.schema,'opensha/noname-interface-matrix/1');verifiedSource(scope.upstream);
 const closure=buildClosureRegistry(reg,c,m.pins.registry),joined=joinMatrix(files,closure,scope,atomic,query);
 const {defs,groups,groupIds}=joined;const staging=[],seen=new Set();assert.ok(Array.isArray(m.applicationReviews));
 for(const x of m.applicationReviews){const g=groupIds.get(x.groupId);assert.ok(g&&!seen.has(x.groupId));seen.add(x.groupId);staging.push(stageApplicationReview(x,g));}
 const defRows=new Map();
 for(const [key,d] of defs){
   const source=closure.nodes.get(key);const gs=d.groups.map(k=>groups.get(k));const count=fn=>gs.filter(fn).length;
   defRows.set(key,{key,qualified:source.qualified,groups:gs.map(g=>g.groupId),groupCount:gs.length,occurrences:gs.reduce((n,g)=>n+g.count,0),unknownGroups:count(g=>g.unknown),duplicateRangeGroups:count(g=>g.duplicateRangeCount),candidateNameGroups:count(g=>g.atomicCandidateNameOnly||g.queryCandidateNameOnly),candidateNameOccurrences:gs.filter(g=>g.atomicCandidateNameOnly||g.queryCandidateNameOnly).reduce((n,g)=>n+g.count,0),
     atomicNameGroups:count(g=>g.atomicCandidateNameOnly),queryNameGroups:count(g=>g.queryCandidateNameOnly),otherDependencyGroups:count(g=>!g.atomicCandidateNameOnly&&!g.queryCandidateNameOnly),syntaxControlGroups:count(g=>g.qualification==='syntax-only'),callableGroups:count(g=>g.access==='call'),
     sourceIssueKinds:[...new Set(d.issues)].sort(sort),unresolvedReferences:source.references.filter(r=>r.state!=='resolved').length,dynamicReferences:source.unknown.length,core:source.core,sourceBehaviorProofMissing:true,nativeProofMissing:true,actualCoveredGroups:0,actualAccepted:false});
 }
 // Union by exact definition/group identity; never add repeated occurrence counts as distinct APIs.
 const metrics=ks=>{
   const rows=ks.map(k=>defRows.get(k));const groupIds=new Set(rows.flatMap(d=>d.groups));
   return {definitionCount:rows.length,groups:groupIds.size,occurrences:rows.reduce((s,d)=>s+d.occurrences,0),unknownGroups:rows.reduce((s,d)=>s+d.unknownGroups,0),
    candidateNameGroups:rows.reduce((s,d)=>s+d.candidateNameGroups,0),candidateNameOccurrences:rows.reduce((s,d)=>s+d.candidateNameOccurrences,0),otherDependencyGroups:rows.reduce((s,d)=>s+d.otherDependencyGroups,0),
    sourceIssueDefinitions:rows.filter(d=>d.sourceIssueKinds.length).length,unresolvedReferenceDefinitions:rows.filter(d=>d.unresolvedReferences||d.dynamicReferences).length,coreDefinitions:rows.filter(d=>d.core).length,behaviorProofMissingDefinitions:rows.length};
 };
 const heroRows=[];for(const h of closure.heroes.values()){
   const met=metrics(h.reachable);heroRows.push({canonicalId:h.canonicalId,identity:h.mode.identity,ranked:h.mode.ranked,rootCount:h.roots.length,reachableDefinitionKeys:h.reachable,closureState:h.staticState,closureIssues:h.issues,
      ...met,missingDependencyGroups:met.groups,ambientRegistrationUnproved:true,actualVerifiedGroups:0,programReady:false,wholeHeroAccepted:false});
 }
 const prio=[];for(const d of defRows.values()){
   if(!d.candidateNameGroups)continue;const ks=closure.walk([d.key]);const v=metrics(ks);
   const closed=!v.sourceIssueDefinitions&&!v.unresolvedReferenceDefinitions&&!v.coreDefinitions;const clean=closed&&!v.unknownGroups;
   prio.push({key:d.key,qualified:d.qualified,staticReferenceClosureEnumerated:closed,noUnknownOccurrenceGroup:clean,...v,argumentDomainVerified:false,actualSourceBehaviorVerified:false,nativeSkillProofVerified:false,productionEligible:false});
 }
 prio.sort((a,b)=>Number(b.noUnknownOccurrenceGroup)-Number(a.noUnknownOccurrenceGroup)||Number(b.staticReferenceClosureEnumerated)-Number(a.staticReferenceClosureEnumerated)||a.unknownGroups-b.unknownGroups||a.otherDependencyGroups-b.otherDependencyGroups||sort(a.key,b.key));
 const allGroups=[...groups.values()];
 const summary={...joined.stats,candidatesApiLevel:atomic.size+query.size,atomicGenericSourceProposalOrScalarNativeCandidates:2,narrowReadQueryCandidates:6,
  unknownDependencyGroups:allGroups.filter(g=>g.unknown).length,syntacticAtomicNameCandidateGroups:allGroups.filter(g=>g.atomicCandidateNameOnly).length,syntacticAtomicNameCandidateOccurrences:allGroups.filter(g=>g.atomicCandidateNameOnly).reduce((s,g)=>s+g.count,0),syntacticQueryNameCandidateGroups:allGroups.filter(g=>g.queryCandidateNameOnly).length,syntacticQueryNameCandidateOccurrences:allGroups.filter(g=>g.queryCandidateNameOnly).reduce((s,g)=>s+g.count,0),
  distinctRuntimeSemanticsProven:0,actualSourceOccurrenceBehaviorProofs:0,actualNativeSkillProofs:0,actualCoveredGroups:0,actualWholeSkillAccepted:0,wholeHeroAccepted:0,programReady:0,actualHeroMediaPlayback:0,
  heroes:heroRows.length,closureHeld:heroRows.filter(h=>h.closureState==='held').length,closureEnumeratedNotProven:heroRows.filter(h=>h.closureState!=='held').length,
  potentialDefinitionsWithNarrowApiNames:prio.length,staticReferenceClosureEnumeratedCandidates:prio.filter(x=>x.staticReferenceClosureEnumerated).length,noUnknownOccurrenceGroupCandidates:prio.filter(x=>x.noUnknownOccurrenceGroup).length,
  sourceBehaviorProofMissingDefinitions:defRows.size,ambientRuntimeRegistrationUnproved:true,stagedApplicationReviews:staging.length};
 return {schema:'opensha/noname-api-coverage/1',source:SOURCE,reviewPin:independentPin,summary,
  priority:prio.slice(0,40),heroes:heroRows,definitions:[...defRows.values()],groups:allGroups,stagedApplicationReviews:staging,gate:'HOLD'};
}
if(import.meta.main){
 const [dir,manifestFile,pin,output,flag]=process.argv.slice(2);try{const files=Object.fromEntries(Object.entries(inputs).map(([k,p])=>[k,readFileSync(join(dir,p))]));const r=evaluate(readFileSync(manifestFile),pin,files);if(output&&output!=='-')writeFileSync(output,JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({schema:r.schema,source:r.source,summary:r.summary,priority:r.priority,gate:r.gate},null,2));if(flag==='--require-complete')process.exitCode=2;else if(flag!==undefined)throw Error('unknown argument');}
 catch(e){console.error('API coverage rejected:',e.message);process.exitCode=2;}
}
