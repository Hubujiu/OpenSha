// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import {sha256,canonical} from "./evidence-contract.mjs";
const digest=/^[a-f0-9]{64}$/,oid=/^[a-f0-9]{40}$/;
const count=(o,k)=>o[k]=(o[k]??0)+1;
const mapUnique=(rows,key)=>{const m=new Map();for(const r of rows){const k=key(r);assert.ok(!m.has(k),"duplicate key: "+k);m.set(k,r);}return m;};
function pinned(raw,pin,label){assert.match(pin,digest,label+" trusted digest");assert.equal(sha256(raw),pin,label+" byte mismatch");return JSON.parse(raw.toString("utf8"));}
const sameSource=(a,b)=>a.path===b.file&&a.blob===b.blob&&a.sha256===b.propertySha256;
const keys=["catalog","registry","corpus","media","historical","lowering"];
const norm=s=>typeof s==="string"?s.normalize("NFC").trim():s;
export function batchReadiness(inputs,pins){
 assert.deepEqual(Object.keys(pins).sort(),[...keys].sort());
 const v=Object.fromEntries(keys.map(k=>[k,pinned(inputs[k],pins[k],k)])),c=v.catalog,r=v.registry,i=v.corpus,m=v.media,h=v.historical,l=v.lowering;
 assert.equal(c.stats.schema,"opensha-noname-static-catalog/1");assert.equal(c.stats.staticOnly,true);assert.equal(c.stats.canonicalAcceptance,false);
 assert.equal(r.schema,"opensha-noname-registry/1");assert.equal(i.schema,"opensha-noname-coverage/1");assert.equal(m.schema,"opensha-noname-voice-metadata/2");assert.equal(h.schema,"opensha-noname-historical-join/1");
 const commit=c.stats.commit,tree=c.stats.tree;
 for(const src of [r.upstream,i.source]){assert.equal(src.commit,commit,"exact source commit");assert.equal(src.tree,tree,"exact source tree");}
 assert.equal(m.sourceCommit,commit);assert.equal(l.upstream,commit);assert.equal(h.pins.catalog,pins.catalog);assert.equal(h.pins.lowering,pins.lowering);
 assert.equal(h.productionEligible,false);assert.equal(i.productionEligible,0,"compiler corpus has no production approvals");assert.ok(h.rows.every(x=>!x.productionEligible&&!x.actualUpstreamRun));
 const heroes=mapUnique(c.characters,x=>x.key),registry=mapUnique(r.characters,x=>x.canonicalId),catalogSkills=mapUnique(c.skills,x=>x.key),ir=mapUnique(i.nodes,x=>[x.qualified,x.parent??"<top>",x.source.sha256].join("|")),top=mapUnique(i.nodes.filter(n=>n.parent===null),x=>x.qualified),byQualified=new Map();for(const n of ir.values()){if(!byQualified.has(n.qualified))byQualified.set(n.qualified,[]);byQualified.get(n.qualified).push(n);}const collisions=[...byQualified].filter(([,arr])=>arr.length>1).map(([qualified,arr])=>({qualified,definitions:arr.map(n=>({parent:n.parent,source:n.source,syntaxAccepted:n.syntaxAccepted}))}));for(const row of collisions)assert.ok(row.definitions.every(x=>!x.syntaxAccepted),"ambiguous qualified ID cannot be syntax-promoted");
 assert.equal(heroes.size,registry.size,"registry complete hero set");assert.equal(catalogSkills.size,top.size,"complete top AST skill set");assert.equal(ir.size-top.size,c.stats.subskillDefinitions,"all exact direct nested nodes retained");assert.equal(i.topLevel,top.size);assert.equal(i.nested,ir.size-top.size);const nestedCounts={};for(const n of ir.values())if(n.parent!==null){const p=top.get(n.parent);assert.ok(p,"nested parent must be actual top skill");assert.equal(n.source.path,p.source.path);assert.equal(n.source.blob,p.source.blob);assert.match(n.source.sha256,digest);count(nestedCounts,n.parent);}for(const a of catalogSkills.values())assert.equal(nestedCounts[a.key]??0,a.subskills,"nested count must match independent AST parent");
 let unicodeDifferences=0;
 for(const [k,a] of heroes){const b=registry.get(k);assert.ok(b,k+" missing registry");assert.equal(b.package,a.pack);assert.equal(b.internalId,a.id);
  assert.equal(b.source.path,a.file);assert.equal(b.source.blob,a.blob);assert.match(b.source.propertySha256,digest);
  assert.equal(norm(b.name),norm(a.name),k+" display-name mismatch");if(b.name!==a.name)unicodeDifferences++;
  assert.deepEqual(b.skills,a.skills,k+" printed skill list mismatch");assert.equal(b.hp,a.hp);assert.equal(b.faction,a.group);assert.equal(b.sex,a.sex);assert.equal(b.defaultPack,a.defaultPack);
  assert.equal(b.mode.identity,a.identity);assert.equal(b.mode.ranked,"unknown-not-inferred");assert.equal(b.playability,"unimplemented-not-accepted");
 }
 let topSyntax=0,nestedSyntax=0,blockedTop=0;
 for(const [k,a] of catalogSkills){const b=top.get(k);assert.ok(b,k+" missing IR object");assert.equal(b.id,a.id);assert.equal(b.pack,a.pack);assert.ok(sameSource(b.source,a),k+" exact AST property mismatch");if(b.syntaxAccepted){assert.equal(b.ir.schema,"opensha.skill-ir/2");assert.equal(b.ir.sourceSha256,a.propertySha256);assert.equal(b.ir.skill,a.id);assert.equal(b.ir.productionEligible,false);topSyntax++;}else blockedTop++;}
 for(const n of ir.values()){assert.equal(n.productionEligible,false,"no source compiler self-approval");if(n.parent!==null&&n.syntaxAccepted){assert.equal(n.ir.schema,"opensha.skill-ir/2");assert.equal(n.ir.sourceSha256,n.source.sha256);assert.equal((byQualified.get(n.parent)??[]).length,1,"nested source parent unique or held");nestedSyntax++;}}
 const historical=mapUnique(h.rows,x=>x.hero+"|"+x.skill),compiled=mapUnique(l.compiled,x=>x.binding.characterId+"|"+x.binding.skill);
 let nativeSchemaMismatch=0,nativeHashMismatch=0,matchedHistory=0;
 for(const [key,n] of historical){const a=heroes.get(n.hero),b=catalogSkills.get(n.skill);assert.ok(a&&b&&a.skills.includes(b.id),key+" exact historical owner");
  const q=compiled.get(a.id+"|"+b.id);assert.ok(q,key+" lowering receipt missing");assert.equal(q.ir.schema,"opensha.skill-ir/0","historical receipt is /0 only");
  assert.equal(q.binding.characterId,a.id);assert.equal(q.binding.sourceSha256,b.propertySha256);assert.equal(q.ir.sourceSha256,b.propertySha256);
  assert.equal(q.binding.sourceIRDigest,sha256(canonical(q.ir)));assert.equal(n.irSha256,q.binding.sourceIRDigest);
  assert.equal(n.source.commit,commit);assert.equal(n.source.tree,tree);assert.equal(n.source.blob,b.blob);assert.equal(n.source.propertySha256,b.propertySha256);
  assert.equal(n.matchedHistoricalNative,true);assert.equal(n.actualUpstreamRun,false);assert.equal(n.productionEligible,false);
  assert.ok(n.actualHistoricalNativeMatches.length>0);matchedHistory++;
  const now=top.get(n.skill);if(now?.syntaxAccepted){if(now.ir.schema!==q.ir.schema)nativeSchemaMismatch++;if(sha256(canonical(now.ir))!==n.irSha256)nativeHashMismatch++;}
 }
 assert.equal(m.rights.allowDistribution,false);const media=mapUnique(m.rows,x=>[x.characterPack,x.characterId,x.kind,x.skillId??"",x.parentSkillId??""].join("|"));
 const voiceStates={},mediaByHero=new Map();
 for(const q of media.values()){const k=q.characterPack+"/"+q.characterId,a=heroes.get(k);assert.ok(a,k+" unknown voice hero");assert.equal(q.sourceCommit,commit);assert.equal(q.characterSource.path,a.file);assert.equal(q.characterSource.blob,a.blob);
  assert.equal(q.actualPlayback,false);assert.equal(q.formalAcceptance,false);assert.equal(q.rights.allowDistribution,false);
  count(voiceStates,q.state);if(!mediaByHero.has(k))mediaByHero.set(k,new Map());
  if(q.kind==="die")mediaByHero.get(k).set("die",q.state);
  else if(q.skillClass==="printed"){assert.ok(a.skills?.includes(q.skillId),"voice printed skill mismatch");mediaByHero.get(k).set(q.skillId,q.state);}
 }
 let printedAssignments=0,printSyntaxAssignments=0,staticCompleteVoice=0,anySyntaxHeroes=0,allPrintedSyntaxHeroes=0;const blockers={},rows=[];
 for(const [key,a] of heroes){const b=registry.get(key),voice=mediaByHero.get(key);assert.ok(voice&&voice.has("die"),key+" die row missing");
  const printed=a.labels??[],skillRows=printed.map(ref=>{
    printedAssignments++;assert.ok(voice.has(ref.id),key+" missing printed voice row");assert.equal(ref.definitions.length,1,key+" exact unique source definition required");
    const def=ref.definitions[0],node=top.get(def.key),history=historical.get(key+"|"+def.key),syntax=!!node?.syntaxAccepted;if(syntax)printSyntaxAssignments++;
    let state=node?(syntax?"syntax-only":"blocked-syntax"):"core-specialist-hold";
    return {id:ref.id,source:{key:def.key,blob:def.blob,propertySha256:def.propertySha256},syntax,irSchema:syntax?node.ir.schema:null,irSha256:syntax?sha256(canonical(node.ir)):null,status:state,priorNative:history?{schema:"opensha.skill-ir/0",irSha256:history.irSha256,actualUpstreamRun:false,mode:"historical-only"}:null,nativeProofForCurrentIR:false,voiceStatic:voice.get(ref.id)};
  });
  const any=skillRows.some(s=>s.syntax),all=skillRows.length>0&&skillRows.every(s=>s.syntax);if(any)anySyntaxHeroes++;if(all)allPrintedSyntaxHeroes++;
  const allVoice=skillRows.length>0&&voice.get("die")==="static-candidate"&&skillRows.every(s=>s.voiceStatic==="static-candidate");if(allVoice)staticCompleteVoice++;
  const gaps=[];if(!a.identity.startsWith("eligible-"))gaps.push("identity-scope-held-or-excluded");else if(!a.defaultPack)gaps.push("optional-pack-admission-not-approved");
  if(b.qualification!=="static-metadata-only")gaps.push("profile-unknown");
  if(!skillRows.length)gaps.push("printed-skill-list-unknown-or-empty");
  if(!all)gaps.push("not-all-printed-skills-syntax-accepted");
  if(skillRows.some(s=>s.priorNative&&s.priorNative.schema!==s.irSchema))gaps.push("historical-IR-version-not-current-IR");
  gaps.push("actual-upstream-runtime-differential-missing","current-IR-native-proof-missing","real-full-match-formal-proof-missing");
  if(!allVoice)gaps.push("static-voice-route-incomplete");
  gaps.push("recording-rights-independent-review-missing","actual-playback-missing","portrait-and-dialogue-independent-review-missing","independent-whole-hero-signoff-missing");
  for(const g of gaps)count(blockers,g);
  rows.push({hero:key,mode:"identity",identityScope:a.identity,registry:{source:b.source,qualification:b.qualification,playability:b.playability},printedSkills:skillRows,anySyntax:any,allPrintedSyntax:all,staticVoiceAllPrintedAndDie:allVoice,rightsApproved:false,actualPlayback:false,programReady:false,wholeHeroAccepted:false,blockers:gaps});
 }
 return {schema:"opensha-noname-batch-readiness/1",source:{commit,tree},pins,summary:{heroes:heroes.size,registryExact:registry.size,unicodeNormalizedNameOnlyDifferences:unicodeDifferences,topExact:top.size,nested:ir.size-top.size,qualifiedCollisions:collisions,topSyntax,nestedSyntax,blockedTop,printedAssignments,printSyntaxAssignments,anySyntaxHeroes,allPrintedSyntaxHeroes,allPrintedSyntaxKeys:rows.filter(x=>x.allPrintedSyntax).map(x=>x.hero),historicalNativeRows:matchedHistory,nativeSchemaMismatch,nativeHashMismatch,actualCurrentIRNativeProof:0,actualSourceRuntimeDifferential:0,staticMediaRows:media.size,voiceStates,staticCompleteVoice,actualPlayback:0,programReady:0,wholeHeroAccepted:0,blockers},rows};
}
if(import.meta.main){
 const [pinFile,pinSha,...args]=process.argv.slice(2);
 const pin=pinned(fs.readFileSync(pinFile),pinSha,"externally reviewed batch pin set");
 const files=Object.fromEntries(keys.map((k,j)=>[k,fs.readFileSync(args[j])]));
 const result=batchReadiness(files,pin);
 const output=args[keys.length];if(output)fs.writeFileSync(output,JSON.stringify(result,null,2)+"\n");
 console.log(JSON.stringify({schema:result.schema,source:result.source,summary:result.summary},null,2));
}
