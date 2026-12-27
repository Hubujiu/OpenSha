import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
import {resolve} from "node:path";
import {performance} from "node:perf_hooks";

export const refs={"base":"803e829eca6afa61c1c884edd52223120c4918b4","failed":"f299dfdbe0c83a69130da26a17a61fcd911f805d","positive":"340148bf43dbdfbfe8a0a1863ba40377d64c230f","zhen":"173d257778f57f9a4d3a4833e645c5c0071be028","zhenSource":"cdd78a395da031a33bc16707a8542b3d50db311e","chun":"111ab29c1c29c81fd7dca59c2502c69ce8ae6bb5","chunSource":"65f039742f8de9929302607dd711c85a4a1025d7"};
const oldActive=["msgs-2828-classic","msgs-2762-classic","msgs-3986-classic","msgs-2048-classic","msgs-1065-classic","msgs-2153-classic","msgs-3101-classic","msgs-3004-classic","msgs-2797-classic","msgs-2468-classic","msgs-13406-classic","msgs-12409-classic","msgs-17464-classic","msgs-2973-classic","msgs-3670-classic","msgs-3990-classic","msgs-3998-classic","msgs-3956-classic","msgs-4084-classic","msgs-3776-classic","msgs-263-classic","msgs-3521-classic","msgs-3525-classic","msgs-3602-classic","msgs-3833-classic","msgs-3807-classic","msgs-2200-classic","msgs-13237-classic","msgs-4367-classic","msgs-4743-classic","msgs-1541-classic","msgs-3345-classic","msgs-3439-classic","msgs-2938-classic","msgs-13676-classic"];
const additions=[
 {skills:["msgs-4647-classic/sk-4644","msgs-4647-classic/sk-4645","msgs-4647-classic/sk-4646"],name:"msgs-4647-classic",hp:4,gender:"男",faction:"魏"},
 {skills:["msgs-1990-classic/sk-1991"],name:"msgs-1990-classic",hp:4,gender:"男",faction:"魏"},
];
const bindingPaths=[
 ["engine/abilities/h4b-mou-cao-binding.ts","81dec23321ead24c7503fac09e47c1434efcd3bc"],
 ["engine/abilities/h4b-ren.ts","b84396b5c17ad67463e1c837876dd1171c13a244"],
];
const count={baseline:0,mou:1,"mou-ren":2};
const generated="engine/generated.ts", registry="standard/hero-pilot.ts", fixture="tests/pilot-roster-contract.ts";
const guardedTests=["tests/caoang-pilot.test.ts","tests/h110-cohort.test.ts","tests/qingjian-migration.test.ts","tests/zhou-classic-pilot.test.ts","tests/hero-pilot.test.ts"];
const full=/^[a-f0-9]{40}$/;
const same=isDeepStrictEqual;
export const gitRead=(root,ref,path)=>execFileSync("git",["-C",root,"show",ref+":"+path],{encoding:"utf8",maxBuffer:32*1024*1024});
const git=(root,...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
const blob=text=>{const b=Buffer.from(text,"utf8");return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");};
const uniq=arr=>new Set(arr).size===arr.length;
function one(text,re,label){
 const matches=[...text.matchAll(re)];if(matches.length!==1)throw Error(label+" expected exactly one literal");return matches[0][1];
}
export function roster(source){return JSON.parse(one(source,/^export const pilotRoster = (\[.*\]) as const;$/gm,"generated pilotRoster"));}
function literalArray(source,name){
 const pattern=new RegExp("^"+name+" = \\[\\n([\\s\\S]*?)^\\] as const;$","gm");
 const body=one(source,pattern,name);
 return JSON.parse("["+body.trim().replace(/,\s*$/,"")+"]");
}
function block(source,marker){
 const start=source.indexOf(marker),end=source.indexOf("\n]);",start);
 if(start<0||end<0||source.indexOf(marker,start+1)>=0)throw Error("unsupported unique block "+marker);
 return source.slice(start,end+4);
}
function appendBlock(source,line){if(!source.endsWith("\n]);"))throw Error("invalid baseline block");return source.slice(0,-4)+"\n"+line+"\n]);";}
const registryMarker="export const pilotRegistry=heroRegistry([",activeMarker="const active=new Map<string,readonly string[]>([";
const oldH4="const h4Heroes=[...first,...batch2];";
const appendedLine=n=>'const appended=['+['{...mouCao,skills:mouCaoSkills}','{...renHero,skills:[renSkill]}'].slice(0,n).join(",")+'] as const;';
const activeAppend="  ...appended.map(h=>[h.versionKey,h.skills.map(s=>s.key)] as const),";
const registryAppend='  ...appended.map(h=>({versionKey:h.versionKey,name:h.name,version:"经典"})),';
const oldCount=/\bexpect\((?:pilotRegistry\.size|pilotKeys\.length)\)\.toBe\(\d+\)/;
const oldTail=/pilotRoster\.at\(-1\)\?\.name\)\.toBe\(xia\)/;
const fixedCall=/^  assertPilotRosterContract\(\);$/m;
const fixedFixturePath='import {assertPilotRosterContract} from "./pilot-roster-contract.ts";';
const requireFixtureBody=[
 "expect(pilotRoster).toEqual(expectedPilotRoster);",
 "expect(pilotKeys).toEqual(expectedActive);",
 "expect(pilotRegistry.size).toBe(expectedPilotRoster.length);",
 "expect(new Set(pilotKeys).size).toBe(expectedPilotRoster.length);",
 "expect(new Set(pilotRoster.map(h=>h.name)).size).toBe(expectedPilotRoster.length);",
 'expect(pilotRegistry.get(row.name)).toMatchObject({versionKey:row.name,version:"经典"});',
 'expect(pilotRegistry.get(row.name+"-alt")).toBe(undefined);',
 "expect(pilotRegistry.get(row.name)?.legacyName).toBe(undefined);",
];
function result(label,errors,extra={}){
 return {schema:"opensha-pilot-roster-preflight/1",scope:label,passed:errors.length===0,errors,qualification:"structure-only, not code/proof or hero signoff",...extra};
}
// readBaseline and readCandidate are narrow text readers; never eval TS.
function checkLegacy(readBaseline,readCandidate,scope){
 if(!Object.hasOwn(count,scope))throw Error("unknown exact scope");
 const n=count[scope],errs=[],bad=(code,path,detail)=>errs.push({code,path,detail}),req=(ok,code,path,detail)=>{if(!ok)bad(code,path,detail);};
 const inspect=(fn,code,path)=>{try{return fn()}catch(e){bad(code,path,String(e.message));return null;}};
 const old=inspect(()=>roster(readBaseline(generated)),"baseline-roster-invalid",generated);
 if(!old)return result(scope,errs);
 req(old.length===35&&uniq(old.map(r=>r.name))&&same(old.map(r=>r.name).sort(),[...oldActive].sort()),"baseline-not-exact-35",generated,"fixed baseline must contain exactly the pinned old key set");
 const expected=[...old,...additions.slice(0,n)],expActive=[...oldActive,...additions.slice(0,n).map(a=>a.name)];
 const actual=inspect(()=>roster(readCandidate(generated)),"generated-invalid",generated);
 if(actual){
   req(Array.isArray(actual)&&uniq(actual.map(r=>r.name)),"duplicate-generated-key",generated,"all version keys must be unique");
   req(same(actual.slice(0,35),old),"old-roster-prefix-changed",generated,"old exact 35 rows, skills, attributes and order must be retained");
   req(same(actual.slice(35),additions.slice(0,n)),"wrong-append-scope",generated,"append only exact declared rows and order, no extra or missing");
 }
 const orig=inspect(()=>readBaseline(registry),"baseline-registry-missing",registry),cur=inspect(()=>readCandidate(registry),"registry-missing",registry);
 if(orig&&cur){
   req(orig.includes(oldH4)&&cur.includes(oldH4),"old-h4-insertion",registry,"new versions must not be inserted into the old H4 cohort");
   for(const [mark,line,code] of [[registryMarker,registryAppend,"registry-order-changed"],[activeMarker,activeAppend,"active-order-changed"]]){
     inspect(()=>{const before=block(orig,mark),after=block(cur,mark);req(after===(n?appendBlock(before,line):before),code,registry,"preserve old mapping block byte-for-byte; append after old35");},code,registry);
   }
   if(n){
     req(cur.includes(appendedLine(n))&&cur.includes("const h4Pilots=[...h4Heroes,...appended];"),"scope-registration-structure",registry,"explicit appended scope and old profile list required");
     req(cur.includes("??h4Pilots.find(h=>h.versionKey===versionKey)")&&cur.includes("h4Pilots.some(h=>h.versionKey===versionKey)"),"scope-profile-not-bound",registry,"identity profile and five-seat eligibility must use the explicit appended set");
     // The only permitted downstream changes are the exact profile/eligibility references.
     const tail=s=>s.slice(s.indexOf("export const pilotKeys="));
     const expectedTail=tail(orig).replace("??h4Heroes.find(h=>h.versionKey===versionKey)","??h4Pilots.find(h=>h.versionKey===versionKey)").replace("h4Heroes.some(h=>h.versionKey===versionKey)","h4Pilots.some(h=>h.versionKey===versionKey)");
     req(tail(cur)===expectedTail,"other-registry-behavior-changed",registry,"this narrow preflight cannot approve unrelated behavior changes");
     let expectedSource=orig.replace(oldH4,'import {mouCao,mouCaoSkills} from "../engine/abilities/h4b-mou-cao-binding.ts";\n'+oldH4+(n===2?'\nimport {renHero,renSkill} from "../engine/abilities/h4b-ren.ts";':'')+'\n'+appendedLine(n)+'\nconst h4Pilots=[...h4Heroes,...appended];');
     for(const [mark,line] of [[registryMarker,registryAppend],[activeMarker,activeAppend]]){
       const before=block(expectedSource,mark);expectedSource=expectedSource.replace(before,appendBlock(before,line));
     }
     expectedSource=expectedSource.slice(0,expectedSource.indexOf("export const pilotKeys="))+expectedTail;
     req(cur===expectedSource,"unrecognized-registry-source",registry,"this preflight recognizes only the exact append-only edit; any other source change needs review");
   }else req(cur===orig,"baseline-registry-changed",registry,"baseline control must preserve exact registry source");
 }
 for(const [path,expectedSha] of bindingPaths.slice(0,n))inspect(()=>req(blob(readCandidate(path))===expectedSha,"binding-bytes-changed",path,"exact producer binding expected"),"binding-missing",path);
 for(const path of guardedTests){
   const text=inspect(()=>readCandidate(path),"test-missing",path);if(text===null)continue;
   if(!n){req(text===readBaseline(path),"baseline-test-changed",path,"baseline control exact test source");continue;}
   req(!oldCount.test(text),"stale-total-35",path,"historical scalar total is invalid after append");
   req(!oldTail.test(text),"stale-qingjian-tail",path,"Qingjian is frozen index34, not last after append");
   req(text.includes(fixedFixturePath)&&fixedCall.test(text),"missing-strict-roster-fixture",path,"keep exact full-roster contract in historical test");
 }
 if(n){
   const f=inspect(()=>readCandidate(fixture),"fixture-missing",fixture);
   if(f){
     inspect(()=>req(same(literalArray(f,"export const expectedPilotRoster"),expected),"fixture-roster-mismatch",fixture,"independent exact expected rows required"),"fixture-invalid",fixture);
     inspect(()=>req(same(literalArray(f,"const expectedActive"),expActive),"fixture-active-mismatch",fixture,"fixed old active order and declared new IDs required"),"fixture-invalid",fixture);
     req(requireFixtureBody.every(line=>f.includes("  "+line)||f.includes("    "+line)),"fixture-assertions-missing",fixture,"keep exact arrays, uniqueness, and full lookup checks");
   }
 }
 return result(scope,errs,{baselineRows:old.length,candidateRows:actual?.length??null,expectedRows:expected.length});
}

// Explicitly approved append-only scope from the actually verified 37-version
// baseline. Old paths above are unchanged and remain negative/positive controls.
const zhen={row:{skills:["msgs-12405-classic/sk-12406","msgs-12405-classic/sk-12407"],name:"msgs-12405-classic",hp:3,gender:"女",faction:"魏"},
 binding:["engine/abilities/h4b-zhen-binding.ts","2b3d04f9547528ca61da1f0cd3d4dcc65ce5431d"],source:refs.zhenSource,
 imported:'import {zhenHero,luoSkill,qingguoSkill} from "../engine/abilities/h4b-zhen-binding.ts";',
 profile:"{...zhenHero,skills:[luoSkill,qingguoSkill]}"};
const chun={row:{skills:["msgs-2475-classic/sk-2476"],name:"msgs-2475-classic",hp:4,gender:"男",faction:"魏"},
 binding:["engine/abilities/h4b-chun-binding.ts","abba7b68f5dcdf5d5ada5705cd6a7cd1b39c9590"],source:refs.chunSource,
 patch:{path:"docs/tasks/hero-bundles/patches/H4B-cao-chun-f54ab7f.patch",sha256:"666343cc9fc97f492fad0c9b7f7e1571d87e2bb187c0f6e985dc22c04e8c50f3"},
 imported:'import {chunHero,chunSkill} from "../engine/abilities/h4b-chun-binding.ts";',
 profile:"{...chunHero,skills:[chunSkill]}"};
const extensionScopes=Object.freeze({"i37-zhen":Object.freeze([zhen]),"i37-zhen-chun":Object.freeze([zhen,chun])});
export function patchFile(source,path){
 const prefix="diff --git a/"+path+" b/"+path+"\n",matches=source.split(prefix);
 if(matches.length!==2)throw Error("exact producer patch file required");
 const section=matches[1].split(/^diff --git /m)[0],lines=section.split("\n");
 if(!lines.some(x=>x.startsWith("new file mode "))||!lines.includes("--- /dev/null"))throw Error("not an independent added source file");
 const i=lines.findIndex(x=>/^@@ -0,0 \+1,\d+ @@$/.test(x));
 if(i<0)throw Error("unsupported added file patch");
 const n=Number(lines[i].match(/\+1,(\d+)/)[1]),body=lines.slice(i+1);
 while(body.at(-1)==="")body.pop();
 if(body.length!==n||body.some(x=>!x.startsWith("+")))throw Error("unexpected added source patch contents");
 return body.map(x=>x.slice(1)).join("\n")+"\n";
}

const formalRoster="formal/OpenSha/Roster.lean";
const prefix37Active=[...oldActive,...additions.map(r=>r.name)];
const previousFixtureComment="// Fixed 35-row verified I3 prefix bf10c65, plus the two explicitly proposed\n// producer versions. Intentionally independent of the runtime registry.";
const newFixtureComment="// Fixed 35-row verified I3 prefix bf10c65, plus the two verified cumulative and one proposed producer versions. Intentionally independent of the runtime registry.";
const oldAppend='const appended=[{...mouCao,skills:mouCaoSkills},{...renHero,skills:[renSkill]}] as const;';
function uniqueReplace(source,needle,replacement){
 if(source.split(needle).length!==2)throw Error("expected one pinned span: "+needle.slice(0,100));return source.replace(needle,replacement);
}
const genLine=rows=>"export const pilotRoster = "+JSON.stringify(rows)+" as const;";
const leanRow=r=>"  ⟨"+JSON.stringify(r.name)+","+JSON.stringify(r.faction)+","+JSON.stringify(r.gender)+","+r.hp+","+JSON.stringify(r.skills)+"⟩";
const tail37=additions.at(-1);
export function checkConfiguredAppend(readBaseline,readCandidate,scope,config){
 const {specs,baselineRows,baselineActive,priorBindings,priorAppend,fixtureCommentFrom,fixtureCommentTo,baselineRosterSha256,verifiedSuffix,registryImportPlacement}=config;
 const errs=[],bad=(code,path,detail)=>errs.push({code,path,detail}),req=(ok,code,path,detail)=>{if(!ok)bad(code,path,detail);};
 const inspect=(fn,code,path)=>{try{return fn()}catch(e){bad(code,path,String(e.message));return null;}};
 const base=inspect(()=>roster(readBaseline(generated)),"baseline37-invalid",generated);
 if(!base)return result(scope,errs);
 req(base.length===baselineRows&&uniq(base.map(r=>r.name))&&same(base.map(r=>r.name).sort(),[...baselineActive].sort())&&(!verifiedSuffix||same(base.slice(35),verifiedSuffix))&&(!baselineRosterSha256||createHash("sha256").update(JSON.stringify(base)).digest("hex")===baselineRosterSha256),"baseline37-not-exact",generated,"old verified baseline exact keys and declared roster fingerprint required");
 const lastPrevious=base.at(-1);
 const newRows=specs.map(s=>s.row),final=[...base,...newRows],finalActive=[...baselineActive,...newRows.map(r=>r.name)];
 req(uniq(final.map(r=>r.name)),"duplicate-declared-scope",generated,"manifest additions must be distinct from baseline");
 const actual=inspect(()=>roster(readCandidate(generated)),"generated-invalid",generated);
 if(actual){
  req(uniq(actual.map(r=>r.name)),"duplicate-generated-key",generated,"unique complete candidate keys required");
  req(same(actual.slice(0,baselineRows),base),"old37-roster-prefix-changed",generated,"all exact old rows and their order are immutable");
  req(same(actual.slice(baselineRows),newRows),"wrong-append-scope",generated,"only declared exact row(s) in order");
  inspect(()=>req(readCandidate(generated)===uniqueReplace(readBaseline(generated),genLine(base),genLine(final)),"other-generated-source-changed",generated,"only append generated roster row(s)"),"generated-unsupported-structure",generated);
 }
 inspect(()=>{
  const previous=readBaseline(formalRoster),last=leanRow(lastPrevious)+"]";
  const newTail=leanRow(lastPrevious)+",\n"+newRows.map(leanRow).join(",\n")+"]";
  req(readCandidate(formalRoster)===uniqueReplace(previous,last,newTail),"lean-roster-not-append-only",formalRoster,"preserve exact Lean 37-row prefix and append same declared rows");
 },"lean-roster-invalid",formalRoster);
 inspect(()=>{
  const old=readBaseline(registry),next=readCandidate(registry);
  const newAppend=priorAppend.replace("] as const;",","+specs.map(s=>s.profile).join(",")+"] as const;");
  const imports=specs.map(s=>s.imported).join("\n")+"\n";
  const withImports=registryImportPlacement==="file-start"?imports+old:uniqueReplace(old,oldH4,imports+oldH4);
  req(next===uniqueReplace(withImports,priorAppend,newAppend),"registry37-not-append-only",registry,"preserve all old registry/active order and mode/profile checks, append exact new binding only");
 },"registry37-invalid",registry);
 for(const [path,sha] of [...priorBindings,...specs.map(s=>s.binding)])inspect(()=>req(blob(readCandidate(path))===sha,"binding-bytes-changed",path,"exact producer binding expected"),"binding-missing",path);
 inspect(()=>{
  const old=readBaseline(fixture),next=readCandidate(fixture);
  req(same(literalArray(old,"export const expectedPilotRoster"),base)&&same(literalArray(old,"const expectedActive"),baselineActive),"baseline37-fixture-invalid",fixture,"old independent fixture must match exact verified baseline");
  req(same(literalArray(next,"export const expectedPilotRoster"),final)&&same(literalArray(next,"const expectedActive"),finalActive),"fixture37-mismatch",fixture,"keep every old row/active order and append exact declared keys");
  let expected=old;
  if(fixtureCommentFrom!==fixtureCommentTo)expected=uniqueReplace(expected,fixtureCommentFrom,fixtureCommentTo);
  expected=uniqueReplace(expected,"  "+JSON.stringify(lastPrevious)+",\n] as const;","  "+JSON.stringify(lastPrevious)+",\n"+newRows.map(r=>"  "+JSON.stringify(r)+",").join("\n")+"\n] as const;");
  expected=uniqueReplace(expected,"  "+JSON.stringify(lastPrevious.name)+",\n] as const;","  "+JSON.stringify(lastPrevious.name)+",\n"+newRows.map(r=>"  "+JSON.stringify(r.name)+",").join("\n")+"\n] as const;");
  req(next===expected,"fixture37-nonappend-edit",fixture,"do not weaken any previous fixture assertion");
 },"fixture37-invalid",fixture);
 for(const path of guardedTests)inspect(()=>{
  let expected=readBaseline(path);
  if(path==="tests/qingjian-migration.test.ts"){
   const before="  expect(pilotRoster.slice(35).map(x=>x.name)).toEqual("+JSON.stringify(base.slice(35).map(r=>r.name))+");";
   const after="  expect(pilotRoster.slice(35).map(x=>x.name)).toEqual("+JSON.stringify([...base.slice(35),...newRows].map(r=>r.name))+");";
   expected=uniqueReplace(expected,before,after);
  }
  const text=readCandidate(path);
  req(text===expected,"old37-test-changed",path,"all old behavior tests remain exact; only exact cumulative suffix assertion may extend");
  req(!oldCount.test(text)&&!oldTail.test(text)&&text.includes(fixedFixturePath)&&fixedCall.test(text),"old37-test-contract-missing",path,"strict previous contract must remain");
 },"old37-test-invalid",path);
 return result(scope,errs,{baselineRows:base.length,candidateRows:actual?.length??null,expectedRows:final.length});
}
function check37(readBaseline,readCandidate,scope){return checkConfiguredAppend(readBaseline,readCandidate,scope,{specs:extensionScopes[scope],baselineRows:37,baselineActive:prefix37Active,priorBindings:bindingPaths,priorAppend:oldAppend,fixtureCommentFrom:previousFixtureComment,fixtureCommentTo:newFixtureComment,verifiedSuffix:additions});}
export function check(readBaseline,readCandidate,scope){
 return Object.hasOwn(extensionScopes,scope)?check37(readBaseline,readCandidate,scope):checkLegacy(readBaseline,readCandidate,scope);
}

export function run(root,candidate,scope,checkout){
 if(!full.test(candidate)||!full.test(refs.base)||checkout!==undefined&&!full.test(checkout))throw Error("full immutable commit SHA required");
 const started=performance.now(),baselineRef=Object.hasOwn(extensionScopes,scope)?refs.positive:refs.base,baseRead=path=>gitRead(root,baselineRef,path),read=path=>gitRead(root,candidate,path);
 const report=check(baseRead,read,scope);
 const headTree=git(root,"rev-parse",candidate+"^{tree}"),baseTree=git(root,"rev-parse",baselineRef+"^{tree}");
 report.git={baseline:baselineRef,baselineTree:baseTree,head:candidate,headTree,checkout:null};
 if(Object.hasOwn(extensionScopes,scope)){
   report.producerBindings=[];
   for(const spec of extensionScopes[scope]){
     const [path,sha]=spec.binding;let observed=null;
     try{
       if(spec.patch){const raw=gitRead(root,spec.source,spec.patch.path);if(createHash("sha256").update(raw).digest("hex")!==spec.patch.sha256)throw Error("producer patch SHA mismatch");observed=blob(patchFile(raw,path));}
       else observed=blob(gitRead(root,spec.source,path));
     }catch{}
     report.producerBindings.push({commit:spec.source,path,expectedBlob:sha,observedBlob:observed,...(spec.patch?{sourcePatch:spec.patch}:{})});
     if(observed!==sha){report.errors.push({code:"producer-binding-source-mismatch",path,detail:"fixed independent production binding missing or differs"});report.passed=false;}
   }
 }
 if(checkout){
   const tree=git(root,"rev-parse",checkout+"^{tree}");
   let ancestor=true;try{git(root,"merge-base","--is-ancestor",candidate,checkout);}catch{ancestor=false;}
   report.git.checkout={commit:checkout,tree,headAncestor:ancestor,treeEqualsHead:tree===headTree};
   if(!ancestor||tree!==headTree){report.errors.push({code:"checkout-head-tree-mismatch",path:"git",detail:"CI checkout is not the identical candidate tree; refuse to relay structure proof"});report.passed=false;}
 }
 report.elapsedMs=Number((performance.now()-started).toFixed(3));
 return report;
}
function main(args){
 const opt={};for(let i=0;i<args.length;i+=2){if(!["--root","--head","--scope","--checkout"].includes(args[i])||!args[i+1]||opt[args[i]])throw Error("invalid arguments");opt[args[i]]=args[i+1];}
 const out=run(resolve(opt["--root"]??"."),opt["--head"],opt["--scope"],opt["--checkout"]);console.log(JSON.stringify(out,null,2));process.exitCode=out.passed?0:2;
}
if(import.meta.main)try{main(process.argv.slice(2))}catch(e){console.error(String(e.message));process.exitCode=2;}
