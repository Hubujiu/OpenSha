// Pinned development inputs. Never called by the game.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
const dir=fileURLToPath(new URL("../../.nsh/art-tools/",import.meta.url));
mkdirSync(dir,{recursive:true});
for(const {file,url,sha256} of JSON.parse(readFileSync(new URL("./fonts.json",import.meta.url),"utf8"))){
  const path=resolve(dir,file);
  if(!/^[a-zA-Z0-9_-]+\.ttf$/.test(file) || !url.startsWith("https://raw.githubusercontent.com/google/fonts/"))
    throw Error("Unrecognized font record");
  const cached=existsSync(path);
  const data=cached?readFileSync(path):execFileSync("curl",[
    "--fail","--silent","--show-error","--location","--retry","3","--max-time","100",url
  ],{maxBuffer:12*1024*1024,windowsHide:true});
  if(createHash("sha256").update(data).digest("hex")!==sha256)throw Error("Font digest mismatch for "+file);
  if(!cached)writeFileSync(path,data,{flag:"wx"});
  console.log("Verified "+file);
}
