// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
export const sha256=raw=>createHash("sha256").update(raw).digest("hex");
export function canonical(v){if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";if(v&&typeof v==="object")return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";return JSON.stringify(v);}
const digest=/^[0-9a-f]{64}$/,oid=/^[0-9a-f]{40}$/;
function pinned(raw,pin,label){assert.match(pin,digest,label+" trusted digest");assert.equal(sha256(raw),pin,label+" immutable bytes");return JSON.parse(raw.toString("utf8"));}
const sourceKey=(hero,skill)=>hero.split("/")[0]+"/"+skill;
export function joinHistorical(catalogRaw,loweringRaw,differentialRaw,pins){
 const catalog=pinned(catalogRaw,pins.catalog,"catalog"),lower=pinned(loweringRaw,pins.lowering,"lowering"),diff=pinned(differentialRaw,pins.differential,"differential");
 assert.equal(catalog.stats.staticOnly,true);assert.equal(lower.upstream,catalog.stats.commit);assert.match(lower.historical,oid);
 assert.equal(lower.nativePackHash,lower.historicalPackHash,"compiled pack byte-equivalent to historical native");
 assert.equal(lower.compiledGeneratedSHA,lower.baselineGeneratedSHA,"compiled generated source equality");
 assert.match(diff.scope,/historical native differential only/);assert.match(diff.scope,/no upstream JS execution/);
 assert.ok(Array.isArray(lower.compiled)&&lower.compiled.length>0);assert.ok(Array.isArray(diff.rows)&&diff.rows.length>0);const seen=new Set(),rows=[];
 for(const c of lower.compiled){
  assert.equal(c.ir.schema,"opensha.skill-ir/0");assert.equal(c.ir.productionEligible,false);
  const b=c.binding;assert.equal(b.upstreamCommit,catalog.stats.commit);assert.equal(b.skill,c.ir.skill);assert.equal(b.sourceSha256,c.ir.sourceSha256);
  assert.equal(sha256(canonical(c.ir)),b.sourceIRDigest,"IR exact recursive canonical fingerprint");
  const heroes=catalog.characters.filter(h=>h.id===b.characterId&&h.skills?.includes(b.skill));assert.equal(heroes.length,1,"precise hero skill owner");const hero=heroes[0];
  const skill=catalog.skills.find(s=>s.key===sourceKey(hero.key,b.skill));assert.ok(skill,"precise skill definition");
  assert.equal(skill.blob,b.sourceBlob);assert.equal(skill.propertySha256,b.sourceSha256);
  assert.ok(!seen.has(skill.key),"duplicate skill result");seen.add(skill.key);
  const real=diff.rows.filter(r=>r.source===b.skill);assert.ok(real.length>0&&real.every(r=>Number.isInteger(r.steps)&&r.steps>0&&Number.isInteger(r.offers)&&r.offers>0), "complete actual historical match rows");
  assert.equal(new Set(real.map(r=>r.seed)).size,real.length);for(const r of real){assert.match(r.save,digest);assert.match(r.trace,digest);assert.match(r.result,/^(主忠|反贼|内奸|平局)$/);}
  rows.push({hero:hero.key,skill:skill.key,source:{commit:catalog.stats.commit,tree:catalog.stats.tree,path:skill.file,blob:skill.blob,propertySha256:skill.propertySha256},irSha256:b.sourceIRDigest,matchedHistoricalNative:true,actualUpstreamRun:false,actualHistoricalNativeMatches:real.map(r=>({seed:r.seed,steps:r.steps,offers:r.offers,save:r.save,trace:r.trace})),status:"historical-native-counterpart-only",productionEligible:false});
 }
 assert.equal(new Set(diff.rows.map(r=>r.source)).size,rows.length);assert.equal(diff.rows.reduce((n,r)=>n+r.offers,0),diff.stats.prompts);
 assert.equal(diff.stats.draws+diff.stats.declines,diff.stats.forks);
 return {schema:"opensha-noname-historical-join/1",pins,rows,fullHistoricalMoves:diff.rows.reduce((n,r)=>n+r.steps,0),historicalForks:diff.stats.forks,productionEligible:false,blockers:["Actual upstream native runtime differential not performed","No independent production admission or full skill interaction coverage","No portrait, dialogue, rights or audible playback approval"]};
}
// The scoped comparison contract is deliberately structural. It verifies immutable independent
// receipt linkage and normalized equality, never authenticates an external runner just from a claim.
export function checkDifferentialStructure(catalogRaw,scopeRaw,receiptRaw,pins){
 const catalog=pinned(catalogRaw,pins.catalog,"catalog"),scope=pinned(scopeRaw,pins.scope,"independent coverage scope"),r=pinned(receiptRaw,pins.receipt,"independent actual run receipt");
 assert.equal(scope.schema,"opensha-noname-differential-scope/1");assert.equal(r.schema,"opensha-noname-differential-receipt/1");
 const hero=catalog.characters.find(x=>x.key===scope.hero);assert.ok(hero&&hero.identity.startsWith("eligible-"),"canonical eligible hero scope");
 assert.equal(r.hero,scope.hero);assert.equal(r.skill,scope.skill);assert.equal(r.mode,scope.mode);
 assert.ok(["identity","ranked"].includes(scope.mode));if(scope.mode==="ranked")assert.match(scope.rankQualificationSha256,digest,"separate current qualification");
 const ref=(hero.labels??[]).find(x=>x.id===scope.skill);assert.ok(ref&&ref.definitions.length===1);
 const def=ref.definitions[0];
 assert.deepEqual(r.source,{commit:catalog.stats.commit,tree:catalog.stats.tree,hero:scope.hero,skill:scope.skill,blob:def.blob,propertySha256:def.propertySha256});
 assert.equal(r.sourceRuntime.kind,"actual-noname-runtime");assert.equal(r.targetRuntime.kind,"actual-opensha-runtime");for(const k of [r.sourceRuntime.runSha256,r.targetRuntime.runSha256,r.irSha256])assert.match(k,digest);assert.match(r.targetTree,oid);
 assert.equal(r.testKind,"actual-runtime");assert.equal(r.synthetic,false);
 assert.ok(Array.isArray(scope.required)&&scope.required.length>=2);const keys=scope.required.map(a=>a.id);assert.equal(new Set(keys).size,keys.length);
 assert.ok(scope.required.some(x=>x.expect==="accepted")&&scope.required.some(x=>x.expect==="rejected"),"positive and negative scope");
 assert.deepEqual(r.cases.map(x=>x.id),keys,"every independently frozen case in order");
 for(let i=0;i<keys.length;i++){const e=scope.required[i],c=r.cases[i];assert.ok(["accepted","rejected"].includes(e.expect));assert.equal(c.expect,e.expect);assert.equal(c.initialInputSha256,e.inputSha256);assert.match(e.inputSha256,digest);
  for(const p of [c.source,c.target]){assert.equal(p.outcome,e.expect);for(const k of [p.traceSha256,p.beforeProjectionSha256,p.afterProjectionSha256,p.visibleEventSha256])assert.match(k,digest);if(e.expect==="rejected")assert.equal(p.beforeProjectionSha256,p.afterProjectionSha256,"negative mutation changed state");}
  assert.equal(c.source.beforeProjectionSha256,c.target.beforeProjectionSha256);
  assert.equal(c.source.afterProjectionSha256,c.target.afterProjectionSha256);
  assert.equal(c.source.visibleEventSha256,c.target.visibleEventSha256);
 }
 return {schema:"opensha-noname-differential-structure/1",hero:r.hero,skill:r.skill,mode:r.mode,caseCount:r.cases.length,structurallyCompatible:true,productionEligible:false,requires:["independent actual runner/trace byte and normalization review","full real match restore and formal proof","per-hero media and rights gate"]};
}
if(import.meta.main){const [c,l,d,cp,lp,dp]=process.argv.slice(2);console.log(JSON.stringify(joinHistorical(fs.readFileSync(c),fs.readFileSync(l),fs.readFileSync(d),{catalog:cp,lowering:lp,differential:dp}),null,2));}
