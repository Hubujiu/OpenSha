// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import {SOURCE,original,scan,buildPolicy,sha256} from "./source-bound-policy.mjs";
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]),flag=process.argv[4];assert.ok(root&&out);
const ts=createRequire(path.join(root,"packages/jit/package.json"))("typescript");assert.equal(ts.version,"5.9.3");
const appRequire=createRequire(path.join(root,"apps/core/package.json"));
const viteModule=await import(pathToFileURL(appRequire.resolve("vite")).href);
const vite=viteModule.build?viteModule:viteModule.default;
assert.equal(vite.version,"7.3.1");
const sourceBytes=fs.readFileSync(path.join(root,SOURCE.path)),x=original(ts,sourceBytes);
const inputDir=path.join(root,"apps/core/resolver-policy-input");
const entry=path.join(inputDir,"native-generated-resolver.js");
const input="// Original Noname GPL-3.0 resolver expression, source-bound fixture wrapper.\nexport function sourceLayoutDelay(){\n return "+x.expression+";\n}\n";
if(flag!=="--verify-only"){
 fs.mkdirSync(inputDir);fs.writeFileSync(entry,input,{flag:"wx"});
 assert.ok(!fs.existsSync(out),"fresh generated fixture directory");
 await vite.build({configFile:false,root:inputDir,publicDir:false,build:{target:["chrome91","safari16.4"],sourcemap:false,minify:false,outDir:out,emptyOutDir:false,rollupOptions:{input:entry,preserveEntrySignatures:"strict",treeshake:false,output:{preserveModules:true,preserveModulesRoot:inputDir,entryFileNames:"[name].js",chunkFileNames:"[name].js",assetFileNames:"[name][extname]"}}}});
 // Separate actual Vite source-module transform (not the full production bundle and not executed).
 const transformed=await vite.transformWithEsbuild(sourceBytes.toString("utf8"),"noname/library/init/index.js",{loader:"js",target:["chrome91","safari16.4"],minify:false,sourcemap:false});
 fs.writeFileSync(path.join(out,"transformed-library-init.proof.js"),transformed.code,{flag:"wx"});
}else assert.equal(fs.readFileSync(entry,"utf8"),input,"source fixture wrapper changed");
const generatedBytes=fs.readFileSync(path.join(out,"native-generated-resolver.js"));
const fixture={sourceBytes,generatedBytes,expectedGeneratedSha256:sha256(generatedBytes),webPath:"/native-generated-resolver.js",mode:"source-expression-fixture"};
const policy=buildPolicy(ts,fixture),policyText=JSON.stringify(policy,null,2)+"\n";
const generatedProductionBytes=fs.readFileSync(path.join(out,"transformed-library-init.proof.js"));
const mapped=scan(ts,generatedProductionBytes.toString("utf8")).filter(y=>JSON.stringify(y.shape)===JSON.stringify(x.shape)&&JSON.stringify(y.context)===JSON.stringify(x.context));
assert.equal(mapped.length,1,"source-module transform fixture did not retain unique lexical context");
const mappedSite="/noname/library/init/index.js:"+mapped[0].site.line+":"+mapped[0].site.column;
const production={sourceBytes,generatedBytes:generatedProductionBytes,expectedGeneratedSha256:sha256(generatedProductionBytes),webPath:"/noname/library/init/index.js",mode:"production-candidate",expectedSite:mappedSite};
const candidate=buildPolicy(ts,production);
const candidateText=JSON.stringify({qualification:"actual Vite transform fixture only, not full production build or execution",...candidate},null,2)+"\n";
for(const [file,text] of [["resolver-policy.json",policyText],["production-transform-candidate.json",candidateText]]){
 const p=path.join(out,file);if(flag==="--verify-only")assert.equal(fs.readFileSync(p,"utf8"),text,"generated policy changed");else fs.writeFileSync(p,text,{flag:"wx"});
}
let negatives=0;
const rejects=(f,regex)=>{assert.throws(f,regex);negatives++;};
rejects(()=>buildPolicy(ts,{...fixture,sourceBytes:Buffer.from("wrong source")}),/original Git blob mismatch/);
rejects(()=>buildPolicy(ts,{...fixture,anchor:{...SOURCE,range:{...SOURCE.range,startLine:373}}}),/unknown original source anchor/);
rejects(()=>buildPolicy(ts,{...fixture,expectedGeneratedSha256:"0".repeat(64)}),/generated artifact digest mismatch/);
rejects(()=>buildPolicy(ts,{...fixture,expectedSite:"/native-generated-resolver.js:1:1"}),/generated callsite mismatch/);
rejects(()=>buildPolicy(ts,{...fixture,webPath:"/wrong.js"}),/unexpected generated artifact path/);
const dup=Buffer.from(generatedBytes.toString("utf8")+"\nfunction sourceLayoutDelay(){return new Promise(resolve=>setTimeout(resolve,500));}\n");
rejects(()=>buildPolicy(ts,{...fixture,generatedBytes:dup,expectedGeneratedSha256:sha256(dup)}),/absent or ambiguous/);
rejects(()=>buildPolicy(ts,{...production,expectedSite:null}),/production site must be explicitly supplied/);
const renamed=Buffer.from(generatedProductionBytes.toString("utf8").replace(/\blayout\(layout, nosave\)/,"layoutOther(layout, nosave)"));
assert.notEqual(sha256(renamed),production.expectedGeneratedSha256,"transformed method context mutation absent");
rejects(()=>buildPolicy(ts,{...production,generatedBytes:renamed,expectedGeneratedSha256:sha256(renamed)}),/absent or ambiguous/);
for(const text of ["function f(Promise){return new Promise(resolve=>setTimeout(resolve,500));}","function f(setTimeout){return new Promise(resolve=>setTimeout(resolve,500));}","new Promise(resolve=>setTimeout(other,500));","new Promise(resolve=>{setTimeout(resolve,500);});"]){assert.equal(scan(ts,text).length,0);negatives++;}
console.log(JSON.stringify({staticNegativeControls:negatives,typeScript:ts.version,vite:vite.version,fixturePolicySha256:sha256(policyText),fixturePolicy:policy,productionTransformCandidate:candidate,fullApp:false,productionAccepted:false}));
