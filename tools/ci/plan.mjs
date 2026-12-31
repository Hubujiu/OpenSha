// Use the merge result against the PR's base. One job name stays required
// for every PR, including docs-only changes. Unknown code takes the safe path.
import {execFileSync} from "node:child_process";
import {appendFileSync,mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {isPortrait,records} from "../art/paths.mjs";

export function plan(paths){
  if(!paths)return ["code","proof","art"];
  const todo=new Set();
  for(const p of paths){
    if(/^(tools\/ci(\/|\.mjs)|\.github\/workflows\/)/.test(p))return ["code","proof","art"];
    if(p==="art/studio.ts"||p==="art/studio-records.ts"||p==="art/b01-records.ts"){
      todo.add("code");todo.add("art");continue;
    }
    if(p===records||p==="style-review/legacy.json"||p.startsWith("tools/art/")||isPortrait(p)){
      todo.add("art");continue;
    }
    if(p==="docs/roster.md"||p.startsWith("tools/roster/")){todo.add("proof");todo.add("code");continue;}
    if(/^docs\/consolidation\/.*\.(json|csv)$/.test(p)){todo.add("code");continue;}
    if(/^docs\/unified\/.*\.(jsonl?|csv|md)$/.test(p)){todo.add("code");continue;}
    if(/^(README\.md|ASSETS\.md|LICENSE$|LICENSES\/|docs\/|\.github\/|\.agents\/)/.test(p)||p.endsWith(".md"))continue;
    if(/^tools\/(effect-settlement-runtime|quantity-runtime|mission-answers|pool-interactions|pool-successors|strain)\.mjs$/.test(p))todo.add("proof");
    if(/^tools\/(identity-intake\/(index|compile|preflight|stage|play|trials|screen|options|bundle|admission(?:\.test)?|product|witnesses|receipts)|compile-(roster|skills|training)|skill-materials\/programs)\.mjs$/.test(p))todo.add("proof");
    if(p.startsWith("tools/hero-execution/")&&!p.endsWith(".test.mjs"))todo.add("proof");
    if(/^(formal\/|engine\/|standard\/|content\/|tools\/effect-runtime\/|tools\/tlc-results\.mjs$|tools\/runtime-(windows|bus)\.mjs$|tools\/verify)/.test(p))todo.add("proof");
    if(/\.(?:png|webp|jpg|jpeg|svg)$/i.test(p))continue;
    todo.add("code");
  }
  return [...todo];
}

if(import.meta.main){
  const base=process.env.BASE_SHA;
  const pr=process.env.GITHUB_EVENT_NAME==="pull_request";
  let changed=null;
  if(pr){
    assert.match(base??"",/^[a-f0-9]{40}$/);
    changed=execFileSync("git",["diff","--no-renames","--name-only","-z",base,"HEAD"],
      {encoding:"utf8",windowsHide:true,maxBuffer:8*1024*1024}).split("\0").filter(Boolean);
  }
  const selected=plan(changed);
  mkdirSync(".nsh/ci",{recursive:true});
  writeFileSync(".nsh/ci/changes.json",JSON.stringify(changed??[]));
  writeFileSync(".nsh/ci/plan.json",JSON.stringify(selected));
  if(process.env.GITHUB_OUTPUT){
    for(const key of ["proof","code","art"])
      appendFileSync(process.env.GITHUB_OUTPUT,key+"="+selected.includes(key)+"\n");
  }
  console.log("Selected:",selected.join(", ")||"documentation only");
}
