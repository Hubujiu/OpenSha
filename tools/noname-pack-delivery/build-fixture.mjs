// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
const [nativeRoot,distArg,flag]=process.argv.slice(2);assert.ok(nativeRoot&&distArg);
const root=path.resolve(nativeRoot),core=path.join(root,"apps/core"),dist=path.resolve(distArg);
const hash=(a,b)=>createHash(a).update(b).digest("hex"),sha=b=>hash("sha256",b),gitBlob=b=>hash("sha1",Buffer.concat([Buffer.from("blob "+b.length+"\0"),b]));
const sourceLock=fs.readFileSync(new URL("./source-lock.json",import.meta.url));
const source=fs.readFileSync(path.join(core,"noname/init/index.ts"));assert.equal(gitBlob(source),"60c482a4c2307dddf9243f9de8d18424d2b16517");
const lines=source.toString("utf8").split("\n");
const loop=lines.slice(354,357).join("\n"),barrier=lines[361],wait=lines.slice(363,371).join("\n");
assert.ok(loop.includes("toLoad.push(importCharacterPack(characterPack));")&&barrier.includes("await Promise.allSettled(toLoad)")&&wait.includes("delete _status.importing"));
const wrapper="// Fixed original GPL-3.0 boot concurrency fragments; omitted other packs/rank explicitly fixture.\nexport async function loadSelected(config,importCharacterPack,_status){\n const toLoad=[];\n"+loop+"\n"+barrier+"\n"+wait+"\n}\n";
const anchor={source:"apps/core/noname/init/index.ts",blob:gitBlob(source),loop:{lines:[355,357],sha256:sha(loop)},barrier:{line:362,sha256:sha(barrier)},importing:{lines:[364,371],sha256:sha(wait)},wrapperSha256:sha(wrapper)};
const probe=fs.readFileSync(new URL("./browser-probe.mjs",import.meta.url),"utf8");
const files=()=>{const out=[];function visit(dir,rel=""){for(const name of fs.readdirSync(dir).sort()){const p=path.join(dir,name),r=rel?rel+"/"+name:name,stat=fs.lstatSync(p);assert.ok(!stat.isSymbolicLink());if(stat.isDirectory())visit(p,r);else if(r!=="artifact-lock.json"){assert.ok(/\.(?:js|mjs|css|html|json)$/.test(r),"unexpected non-code build artifact "+r);const b=fs.readFileSync(p);out.push({path:"/"+r,sha256:sha(b),bytes:b.length});}}}visit(dist);return out;};
if(flag!=="--verify-only"){
 assert.ok(!fs.existsSync(dist));fs.writeFileSync(path.join(core,"pack-load-source.mjs"),wrapper,{flag:"wx"});fs.writeFileSync(path.join(core,"pack-probe.mjs"),probe,{flag:"wx"});
 const req=createRequire(path.join(core,"package.json")),v=await import(pathToFileURL(req.resolve("vite")).href),vite=v.build?v:v.default;assert.equal(vite.version,"7.3.1");
 const configFile=path.join(core,"vite.config.ts"),target=["chrome91","safari16.4"];
 await vite.build({root:core,configFile,publicDir:false,build:{target,sourcemap:false,minify:false,outDir:dist,emptyOutDir:false,rollupOptions:{preserveEntrySignatures:"strict",treeshake:false,external:["vue"],input:{noname:path.join(core,"noname.js"),"pack-probe":path.join(core,"pack-probe.mjs")},output:{preserveModules:true,preserveModulesRoot:core,entryFileNames:"[name].js",chunkFileNames:"[name].js",assetFileNames:"[name][extname]"},onwarn(w,warn){if(w.code!=="CYCLIC_CROSS_CHUNK_REEXPORT")warn(w);}}}});
 await vite.build({root:core,configFile,publicDir:false,build:{target,sourcemap:false,minify:false,outDir:path.join(dist,"character"),emptyOutDir:false,rollupOptions:{preserveEntrySignatures:"strict",treeshake:true,external:["noname","vue","pinyin-pro","dedent"],input:{xianding:path.join(core,"character/xianding/index.js"),sixiang:path.join(core,"character/sixiang/index.js")},output:{preserveModules:false,entryFileNames:"[name].js",chunkFileNames:"[name].js",assetFileNames:"[name][extname]"},onwarn(w,warn){if(w.code!=="CYCLIC_CROSS_CHUNK_REEXPORT")warn(w);}}}});
 const all=files(),find=(suffix)=>all.filter(f=>f.path.endsWith(suffix)).map(f=>f.path);
 const vue=find("/vue/dist/vue.esm-browser.js");assert.equal(vue.length,1,"expected actual compiled Vue artifact");
 const imports={noname:"/noname.js",vue:vue[0]};
 for(const [key,suffix] of [["pinyin-pro","/pinyin-pro/dist/index.js"],["dedent","/dedent/dist/dedent.mjs"]]){const found=find(suffix);if(found.length===1)imports[key]=found[0];}
 for(const p of ["/noname.js","/pack-probe.js","/character/xianding.js","/character/sixiang.js"])assert.ok(all.some(f=>f.path===p),p);
 fs.writeFileSync(path.join(dist,"index.html"),"<!doctype html><meta charset=utf-8><script type=importmap>"+JSON.stringify({imports})+"</script><script type=module src=/pack-probe.js></script>",{flag:"wx"});
}else{assert.equal(fs.readFileSync(path.join(core,"pack-load-source.mjs"),"utf8"),wrapper);assert.equal(fs.readFileSync(path.join(core,"pack-probe.mjs"),"utf8"),probe);}
const artifact={schema:"opensha-noname-pack-artifact-lock/1",upstream:"8bacf20aa4be118c50b573678a53b12bf7e34280",tree:"295b698d6407be077fbb1d3b25c6d5237e4f1490",sourceLockSha256:sha(sourceLock),loaderAnchor:anchor,packSource:[{name:"xianding",index:"461b664b0f8dbc9e882bdd8a6741193c5847a454",translate:"8057d9aedaaeecb430521bc30d543024d0933bc8",getter:"dclaoyan"},{name:"sixiang",index:"be08c6f68b8e354b7a752e47dedec1b66a1b57ca",translate:"d82b8d7e5b1e105a08e04d2cff5d67d6511477e6",getter:"std_nanhualaoxian"}],files:files()};
const lock=JSON.stringify(artifact,null,2)+"\n",lockPath=path.join(dist,"artifact-lock.json");
if(flag==="--verify-only")assert.equal(fs.readFileSync(lockPath,"utf8"),lock,"generated artifact lock changed");
else fs.writeFileSync(lockPath,lock,{flag:"wx"});
console.log(JSON.stringify({artifactLockSha256:sha(lock),sourceLockSha256:artifact.sourceLockSha256,loaderAnchor:anchor,files:artifact.files.length,packArtifacts:artifact.files.filter(x=>x.path.startsWith("/character/")),fullApplicationBootstrap:false}));
