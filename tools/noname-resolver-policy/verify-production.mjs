// SPDX-License-Identifier: GPL-3.0-only
// Read-only candidate generation for an explicitly selected, actually observed production source site.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {PIN,SOURCE,buildPolicy} from "./source-bound-policy.mjs";
const [root,generated,expectedSha256,expectedSite,out]=process.argv.slice(2);
assert.ok(root&&generated&&expectedSha256&&expectedSite&&out,"usage: verify-production.mjs pinned-source-root exact-generated-js expected-build-sha256 actual-observed-site output.json");
const tree=execFileSync("git",["-C",root,"rev-parse",PIN+"^{tree}"],{encoding:"utf8",env:{...process.env,GIT_NO_LAZY_FETCH:"1"}}).trim();
assert.equal(tree,"295b698d6407be077fbb1d3b25c6d5237e4f1490");
const ts=createRequire(path.join(path.resolve(root),"packages/jit/package.json"))("typescript");assert.equal(ts.version,"5.9.3");
const candidate=buildPolicy(ts,{sourceBytes:fs.readFileSync(path.join(root,SOURCE.path)),generatedBytes:fs.readFileSync(generated),expectedGeneratedSha256:expectedSha256,webPath:"/noname/library/init/index.js",mode:"production-candidate",expectedSite});
fs.writeFileSync(out,JSON.stringify(candidate,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({mode:candidate.mode,site:candidate.generated.site,source:candidate.source,generatedSha256:candidate.generated.sha256,activation:candidate.activation,productionAccepted:false}));
