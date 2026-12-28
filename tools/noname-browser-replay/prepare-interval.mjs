// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const root=process.argv[2],verify=process.argv[3]==="--verify-only";assert.ok(root);
const sha=(a,b)=>createHash(a).update(b).digest("hex");
const sourcePath="apps/core/noname/ui/create/index.js",sourceBlob="a3cf0648a0d8760e0874b1398051eba0222c0d51";
const bytes=fs.readFileSync(path.join(root,"noname/ui/create/index.js"));
assert.equal(sha("sha1",Buffer.concat([Buffer.from("blob "+bytes.length+"\0"),bytes])),sourceBlob);
const lines=bytes.toString("utf8").split("\n");
const elapsed=lines.slice(2291,2316).join("\n"),watch=lines.slice(2751,2768).join("\n");
assert.ok(elapsed.includes("ui.time3.starttime = get.utc();")&&elapsed.includes("ui.time3.interval = setInterval(function () {")&&elapsed.includes("}, 1000);"));
assert.ok(watch.includes("var timeInterval = function () {")&&watch.includes("_status.timeInterval = setInterval(timeInterval, 30000);")&&watch.includes("timeInterval();"));
const moduleText="// Exact GPL-3.0 Noname 8bacf20 arena source slices; synthetic surrounding arguments only.\nexport function startElapsed(ui,get){\n"+elapsed+"\n}\nexport function startWatch(ui,get,_status,lib){\n"+watch+"\n}\n";
const lock={schema:"opensha-noname-source-interval-fixture/1",upstream:"8bacf20aa4be118c50b573678a53b12bf7e34280",sourcePath,sourceBlob,elapsed:{start:2292,end:2316,sha256:sha("sha256",elapsed)},watch:{start:2752,end:2768,sha256:sha("sha256",watch)},moduleSha256:sha("sha256",moduleText)};
for(const [name,contents] of [["native-interval-source.mjs",moduleText],["native-interval-lock.json",JSON.stringify(lock,null,2)+"\n"]]){
 const filename=path.join(root,name);
 if(verify)assert.equal(fs.readFileSync(filename,"utf8"),contents,"changed generated interval source slice or lock");
 else fs.writeFileSync(filename,contents,{flag:"wx"});
}
console.log(JSON.stringify({sourceIntervalAnchor:lock,sourceSlicesOnly:true,fullArenaAccepted:false}));
