// Read-only exact-source batch planning. This is not a merger, CI runner,
// attestation signer, production/asset planner or acceptance gate.
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {resolve,posix} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";

const hex=/^[0-9a-f]{40}$/;
const hero=/^msgs-[0-9]+-classic$/;
const unique=a=>[...new Set(a)].sort();
const positive=n=>Number.isSafeInteger(n)&&n>0;
const pathOK=p=>typeof p==="string"&&p.length>0&&!p.startsWith("/")&&!p.includes("\\")&&!p.includes(":")&&p.split("/").every(x=>x&&x!=="."&&x!=="..");
const shaOK=s=>typeof s==="string"&&hex.test(s);
function need(s,m){if(!s)throw Error(m)}
export function readOnlyGit(repo){
  const env={...process.env,GIT_OPTIONAL_LOCKS:"0",GIT_NO_LAZY_FETCH:"1"};
  const run=(...cmd)=>execFileSync("git",["-C",resolve(repo),...cmd],{env,encoding:"utf8",stdio:["ignore","pipe","pipe"],windowsHide:true,maxBuffer:32*1024*1024});
  const commit=s=>{need(shaOK(s),"expected exact full commit SHA");const raw=run("cat-file","commit",s).split("\n\n",1)[0];
    return {tree:raw.match(/^tree ([0-9a-f]{40})$/m)?.[1],parents:[...raw.matchAll(/^parent ([0-9a-f]{40})$/gm)].map(x=>x[1])};
  };
  return {commit,
    files:(a,b)=>run("diff","--name-only","--no-renames","-z",a,b,"--").split("\0").filter(Boolean).sort(),
    list:(s,p)=>run("ls-tree","-r","--name-only",s,"--",p).split("\n").filter(Boolean).sort(),
    read:(s,p)=>{need(shaOK(s)&&pathOK(p),"unsafe source reference/path");try{return run("show",s+":"+p)}catch{return null}},
    blob:(s,p)=>{need(shaOK(s)&&pathOK(p),"unsafe source reference/path");try{return run("rev-parse","--verify",s+":"+p).trim()}catch{return null}}
  };
}
const versionSet=x=>unique([...(x??"").matchAll(/msgs-[0-9]+-classic\b/g)].map(m=>m[0]));
function fields(source,signature){
  if(source==null)return {};
  const lines=source.split(/\r?\n/),i=lines.findIndex(l=>signature.test(l));
  if(i<0)return {};
  const result={};
  for(const line of lines.slice(i+1)){
    if(/^\S/.test(line)||/^  deriving\b/.test(line))break;
    const match=line.match(/^  (?:readonly )?([\w]+)\??\s*:\s*(.+)$/);
    if(match)result[match[1]]=match[2].trim();
  }
  return result;
}
function status(source){
  const body=(source??"").match(/\bconst code\s*=\s*\{([^}]*)\}/)?.[1]??"";
  return Object.fromEntries([...body.matchAll(/([A-Za-z][A-Za-z0-9_]*)\s*:\s*([0-9]+)/g)].map(m=>[m[1],Number(m[2])]));
}
const setChange=(a,b)=>({added:b.filter(x=>!a.includes(x)),removed:a.filter(x=>!b.includes(x))});
function mapChange(a,b){
  return {added:Object.entries(b).filter(([k])=>!(k in a)).map(([key,value])=>({key,value})),
    removed:Object.entries(a).filter(([k])=>!(k in b)).map(([key,value])=>({key,value})),
    changed:Object.entries(b).filter(([k,v])=>k in a&&a[k]!==v).map(([key,value])=>({key,before:a[key],value}))};
}
const labels=x=>unique([...(x??"").matchAll(/\b(?:reject\(i,|bad\.add\()\s*("(?:(?:\\.)|[^"\\])*")/g)].map(m=>JSON.parse(m[1])));
const moduleOf=p=>p.replace(/^formal\//,"").replace(/\.lean$/,"").replaceAll("/",".");
function dependencies(g,head,files){
  const graph=new Map(g.list(head,"formal").filter(p=>p.endsWith(".lean")).map(p=>{
    const content=g.read(head,p);need(content!==null,"missing Lean source "+p);
    return [moduleOf(p),[...content.matchAll(/^import\s+([A-Za-z0-9_.]+)/gm)].map(m=>m[1])];
  }));
  const close=(roots,next)=>{const visited=new Set(roots);while(true){const n=visited.size;for(const x of next(visited))visited.add(x);if(visited.size===n)return visited}};
  const built=close(["OpenSha","Main"],s=>[...s].flatMap(x=>(graph.get(x)??[]).filter(y=>graph.has(y))));
  const direct=files.filter(p=>p.startsWith("formal/")&&p.endsWith(".lean")).map(moduleOf);
  const affected=close(direct,s=>[...graph].filter(([,v])=>v.some(x=>s.has(x))).map(([k])=>k));
  return {sourceModules:graph.size,defaultReachable:built.size,direct:unique(direct),
    defaultAffected:unique([...affected].filter(x=>built.has(x))),staticOnly:true};
}
function observe(g,b,h,files){
  const get=p=>[g.read(b,p),g.read(h,p)];
  const v=p=>setChange(...get(p).map(versionSet));
  const audit=get("formal/OpenSha/State.lean").map(x=>fields(x,/^structure Pilot where\s*$/));
  const game=get("engine/model.ts").map(x=>fields(x,/^export interface Game\s*\{\s*$/));
  return {files,rosterVersions:v("formal/OpenSha/Roster.lean"),rankedVersions:v("formal/OpenSha/ContestReplay.lean"),
    pilotKeys:mapChange(...audit),gameKeys:mapChange(...game),statusCodes:mapChange(...get("engine/status.ts").map(status)),
    rankedNegativeLabels:setChange(...get("tools/verify-ranked.mjs").map(labels)),dependency:dependencies(g,h,files)};
}
function collisionGroups(rows,extract){
  const seen=new Map();
  for(const row of rows)for(const item of extract(row)){
    const values=seen.get(item.key)??[];values.push({head:row.head,versionKey:row.versionKey,value:item.value});seen.set(item.key,values);
  }
  return [...seen].filter(([,v])=>new Set(v.map(x=>x.head)).size>1).map(([key,items])=>({key,items})).sort((a,b)=>a.key.localeCompare(b.key));
}
function importedVersion(g,head,driver,version,declared){
  if(!declared||declared.driver!==driver||!pathOK(declared.source)||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(declared.exportName??""))return null;
  const text=g.read(head,driver),source=g.read(head,declared.source);if(!text||!source)return null;
  const name=declared.exportName,imported=[...text.matchAll(/\bimport\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g)]
    .some(m=>m[1].split(",").map(x=>x.trim()).includes(name)&&m[2].startsWith(".")&&posix.normalize(posix.join(posix.dirname(driver),m[2]))===declared.source);
  if(!imported||!new RegExp("\\b"+name+"\\.versionKey\\b").test(text))return null;
  const m=source.match(new RegExp("\\bexport\\s+const\\s+"+name+"\\s*=\\s*\\{\\s*versionKey\\s*:\\s*(?:\"([^\"]+)\"|'([^']+)'|([A-Za-z_][A-Za-z0-9_]*))"));
  if(!m)return null;
  let found=m[1]??m[2];
  if(m[3]){const key=source.match(new RegExp("\\bconst\\s+"+m[3]+"\\s*=\\s*(?:\"([^\"]+)\"|'([^']+)')"));found=key?.[1]??key?.[2]}
  const blob=g.blob(head,declared.source);
  return found===version&&blob?{source:declared.source,exportName:name,blob}:null;
}
export function planBatch(input,g){
  need(input?.schema==="opensha-code-batch-input/1","bad schema");
  need(shaOK(input.base)&&shaOK(input.baseTree)&&g.commit(input.base).tree===input.baseTree,"wrong fixed common base/tree");
  need(["chain","siblings"].includes(input.topology),"topology must be chain or siblings");
  need(input.scope==="ranked-historical","prototype only supports historical ranked gate");
  need(Array.isArray(input.candidates)&&input.candidates.length>=2&&input.candidates.length<=3,"exactly two or three candidates");
  const registry=input.registry;
  need(registry&&shaOK(registry.ref)&&shaOK(registry.blob)&&pathOK(registry.path),"fixed attestation registry required");
  need(g.blob(registry.ref,registry.path)===registry.blob,"registry ref/blob mismatch");
  const att=JSON.parse(g.read(registry.ref,registry.path));need(att.schema==="opensha-ci-checkout-tree-attestations/1"&&Array.isArray(att.receipts),"wrong attestation schema");
  const seen=new Set(),rows=[],holds=[];let previous=input.base;
  for(const c of input.candidates){
    need(shaOK(c.head)&&shaOK(c.tree)&&shaOK(c.parent)&&hero.test(c.versionKey),"invalid exact candidate identity");
    need(!seen.has(c.head),"duplicate candidate head");seen.add(c.head);
    const hold=[],actual=g.commit(c.head),expected=input.topology==="chain"?previous:input.base;
    need(actual.tree===c.tree,"candidate tree mismatch "+c.head);
    if(c.parent!==expected||actual.parents.length!==1||actual.parents[0]!==expected)hold.push("ancestry:not-direct-expected-parent");
    if(c.scope!==input.scope)hold.push("scope:identity/partial/other-not-rank-batch");
    const files=g.files(expected,c.head),observed=observe(g,expected,c.head,files);
    if(observed.rosterVersions.added.length!==1||observed.rosterVersions.added[0]!==c.versionKey||observed.rosterVersions.removed.length)hold.push("roster:exact-version-not-exclusive");
    if(observed.rankedVersions.added.length!==1||observed.rankedVersions.added[0]!==c.versionKey||observed.rankedVersions.removed.length)hold.push("ranked:exact-revision-key-not-exclusive");
    // The exact registered revision must appear in the actual Lean table.
    if(!positive(c.revision)||!(g.read(c.head,"formal/OpenSha/ContestReplay.lean")??"").includes('("'+c.versionKey+'",'+c.revision+')'))hold.push("ranked:revision-not-bound");
    for(const area of ["pilotKeys","gameKeys","statusCodes"]){
      if(observed[area].removed.length||observed[area].changed.length)hold.push(area+":existing-key-changed-review");
    }
    // Declared receipts are read from an exact independently recorded registry,
    // not trusted caller-supplied success booleans. No provider call/re-run here.
    const receipts=att.receipts.filter(r=>r.head===c.head&&r.headTree===c.tree&&r.checkoutTree===c.tree&&r.equal===true&&r.conclusion==="success"&&positive(r.run)&&positive(r.job)&&/proof/i.test(r.scope??""));
    let receipt=null;
    if(receipts.length!==1)hold.push("receipt:missing-or-ambiguous-exact-source");
    else{
      const r=receipts[0];
      if(!/historical ranked/i.test(r.scope??""))hold.push("receipt:scope-not-historical-ranked");
      try{if(!shaOK(r.checkout)||g.commit(r.checkout).tree!==c.tree)hold.push("receipt:actual-checkout-tree-mismatch");else receipt={pr:r.pr,head:r.head,checkout:r.checkout,tree:c.tree,run:r.run,job:r.job,scope:r.scope}}
      catch{hold.push("receipt:actual-checkout-object-unavailable")}
    }
    const drivers=Array.isArray(c.drivers)?c.drivers:[];need(drivers.every(pathOK),"bad driver path");
    const driverBindings=drivers.map(path=>{
      const direct=(g.read(c.head,path)??"").includes(c.versionKey);
      const declared=Array.isArray(c.bindings)?c.bindings.filter(b=>b?.driver===path):[];
      const binding=declared.length===1?importedVersion(g,c.head,path,c.versionKey,declared[0]):null;
      return {path,blob:g.blob(c.head,path),containsExactVersion:direct||!!binding,binding};
    });
    if(!driverBindings.length||driverBindings.some(d=>!d.blob)||!driverBindings.some(d=>d.containsExactVersion))hold.push("driver:missing-or-not-exact-version");
    const expectedNeg=Array.isArray(c.negativeLabels)?c.negativeLabels.filter(x=>typeof x==="string"&&x):[];
    if(!pathOK(c.negativeSource)||!expectedNeg.length||expectedNeg.length!==c.negativeLabels?.length)hold.push("negative:missing-explicit-contract");
    const neg=pathOK(c.negativeSource)?g.read(c.head,c.negativeSource):null;
    if(expectedNeg.some(l=>!neg?.includes(JSON.stringify(l))))hold.push("negative:label-not-found");
    if(c.scope===input.scope&&observed.rankedNegativeLabels.added.length===0)hold.push("negative:no-new-deterministic-labels");
    if(observed.rankedNegativeLabels.removed.length)hold.push("negative:existing-label-removed-review");
    const row={head:c.head,tree:c.tree,expectedParent:expected,actualParents:actual.parents,versionKey:c.versionKey,revision:c.revision,scope:c.scope,receipt,
      drivers:driverBindings,negativeSource:c.negativeSource,requiredNegativeLabels:unique([...expectedNeg,...observed.rankedNegativeLabels.added]),observed,hold};
    rows.push(row);previous=c.head;
  }
  const overlaps=collisionGroups(rows,r=>r.observed.files.map(key=>({key,value:"touched"})));
  const collisions={
    versions:collisionGroups(rows,r=>unique([r.versionKey,...r.observed.rosterVersions.added,...r.observed.rankedVersions.added]).map(key=>({key,value:key}))),
    pages:collisionGroups(rows,r=>[{key:r.versionKey.replace(/-classic$/,""),value:r.versionKey}]),
    pilotKeys:collisionGroups(rows,r=>[...r.observed.pilotKeys.added,...r.observed.pilotKeys.changed]),
    gameKeys:collisionGroups(rows,r=>[...r.observed.gameKeys.added,...r.observed.gameKeys.changed]),
    statusNames:collisionGroups(rows,r=>[...r.observed.statusCodes.added,...r.observed.statusCodes.changed]),
    statusNumbers:collisionGroups(rows,r=>[...r.observed.statusCodes.added,...r.observed.statusCodes.changed].map(x=>({key:String(x.value),value:x.key})))
  };
  for(const [k,v] of Object.entries(collisions))if(v.length)holds.push("collision:"+k);
  if(input.topology==="siblings"&&overlaps.length)holds.push("siblings:shared-files-manual-integration");
  let preservation=null;
  if(input.topology==="chain"){
    const h=rows.at(-1).head,violations=[];
    for(const row of rows){
      for(const d of row.drivers){
        if(g.blob(h,d.path)!==d.blob)violations.push(row.versionKey+":driver-bytes-changed:"+d.path);
        if(d.binding&&g.blob(h,d.binding.source)!==d.binding.blob)violations.push(row.versionKey+":driver-binding-bytes-changed:"+d.binding.source);
      }
      const v=pathOK(row.negativeSource)?g.read(h,row.negativeSource)??"":"";
      if(!pathOK(row.negativeSource))violations.push(row.versionKey+":invalid-negative-path");
      for(const l of row.requiredNegativeLabels)if(!v.includes(JSON.stringify(l)))violations.push(row.versionKey+":missing-final-negative:"+l);
    }
    preservation={finalHead:h,violations,sourceOnly:true};
    if(violations.length)holds.push("final:driver-or-negative-preservation");
  }
  for(const row of rows)for(const h of row.hold)holds.push(row.versionKey+":"+h);
  const finalGraph=input.topology==="chain"?dependencies(g,rows.at(-1).head,unique(rows.flatMap(r=>r.observed.files))):null;
  return {schema:"opensha-code-batch-preflight/1",base:input.base,baseTree:input.baseTree,topology:input.topology,scope:input.scope,registry,rows,sharedFileReview:overlaps,
    manualMergePaths:input.topology==="siblings"?overlaps.map(o=>o.key):[],collisions,dependencyUnion:finalGraph,preservation,
    holds:unique(holds),readyForHumanBatchReview:holds.length===0,automaticMerge:false,finalAcceptance:false,
    requiredFinalGate:{exactCumulativeTree:true,allPriorAndNewActualPerHeroDrivers:true,allNegativeLabels:true,restoreAndLegalActions:true,standard:"node tools/ci.mjs code proof",runOnceOnFinalHead:true,independentMediaRightsAndNativeReviewStillPending:true,
      note:"Read-only structural/receipt binding; does not execute proofs, prove coverage, establish current eligibility, sign off or merge. Source collision detection is conservative, not semantic conflict or proof completeness."}};
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1]??".")).href){
  try{const [file,repo="."]=process.argv.slice(2);need(file,"usage: node tools/code-batch/preflight.mjs PLAN.json [GIT_REPO]");const result=planBatch(JSON.parse(readFileSync(file,"utf8")),readOnlyGit(repo));console.log(JSON.stringify(result,null,2));if(!result.readyForHumanBatchReview)process.exitCode=1}
  catch(e){console.error(JSON.stringify({error:String(e?.message??e),automaticMerge:false,finalAcceptance:false}));process.exitCode=2}
}
