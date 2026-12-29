// Node 24+, development only. No game, UI or network dependency at runtime.
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {parseArgs} from "node:util";
import {fileURLToPath} from "node:url";
import {build} from "./build.mjs";
import {evidence} from "./evidence.mjs";
import {inspect} from "./inspect.mjs";
import {render} from "./render.mjs";

export const root=fileURLToPath(new URL("../../",import.meta.url));
const directory=join(root,"docs","p0");
const help=[
  "node tools/p0/index.mjs check | write | json [--junit PATH] [--report PATH]",
  "node tools/p0/index.mjs hero | skill | effect | capability | card | mode | timing | query KEY [--index PATH]",
  "例如  node tools/p0/index.mjs effect privateCompare.peer",
].join("\n");
const requireMatch=(items,key)=>{
  assert(items.length,"No exact entry for "+key);
  return items;
};

export function lookup(map,kind,key) {
  assert(key,"Missing lookup key");
  const draftId=map.reference.skills.find(s=>s.skillKey===key)?.id;
  const exact=s=>s.id===draftId||s.id===key||s.runtimeKey===key||s.name===key||s.id.endsWith("/"+key);
  const source=names=>Object.fromEntries([...new Set(names)].map(x=>[x,map.symbols[x]]));
  const skill=id=>{
    const item=map.skills.find(s=>s.id===id);
    const origins=map.origins.filter(o=>o.skill===item.id);
    return {...item,origins,reference:map.reference.skills.find(s=>s.id===id),rules:map.rules.filter(r=>r.skill===id),
      grants:map.grants.filter(g=>g.from===id||g.to===id),
      suppressions:map.suppressions.filter(g=>g.from===id||g.to===id),
      locations:source([...item.steps,...origins,item.boundary].filter(Boolean).flatMap(s=>s.sources)),
      tests:map.evidence?.bySkill[id]};
  };
  const steps=uses=>uses.map(({skill,step,dormant})=>{
    const s=map.skills.find(item=>item.id===skill);
    return {skill,name:s.name,owners:s.owners,step,detail:s.steps[step-1].detail,...(dormant?{dormant}:{} )};
  });
  if(kind==="skill")return requireMatch(map.skills.filter(exact),key).map(r=>skill(r.id));
  if(kind==="hero")return requireMatch(map.heroes.filter(h=>h.key===key||h.name===key),key)
    .map(h=>({...h,skills:[...h.printed,...h.acquired].map(skill)}));
  if(kind==="effect") {
    assert(Object.hasOwn(map.byEffect,key),"Unknown Effect selector "+key);
    const effect=map.effects.find(e=>e.kind===key.split(".")[0]), links=map.byEffect[key];
    return {...effect,branches:effect.branches.filter(b=>key===effect.kind||key===b.ref),
      links:{...links,steps:steps(links.steps)}};
  }
  if(kind==="capability"){
    assert(Object.hasOwn(map.byCapability,key),"Unknown capability "+key);
    const links=map.byCapability[key];
    return {...map.capabilities.find(c=>c.id===key),links:{...links,steps:steps(links.steps)}};
  }
  const family={card:"cards",mode:"modes",timing:"timings",query:"queries"}[kind];
  assert(family&&Array.isArray(map[family]),help);
  const found=map[family].filter(r=>r.name===key||r.key===key||r.behaviour===key);
  return requireMatch(found,key).map(r=>({...r,locations:source(r.sources)}));
}

export function checkOrigins(map) {
  const files=new Map(), seen=new Set();
  const lines=({file,line,end})=>{
    if(!files.has(file))files.set(file,readFileSync(join(root,file),"utf8").split("\n"));
    return files.get(file).slice(line-1,end).join("\n");
  };
  for (const {skill,sourceId,branchId,sources} of map.origins) {
    const key=[skill,sourceId,branchId].join("/");
    assert(!seen.has(key),"Duplicate origin "+key);
    seen.add(key);
    if(sourceId==="-")continue;
    const text=sources.map(k=>lines(map.symbols[k])).join("\n");
    for(const part of ["origin",JSON.stringify(sourceId),JSON.stringify(branchId)])
      assert(text.includes(part),"Missing origin evidence "+part+" for "+key);
  }
}

export function checkPage(name,actual,expected) {
  if (actual===expected)return;
  const lines=actual.split("\n"),generated=expected.split("\n");
  let i=0;
  while(lines[i]===generated[i])i++;
  throw Error("Stale "+name+" at line "+(i+1)+". Review the mapped code, then run node tools/p0/index.mjs write.");
}

function pages(map,write) {
  const generated=render(map);
  if(!map.evidence && !existsSync(join(directory,"tests.md")))throw Error("Supply --junit to generate tests.md");
  if(write)mkdirSync(directory,{recursive:true});
  for(const [name,text] of Object.entries(generated)){
    const path=join(directory,name);
    if(write)writeFileSync(path,text);
    else checkPage(name,readFileSync(path,"utf8"),text);
  }
}

export function main(args){
  const {values,positionals}=parseArgs({args,allowPositionals:true,options:{
    junit:{type:"string"},report:{type:"string"},index:{type:"string"},help:{type:"boolean",short:"h"},
  }});
  const [command,key]=positionals;
  if(values.help||!command){console.log(help);return;}
  const full=["json","check","write"].includes(command);
  assert.equal(positionals.length,full?1:2,help);
  assert(!values.index||(!full&&!values.junit&&!values.report),"--index is only for looking up an existing report");
  assert(full||!values.report,help);
  const map=values.index?JSON.parse(readFileSync(values.index,"utf8")):build(inspect(root));
  assert.equal(map.schema,1,"Unsupported map format");
  if(!values.index)checkOrigins(map);
  if(values.junit)map.evidence=evidence(readFileSync(values.junit,"utf8"),map.skills);
  if(!full){
    console.log(JSON.stringify(lookup(map,command,key),null,2));
    return;
  }
  if(command!=="json")pages(map,command==="write");
  if(values.report) {
    const path=resolve(values.report);
    assert(path.endsWith(".json"),"Use a .json report name");
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,JSON.stringify(map,null,2)+"\n");
  }else if(command==="json"){
    console.log(JSON.stringify(map,null,2));
    return;
  }
  const n=map.totals;
  console.log("P0 "+command+" · "+n.productVersions+" 版本 · "+n.productPrinted+" 初始 + "+n.productAcquired+" 派生 · "+n.skills+" 技能键 · "+n.steps+" 步 · "+n.effects+" Effect · "+n.cases+" 主分支 · "+n.capabilities+" 能力");
  if(map.evidence)console.log("JUnit "+map.evidence.tests+" 例通过 · "+map.evidence.matchedSkills+" 个技能键有定向用例");
}

if(import.meta.main)main(process.argv.slice(2));
