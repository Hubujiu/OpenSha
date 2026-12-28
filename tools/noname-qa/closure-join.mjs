// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import {sha256,canonical} from "./evidence-contract.mjs";
const digest=/^[a-f0-9]{64}$/;
const keys=["batch","catalog","registry","registryCanonical","corpus","closure"];
function pinned(raw,pin,label){assert.match(pin,digest);assert.equal(sha256(raw),pin,label+" exact byte mismatch");return JSON.parse(raw.toString("utf8"));}
function unique(rows,f){const m=new Map();for(const r of rows){const k=f(r);assert.ok(!m.has(k),"duplicate "+k);m.set(k,r);}return m;}
function count(o,k){o[k]=(o[k]??0)+1;}
const tuple=(q,parent,p)=>JSON.stringify([q,parent??null,p]);
export function attachClosure(inputs,pins){
 assert.deepEqual(Object.keys(pins).sort(),[...keys].sort());const d=Object.fromEntries(keys.map(k=>[k,pinned(inputs[k],pins[k],k)]));
 const b=d.batch,c=d.catalog,r=d.registry,rc=d.registryCanonical,i=d.corpus,x=d.closure;
 assert.equal(b.schema,"opensha-noname-batch-readiness/1");assert.equal(x.schema,"opensha-noname-skill-closure/1");assert.equal(rc.schema,"opensha-noname-registry/1");
 for(const k of ["catalog","registry","corpus"])assert.equal(b.pins[k],pins[k],"batch sidecar source pin");
 assert.equal(x.registrySha256,pins.registryCanonical,"closure exact canonical-only registry input");
 assert.equal(c.stats.commit,b.source.commit);assert.equal(c.stats.tree,b.source.tree);for(const src of [x.upstream,r.upstream,rc.upstream,i.source]){assert.equal(src.commit,b.source.commit);assert.equal(src.tree,b.source.tree);}
 assert.deepEqual(rc.characters,r.characters,"canonical registry projection must not differ from migration wrapper");
 const nodes=unique(x.nodes,n=>n.key),compile=unique(i.nodes,n=>tuple(n.qualified,n.parent,n.source.sha256)),closures=unique(x.nodes,n=>{const p=n.parent?nodes.get(n.parent):null;assert.ok(!n.parent||p,"exact closure parent node key");return tuple(n.qualified,p?.qualified,n.source.propertySha256);});
 const core=new Map(c.coreSkills.map(q=>[q.key,q]));
 let exactCompiler=0,coreExtra=0,coreTop=0,coreNested=0;for(const [k,n] of compile){const q=closures.get(k);assert.ok(q,"compiler node missing from closure: "+n.qualified);assert.equal(q.source.path,n.source.path);assert.equal(q.source.blob,n.source.blob);assert.equal(q.core,false);if(n.parent){const p=nodes.get(q.parent);assert.equal(p.qualified,n.parent);assert.equal(p.source.blob,n.source.blob);}exactCompiler++;}
 for(const [k,n] of closures)if(!compile.has(k)){assert.equal(n.core,true,"unexpected extra noncore closure node");coreExtra++;if(n.parent===null){coreTop++;const known=core.get(n.qualified);assert.ok(known,"unreviewed core top node");assert.equal(n.source.path,known.file);assert.equal(n.source.blob,known.blob);assert.equal(n.source.propertySha256,known.propertySha256);}else coreNested++;}
 assert.equal(coreTop,core.size,"all core top nodes retained");
 const byId={},byRuntime=new Map();for(const n of nodes.values()){(byId[n.qualified]??=[]).push(n);if(!byRuntime.has(n.id))byRuntime.set(n.id,[]);byRuntime.get(n.id).push(n.key);}
 const collisions=Object.entries(byId).filter(([,a])=>a.length>1).map(([q,a])=>({qualified:q,definitions:a.map(n=>({key:n.key,parent:n.parent,source:n.source}))}));
 assert.equal(collisions.length,x.summary.ambiguousIds);
 for(const n of nodes.values())for(const e of n.references){
  assert.ok(Array.isArray(e.candidates)&&new Set(e.candidates).size===e.candidates.length);
  for(const k of e.candidates)assert.ok(nodes.has(k),"foreign closure reference candidate");const expected=[...(byRuntime.get(e.target)??[])].sort();assert.deepEqual([...e.candidates].sort(),expected,"all runtime ID ambiguity candidates must remain visible");assert.equal(e.state,expected.length===0?"missing":expected.length===1?"resolved":"ambiguous","runtime collision may not be declared resolved");
  if(e.state==="resolved")assert.equal(e.candidates.length,1);
  if(e.state==="ambiguous")assert.ok(e.candidates.length>=2);
  if(e.state==="missing")assert.equal(e.candidates.length,0);
 }
 const heroes=unique(x.characters,q=>q.canonicalId),registry=unique(rc.characters,q=>q.canonicalId),batch=unique(b.rows,q=>q.hero);
 const curated=unique(c.characters,q=>q.key);assert.equal(heroes.size,registry.size);assert.equal(batch.size,registry.size);
 const states={},rows=[];let rooted=0,allSyntax=0;
 for(const [key,reg] of registry){const q=heroes.get(key),h=curated.get(key),prior=batch.get(key);assert.ok(q&&h&&prior,"hero missing from cross join");
  assert.deepEqual(q.profileSource,reg.source);assert.equal(q.playability,"unimplemented-not-accepted");assert.ok(["held","enumerated-not-proven"].includes(q.staticState));
  assert.deepEqual(q.roots.map(root=>root.id),reg.skills??[]);
  for(const p of q.roots){assert.ok(p.state==="resolved"&&p.candidates.length===1);const node=nodes.get(p.candidates[0]),def=h.labels.find(a=>a.id===p.id).definitions[0];assert.ok(node&&node.qualified===def.key);assert.equal(node.source.blob,def.blob);assert.equal(node.source.propertySha256,def.propertySha256);rooted++;}
  assert.equal(new Set(q.reachable).size,q.reachable.length);for(const k of q.reachable)assert.ok(nodes.has(k),"foreign reachable closure node");
  count(states,q.staticState);assert.ok(!prior.programReady&&!prior.wholeHeroAccepted);if(prior.allPrintedSyntax)allSyntax++;
  rows.push({hero:key,closureState:q.staticState,reachableCount:q.reachable.length,issues:q.issues,allPrintedSyntax:prior.allPrintedSyntax,currentNativeProof:false,programReady:false,wholeHeroAccepted:false});
 }
 assert.equal(x.summary.accepted,0);return {schema:"opensha-noname-closure-readiness/1",source:b.source,pins,summary:{heroes:heroes.size,exactCompilerNodes:exactCompiler,closureNodes:nodes.size,coreExtra,coreTop,coreNested,collisions,rootedPrintedAssignments:rooted,states,allPrintedSyntaxHeroes:allSyntax,currentNativeProof:0,programReady:0,wholeHeroAccepted:0},rows};
}
if(import.meta.main){const [pinFile,pinSha,...paths]=process.argv.slice(2),pins=pinned(fs.readFileSync(pinFile),pinSha,"externally reviewed closure join pins"),inputs=Object.fromEntries(keys.map((k,j)=>[k,fs.readFileSync(paths[j])]));const out=attachClosure(inputs,pins);if(paths[keys.length])fs.writeFileSync(paths[keys.length],JSON.stringify(out,null,2)+"\n");console.log(JSON.stringify({schema:out.schema,source:out.source,summary:out.summary},null,2));}
