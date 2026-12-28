import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gitRead,checkConfiguredAppend} from "./index.mjs";
import {generate,hash,validateProposedFiles,rollbackProposal,paths} from "./scaffold.mjs";
const root=process.env.OPEN_SHA_FIXTURE_REPO??".";
const configs=[
 ["yue", "9e128dde8909271dd65cae3763f6bec0de022b0d","f050c1971d1f78152cc6434f11a1f87c9933a024","21e2fdea4113103659956a497bf85e0003de4d6e"],
 ["guan","21e2fdea4113103659956a497bf85e0003de4d6e","4f16987e805b64f2f9b454218b3234360fed6ca8","0e4568f17958e603f9d4dda75afa1f97fb6c429a"]
];
const pins={yue:"57e6cf7e6a23d4a9c7988dd8175280467661ae1c6af68ea43b1134d0ec195838",guan:"e90715662d851d14f44da50a429facbb4fdcbe11323c70fefb0a18b46198a508"};
const fixture=name=>readFileSync(new URL("./scaffold-fixtures/"+name+".json",import.meta.url));
const make=([name,b,t,c],bytes=fixture(name),pin=pins[name],cur={currentBaselineCommit:b,currentBaselineTree:t})=>generate(root,bytes,pin,cur);
for(const config of configs)test("exact configured append "+config[0],()=>{
 const [name,b,t,c]=config,p=make(config),read=path=>gitRead(root,c,path);
 assert.equal(p.edits.length,7);assert.equal(p.behaviorApproved,false);assert.equal(p.applyAllowed,false);
 assert.ok(validateProposedFiles(p,read));
 const reverse=rollbackProposal(p,read);for(const e of reverse)assert.equal(e.content,gitRead(root,b,e.path));
 console.log("SCAFFOLD_RESULT "+JSON.stringify({case:name,base:b,candidate:c,files:p.edits.length,oldDrivers:p.driverFingerprints.length,elapsedMs:p.elapsedMs,candidateExact:true,behaviorApproved:false}));
 assert.throws(()=>validateProposedFiles(p,path=>path===paths[1]?read(path).replace("msgs-3986-classic","msgs-3986-alt"):read(path)));
 assert.throws(()=>validateProposedFiles(p,path=>path===p.driverFingerprints[0].path?"":read(path)));
 assert.throws(()=>validateProposedFiles(p,path=>path===p.driver.path?"fake mandatory body":read(path)));
 assert.throws(()=>validateProposedFiles(p,path=>path===paths[6]?read(path).replace('"windows",',""):read(path)));
 assert.throws(()=>rollbackProposal(p,path=>path===paths[0]?read(path)+"\n":read(path)));
});
test("stale, duplicate, unapproved, fake bound and multi-candidate inputs refuse",()=>{
 const c=configs[0],raw=fixture("yue");
 assert.throws(()=>make(c,raw,"0".repeat(64)));
 assert.throws(()=>make(c,raw,hash(raw),{currentBaselineCommit:c[1],currentBaselineTree:"0".repeat(40)}));
 for(const mutate of [
  m=>m.entries[0].row.name="msgs-2224-guozhan",
  m=>m.entries[0].revision++,
  m=>m.entries[0].bindingCommit=c[1],
  m=>m.entries[0].printedSymbols=["fakeSymbol"],
  m=>m.entries[0].row.name="msgs-1556-classic",
  m=>m.entries.push(m.entries[0]),
  m=>m.entries[0].driverBlob="0".repeat(40),
  m=>m.scopeSha256="0".repeat(64)
 ]){const m=JSON.parse(raw);mutate(m);assert.throws(()=>make(c,Buffer.from(JSON.stringify(m)),hash(Buffer.from(JSON.stringify(m)))));}
 const m=JSON.parse(fixture("guan"));m.entries[0].derived=[];assert.throws(()=>make(configs[1],Buffer.from(JSON.stringify(m)),hash(Buffer.from(JSON.stringify(m)))));
 const swapped=JSON.parse(fixture("guan"));swapped.entries[0].printedSymbols.reverse();const bad=Buffer.from(JSON.stringify(swapped));assert.throws(()=>make(configs[1],bad,hash(bad)));
});

test("isolated Guan88f0 retains exact base52 structure except known Lean indent",()=>{
 const source="88f0d6f5d11f2d0a61a025003447b527bbb021c4",base=configs[0][1],old=p=>gitRead(root,base,p),cur=p=>gitRead(root,source,p);
 const y=JSON.parse(gitRead(root,"5ebcce89aaf856ad8df8f977307facfb0fab8436","docs/tasks/hero-bundles/i52-yue-structural-scope.json")),g=JSON.parse(fixture("guan"));
 const b=y.baseline,e=g.entries[0],p=b.profiles;
 const priorAppend="const appended=["+p.map(x=>"{..."+(x.alias??x.hero)+",skills:"+(x.skills.collection??"["+x.skills.symbols.map(s=>x.skillAliases?.find(z=>z.symbol===s)?.alias??s).join(",")+"]")+"}").join(",")+"] as const;";
 const spec={row:e.row,binding:["engine/abilities/guan-binding.ts","34f06d740809c69056ebd7a78312e33ca108456a"],imported:'import {guanHero} from "../engine/abilities/guan-binding.ts";',profile:"guanHero"};
 const config={specs:[spec],baselineRows:b.rows,baselineActive:b.active,baselineRosterSha256:b.rosterSha256,priorBindings:p.map(x=>[x.path,x.blob]),priorAppend,fixtureCommentFrom:y.fixtureComment.from,fixtureCommentTo:y.fixtureComment.to,registryImportPlacement:"file-start"};
 const raw=checkConfiguredAppend(old,cur,"isolated-guan-comparison",config);
 assert.deepEqual(raw.errors.map(x=>x.code),["lean-roster-not-append-only"]);
 const normalized=path=>path==="formal/OpenSha/Roster.lean"?cur(path).replace('\n⟨"msgs-3120-classic"','\n  ⟨"msgs-3120-classic"'):cur(path);
 assert.equal(checkConfiguredAppend(old,normalized,"isolated-guan-indent-only",config).passed,true);
 const driverLine=s=>[...s.matchAll(/for\(const driver of (\[[^\n]+\])\)/g)][0][1];
 assert.deepEqual(JSON.parse(driverLine(cur("tools/verify.mjs"))),[...JSON.parse(driverLine(old("tools/verify.mjs"))),"guan"]);
 assert.ok(cur("engine/abilities/pilot-contract.ts").startsWith('import {zhengrong,hongju,qingce} from "./guan-binding.ts";\n'));
 assert.ok(cur("engine/abilities/pilot-contract.ts").includes("jieDaiRide,jieDaiAmbush,zhengrong,hongju,qingce];"));
 console.log("SCAFFOLD_INDEPENDENT_GUAN "+JSON.stringify({source,base,canonicalizedComparisonOnly:true,knownDifference:"Lean indentation",bodyApproved:false}));
});
