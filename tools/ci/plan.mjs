// Use the merge result against the PR's base. One job name stays required
// for every PR, including docs-only changes. Unknown code takes the safe path.
import {execFileSync} from "node:child_process";
import {appendFileSync,mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";

export function plan(paths){
  if(!paths)return ["code","proof","art"];
  const todo=new Set();
  for(const p of paths){
    if(/^(tools\/ci(\/|\.mjs)|\.github\/workflows\/)/.test(p))return ["code","proof","art"];
    if(/^(\.agents\/skills\/opensha-art\/references\/characters\.json|tools\/art\/|art\/heroes\/|style-review\/(masters\/|legacy\.json|assets\/paper\/.*portrait))/.test(p)){
      todo.add("art");continue;
    }
    if(/^(README\.md|ASSETS\.md|LICENSE$|LICENSES\/|docs\/|\.github\/|\.agents\/)/.test(p)||p.endsWith(".md"))continue;
    if(/^(formal\/|engine\/|standard\/|content\/|tools\/verify)/.test(p))todo.add("proof");
    if(/\.(?:png|webp|jpg|jpeg|wav|svg)$/i.test(p))continue;
    todo.add("code");
  }
  return [...todo];
}

if(import.meta.main){
  const base=process.env.BASE_SHA;
  const pr=process.env.GITHUB_EVENT_NAME==="pull_request" || (process.env.GITHUB_EVENT_NAME==="push"&&base&&!/^0+$/.test(base));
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
