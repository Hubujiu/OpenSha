// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const root=process.argv[2],verify=process.argv[3]==="--verify-only";assert.ok(root);
const sha=(a,b)=>createHash(a).update(b).digest("hex");
const sourcePath="apps/core/noname/library/init/index.js",sourceBlob="a21d9447b2fc07a109e82006d67b1c9891fcbd38",sourceLine=372;
const bytes=fs.readFileSync(path.join(root,"noname/library/init/index.js"));assert.equal(sha("sha1",Buffer.concat([Buffer.from("blob "+bytes.length+"\0"),bytes])),sourceBlob);
const expression=bytes.toString("utf8").split("\n")[sourceLine-1].trim();
assert.equal(expression,"new Promise(resolve => setTimeout(resolve, 500))","original exact source expression");
const moduleText="// Source expression from libnoname/noname 8bacf20 GPL-3.0, library/init/index.js:372; surrounding harness only.\nexport function sourceLayoutDelay() {\n  return "+expression+";\n}\n";
const anchor={site:"/native-resolver-source.mjs:3:33",sourcePath,sourceBlob,sourceLine,expressionSha256:sha("sha256",expression),moduleSha256:sha("sha256",moduleText)};
const lock=JSON.stringify({schema:"opensha-noname-source-resolver-fixture/1",upstream:"8bacf20aa4be118c50b573678a53b12bf7e34280",anchor},null,2)+"\n";
for(const [name,contents] of [["native-resolver-source.mjs",moduleText],["native-resolver-lock.json",lock]]){
 const filename=path.join(root,name);
 if(verify)assert.equal(fs.readFileSync(filename,"utf8"),contents,"changed generated source expression or lock");
 else fs.writeFileSync(filename,contents,{flag:"wx"});
}
console.log(JSON.stringify({sourceResolverAnchor:anchor,sourceExpressionOnly:true,fullLayoutAccepted:false}));
