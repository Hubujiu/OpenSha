// Append-only structural scaffold. Does not implement or approve any game behavior.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {parseArgs} from "node:util";
import {checkConfiguredAppend,roster,gitRead} from "./index.mjs";
const full=/^[a-f0-9]{40}$/, sha256=/^[a-f0-9]{64}$/, symbol=/^[A-Za-z_$][\w$]*$/, version=/^msgs-\d+-classic$/;
const check=(x,m)=>{if(!x)throw Error(m)};
export const hash=s=>createHash("sha256").update(s).digest("hex");
const blob=s=>{const b=Buffer.from(s);return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex")};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const unique=a=>new Set(a).size===a.length;
const git=(root,...a)=>execFileSync("git",["-C",root,...a],{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
export const paths=["engine/abilities/pilot-contract.ts","engine/generated.ts","formal/OpenSha/Roster.lean","standard/hero-pilot.ts","tests/pilot-roster-contract.ts","tests/qingjian-migration.test.ts","tools/verify.mjs"];
const sourcePath=p=>typeof p==="string"&&/^engine\/abilities\/[A-Za-z0-9_-]+\.ts$/.test(p);
const driverName=d=>typeof d==="string"&&/^[a-z0-9-]+$/.test(d);
function once(s,a,b){check(s.split(a).length===2,"missing/ambiguous exact replacement span");return s.replace(a,b)}
function literal(s,re){const a=[...s.matchAll(re)];check(a.length===1,"unsupported literal anchor");return a[0]}
const genLine=r=>"export const pilotRoster = "+JSON.stringify(r)+" as const;";
const leanRow=r=>"  ⟨"+JSON.stringify(r.name)+","+JSON.stringify(r.faction)+","+JSON.stringify(r.gender)+","+r.hp+","+JSON.stringify(r.skills)+"⟩";
function priorExpr(p){check(symbol.test(p.hero)&&(!p.alias||symbol.test(p.alias)),"invalid prior profile symbol");if(!p.skills)return p.hero;const x=p.skills.collection??"["+p.skills.symbols.map(s=>p.skillAliases?.find(a=>a.symbol===s)?.alias??s).join(",")+"]";return "{..."+(p.alias??p.hero)+",skills:"+x+"}"}
function readPinned(root,ref,path,expected){check(full.test(ref)&&full.test(expected),"immutable commit/blob required");const s=gitRead(root,ref,path);check(blob(s)===expected,"pinned source blob mismatch: "+path);return s}
function tree(root,ref,t){check(full.test(ref)&&full.test(t)&&git(root,"rev-parse",ref+"^{tree}")===t,"baseline tree differs or missing")}
function scope(root,m){
 check(full.test(m.scopeRef)&&sha256.test(m.scopeSha256)&&/^docs\/tasks\/hero-bundles\/[A-Za-z0-9_-]+\.json$/.test(m.scopePath),"independent scope pin required");
 const raw=gitRead(root,m.scopeRef,m.scopePath);check(hash(raw)===m.scopeSha256,"scope SHA mismatch");return JSON.parse(raw)
}
export function generate(root,manifestBytes,expectedManifestSha256,{currentBaselineCommit,currentBaselineTree}){
 const began=performance.now();
 check(sha256.test(expectedManifestSha256)&&hash(manifestBytes)===expectedManifestSha256,"independently approved manifest digest required");
 const m=JSON.parse(manifestBytes);check(m.schema==="opensha-append-scaffold/1"&&m.entries?.length===1,"one exact candidate per plan; conflicts require ordered rebase");
 const e=m.entries[0],s=scope(root,m),b=s.baseline,a=Array.isArray(s.append)?s.append[0]:s.append;
 check(!Array.isArray(s.append)||s.append.length===1,"multiple scope additions need separately verified order");
 check(currentBaselineCommit===b.commit&&currentBaselineTree===b.tree,"current baseline stale; rebuild plan");
 tree(root,b.commit,b.tree);
 check(version.test(e.row?.name)&&same(e.row,a.row)&&e.revision===a.revision&&e.displayName===a.displayName&&Number.isInteger(e.revision)&&e.revision>0,"version/revision/row differs from approved scope");
 check(e.row.skills.length>0&&unique(e.row.skills)&&e.row.skills.every(k=>new RegExp("^"+e.row.name+"/sk-\\d+$").test(k)),"invalid printed skill keys");
 check([3,4].includes(e.row.hp)&&["男","女"].includes(e.row.gender)&&["魏","蜀","吴","群"].includes(e.row.faction),"unsupported metadata; needs specialist");
 const p=a.profile;check(sourcePath(p.path)&&full.test(p.blob)&&symbol.test(p.hero),"invalid pinned binding profile");
 check(e.bindingCommit===a.source.commit,"independent binding source mismatch");
 const binding=readPinned(root,e.bindingCommit,p.path,p.blob);
 check(binding.includes(JSON.stringify(e.row.name))&&binding.includes(JSON.stringify(e.displayName))&&new RegExp("\\brevision:"+e.revision+"\\b").test(binding),"binding version/revision/display metadata mismatch");
 check(new RegExp("\\b"+p.hero+"\\s*=").test(binding),"binding hero declaration missing");
 check(Array.isArray(e.printedSymbols)&&e.printedSymbols.length===e.row.skills.length&&e.printedSymbols.every(x=>symbol.test(x))&&unique(e.printedSymbols),"printed symbols unclear");
 if(p.skills?.symbols)check(same(e.printedSymbols,p.skills.symbols),"printed symbols differ from independent source profile");
 const derived=e.derived??[];check(Array.isArray(derived)&&derived.every(x=>symbol.test(x.symbol)&&typeof x.key==="string"&&x.key.startsWith(e.row.name+"/sk-")),"derived scope unknown");
 check((a.derived===undefined&&derived.length===0)||(derived.length===1&&derived[0].key===a.derived),"derived skill must be independently declared");
 const native=[...e.printedSymbols,...derived.map(x=>x.symbol)];check(unique(native),"duplicate binding symbols");
 const simple=p.skills?.symbols!==undefined;
 for(const [i,key] of [...e.row.skills,...derived.map(d=>d.key)].entries()){
  const id=key.split("/")[1],name=native[i],escaped=id.replace(/-/g,"\\-");
  if(simple){
   // Only the known literal descriptor form. Unknown computed expressions need a new reviewed parser.
   check(new RegExp("export const "+name+"=\\{[^}]*\\bid:"+JSON.stringify(id)+"[,}][^\\n]*\\} as const;").test(binding),"literal binding skill declaration mismatch");
  }else{
   check(new RegExp("\\b"+name+"=skill\\([A-Za-z_$][\\w$]*,"+JSON.stringify(id)+",\"[^\"]+\"\\)").test(binding),"bound skill declaration mismatch");
  }
 }
 if(!simple)check(binding.includes("skills:["+e.printedSymbols.join(",")+"]"),"bound hero printed skill order differs");
 check(e.registryMode===(simple?"explicit-symbols":"bound-hero"),"registry expression differs from approved descriptor");
 check(driverName(e.driver)&&full.test(e.driverCommit)&&full.test(e.driverBlob),"mandatory driver proof pin required");
 const driverPath="tools/verify-"+e.driver+".mjs";
 check(e.driverCommit===s.candidate.commit&&(s.yueEvidence??s.changes??[]).some(x=>x.path===driverPath&&x.blob===e.driverBlob),"mandatory driver not in independently approved scope evidence");
 const driver=readPinned(root,e.driverCommit,driverPath,e.driverBlob);
 check(driver.length>100&&/execFileSync|spawnSync/.test(driver),"unrecognized mandatory driver; specialist must inspect");
 // A driver existence/hash is not its behavior or proof coverage.
 const old=path=>gitRead(root,b.commit,path);
 const base=roster(old(paths[1]));check(base.length===b.rows&&hash(JSON.stringify(base))===b.rosterSha256&&unique(base.map(r=>r.name))&&b.active.length===b.rows&&unique(b.active),"old roster fingerprint/active invalid");
 check(!base.some(r=>r.name===e.row.name)&&!b.active.includes(e.row.name),"duplicate version");
 const final=[...base,e.row],last=base.at(-1),priorAppend="const appended=["+b.profiles.map(priorExpr).join(",")+"] as const;";
 for(const prev of b.profiles)readPinned(root,b.commit,prev.path,prev.blob);
 const spec={row:e.row,binding:[p.path,p.blob],imported:'import {'+[p.hero,...(simple?e.printedSymbols:[])].join(",")+'} from "../'+p.path+'";',profile:simple?"{..."+p.hero+",skills:["+e.printedSymbols.join(",")+"]}":p.hero};
 const replacements=new Map();
 replacements.set(paths[1],once(old(paths[1]),genLine(base),genLine(final)));
 replacements.set(paths[2],once(old(paths[2]),leanRow(last)+"]",leanRow(last)+",\n"+leanRow(e.row)+"]"));
 replacements.set(paths[3],spec.imported+"\n"+once(old(paths[3]),priorAppend,priorAppend.replace("] as const;",","+spec.profile+"] as const;")));
 let fixture=old(paths[4]);if(s.fixtureComment&&s.fixtureComment.from!==s.fixtureComment.to)fixture=once(fixture,s.fixtureComment.from,s.fixtureComment.to);
 fixture=once(fixture,"  "+JSON.stringify(last)+",\n] as const;","  "+JSON.stringify(last)+",\n  "+JSON.stringify(e.row)+",\n] as const;");
 fixture=once(fixture,"  "+JSON.stringify(last.name)+",\n] as const;","  "+JSON.stringify(last.name)+",\n  "+JSON.stringify(e.row.name)+",\n] as const;");
 replacements.set(paths[4],fixture);
 const suffix=rows=>"  expect(pilotRoster.slice(35).map(x=>x.name)).toEqual("+JSON.stringify(rows.slice(35).map(r=>r.name))+");";
 replacements.set(paths[5],once(old(paths[5]),suffix(base),suffix(final)));
 let nativeText=old(paths[0]);const array=literal(nativeText,/export const nativeSkills=\[[\s\S]*?\];/g)[0];
 check(native.every(x=>!new RegExp("\\b"+x+"\\b").test(nativeText)),"existing native skill symbol; conflict needs review");
 nativeText='import {'+native.join(",")+'} from "./'+p.path.split("/").at(-1)+'";\n'+once(nativeText,array,array.slice(0,-2)+","+native.join(",")+"];");
 replacements.set(paths[0],nativeText);
 const driverText=old(paths[6]),match=literal(driverText,/for\(const driver of (\[[^\n]+\])\)/g),drivers=JSON.parse(match[1]);
 check(unique(drivers)&&!drivers.includes(e.driver)&&drivers.every(driverName),"duplicate or invalid old driver list");
 const driverFingerprints=drivers.map(d=>{const path="tools/verify-"+d+".mjs";return {path,sha256:hash(old(path))}});
 replacements.set(paths[6],once(driverText,match[0],"for(const driver of "+JSON.stringify([...drivers,e.driver])+")"));
 const readCandidate=path=>replacements.get(path)??(path===p.path?binding:old(path));
 const config={specs:[spec],baselineRows:b.rows,baselineActive:b.active,baselineRosterSha256:b.rosterSha256,priorBindings:b.profiles.map(p=>[p.path,p.blob]),priorAppend,fixtureCommentFrom:s.fixtureComment?.from,fixtureCommentTo:s.fixtureComment?.to,registryImportPlacement:"file-start"};
 const checked=checkConfiguredAppend(old,readCandidate,s.scope,config);check(checked.passed,"original structure checker rejected plan: "+JSON.stringify(checked.errors));
 const edits=paths.map(path=>({path,beforeSha256:hash(old(path)),afterSha256:hash(replacements.get(path)),before:old(path),after:replacements.get(path)}));
 return {schema:"opensha-append-scaffold-plan/1",baseline:{commit:b.commit,tree:b.tree,rows:b.rows},manifestSha256:expectedManifestSha256,version:e.row.name,edits,driver:{path:driverPath,blob:e.driverBlob,commit:e.driverCommit},driverFingerprints,qualification:"structure-only; state/kernel/rules/driver body and historical tail guards require independent verification",behaviorApproved:false,applyAllowed:false,elapsedMs:performance.now()-began};
}
export function validateProposedFiles(plan,read){
 for(const e of plan.edits)check(hash(read(e.path))===e.afterSha256,"proposal file differs: "+e.path);
 for(const d of plan.driverFingerprints)check(hash(read(d.path))===d.sha256,"old mandatory driver changed/missing: "+d.path);
 check(blob(read(plan.driver.path))===plan.driver.blob,"new mandatory driver body differs");return true;
}
export function rollbackProposal(plan,read){
 for(const e of plan.edits)check(hash(read(e.path))===e.afterSha256,"changed plan output; refuse rollback overwrite: "+e.path);
 return plan.edits.map(e=>({path:e.path,expectedSha256:e.afterSha256,restoreSha256:e.beforeSha256,content:e.before}));
}
if(import.meta.main){try{
 const {values:v}=parseArgs({options:{root:{type:"string"},manifest:{type:"string"},"manifest-sha256":{type:"string"},"baseline-commit":{type:"string"},"baseline-tree":{type:"string"}}});
 const p=generate(v.root??".",readFileSync(v.manifest),v["manifest-sha256"],{currentBaselineCommit:v["baseline-commit"],currentBaselineTree:v["baseline-tree"]});
 console.log(JSON.stringify(p,null,2));
}catch(e){console.error(e.message);process.exitCode=1}}
