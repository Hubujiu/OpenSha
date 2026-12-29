// Node 24+, development only. No game, UI or network dependency at runtime.
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {parseArgs} from "node:util";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {html} from "./html.mjs";
import {readObservations} from "./observations.mjs";
import {build} from "./build.mjs";
import {evidence} from "./evidence.mjs";
import {inspect} from "./inspect.mjs";
import {render} from "./render.mjs";

export const root=fileURLToPath(new URL("../../",import.meta.url));
const directory=join(root,"docs","p0");
const help=[
  "node tools/p0/index.mjs check | write | json [--junit PATH] [--report PATH] [--html PATH]",
  "node tools/p0/index.mjs hero | skill | material | demand | program | effect | capability | card | mode | timing | query KEY [--index PATH]",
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
  const version=v=>({...v,execution:v.path?map.materials.paths[v.path]:null});
  const observations=(table,key)=>map.observations?.[table][key]?.map(n=>map.observations.tests[n-1]);
  const skill=id=>{
    const item=map.skills.find(s=>s.id===id);
    const origins=map.origins.filter(o=>o.skill===item.id);
    const material=map.materials.versions.find(v=>v.skill===id);
    const published=origins.map(o=>({...o,observed:observations("byOrigin",[id,o.sourceId,o.branchId].join("/"))}));
    return {...item,origins:published,material:material&&version(material),reference:map.reference.skills.find(s=>s.id===id),rules:map.rules.filter(r=>r.skill===id),
      grants:map.grants.filter(g=>g.from===id||g.to===id),
      suppressions:map.suppressions.filter(g=>g.from===id||g.to===id),
      locations:source([...item.steps,...origins,item.boundary].filter(Boolean).flatMap(s=>s.sources)),
      tests:map.evidence?.bySkill[id]};
  };
  const steps=uses=>uses.map(({skill,step,dormant})=>{
    const s=map.skills.find(item=>item.id===skill);
    return {skill,name:s.name,owners:s.owners,step,detail:s.steps[step-1].detail,...(dormant?{dormant}:{} )};
  });
  if(kind==="material"){
    const versions=map.materials.versions.filter(v=>v.name===key||v.atlasAlias?.name===key||v.id===key||v.owner===key||v.ownerName===key||
      v.page+"@"+v.revision===key||"#"+v.line===key||v.skill===key||(draftId&&v.skill===draftId)||v.offline===key);
    return requireMatch(versions,key).map(version);
  }
  if(kind==="demand"){
    const {byDemand,versions}=map.materials;
    assert(Object.hasOwn(byDemand,key),"Unknown material demand "+key);
    const entry=byDemand[key];
    return {...entry,tag:key,uses:entry.uses.map(({line,positions})=>{
      const {id,name,ownerName,version,revision,provenance,skill,offline}=versions[line-1];
      return {line,id,name,ownerName,version,revision,provenance,skill,offline,positions};
    })};
  }
  if(kind==="program"){
    const {skills,offline,labRules}=map.reference;
    const bindings=[...skills,...offline].flatMap(({rules,...item})=>
      rules.filter(r=>String(r.id)===key).map(rule=>({...item,rule})));
    const lab=labRules.filter(r=>String(r.id)===key).map(rule=>({scope:"lab",rule}));
    return requireMatch([...bindings,...lab],key);
  }
  if(kind==="skill")return requireMatch(map.skills.filter(exact),key).map(r=>skill(r.id));
  if(kind==="hero")return requireMatch(map.heroes.filter(h=>h.key===key||h.name===key),key)
    .map(h=>({...h,skills:[...h.printed,...h.acquired].map(skill)}));
  if(kind==="effect") {
    if(key.endsWith(".?")){
      const e=map.effects.find(e=>e.kind+".?"===key);
      assert(e?.omitted,"Unknown omitted selector "+key);
      return {kind:e.kind,field:e.field,...e.omitted,locations:source(e.omitted.sources),
        shapes:e.omitted.shapeIds.map(n=>e.shapes[n-1]),observed:observations("byEffect",key)};
    }
    assert(Object.hasOwn(map.byEffect,key),"Unknown Effect selector "+key);
    const effect=map.effects.find(e=>e.kind===key.split(".")[0]), links=map.byEffect[key];
    const branch=effect.branches.find(b=>b.ref===key);
    const {omitted,...base}=effect;
    return {...base,observed:observations("byEffect",key),...(!branch&&omitted?{omitted}:{}),...(branch?{detail:branch.detail,capabilities:branch.capabilities,
      continuations:branch.continuations,locations:source(branch.sources),
      shapes:branch.shapeIds.map(n=>effect.shapes[n-1]),shapeIds:branch.shapeIds}:{}),
      branches:branch?[branch]:effect.branches,
      links:{...links,steps:steps(links.steps)}};
  }
  if(kind==="capability"){
    assert(Object.hasOwn(map.byCapability,key),"Unknown capability "+key);
    const links=map.byCapability[key];
    const demands=Object.entries(map.materials.byDemand).filter(([,d])=>d.capabilities.includes(key))
      .map(([tag,d])=>({tag,detail:d.detail,versions:d.uses.length}));
    return {...map.capabilities.find(c=>c.id===key),demands,materials:map.materials.byCapability[key]??[],links:{...links,steps:steps(links.steps)}};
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
  for (const {skill,step,sourceId,branchId,sources} of map.origins) {
    // One public address can be emitted at distinct execution steps (绝勇).
    const key=[skill,step,sourceId,branchId].join("/");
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
    junit:{type:"string"},html:{type:"string"},report:{type:"string"},index:{type:"string"},help:{type:"boolean",short:"h"},
  }});
  const [command,key]=positionals;
  if(values.help||!command){console.log(help);return;}
  const full=["json","check","write"].includes(command);
  assert.equal(positionals.length,full?1:2,help);
  assert(!values.index||(!full&&!values.junit&&!values.report),"--index is only for looking up an existing report");
  assert(full||(!values.report&&!values.html),help);
  const map=values.index?JSON.parse(readFileSync(values.index,"utf8")):build(inspect(root));
  assert.equal(map.schema,1,"Unsupported map format");
  if(!values.index)checkOrigins(map);
  const xml=values.junit?readFileSync(values.junit,"utf8"):undefined;
  if(xml!==undefined)map.evidence=evidence(xml,map.skills);
  if(!values.index)map.observations=readObservations(root,map,xml);
  if(!full){
    console.log(JSON.stringify(lookup(map,command,key),null,2));
    return;
  }
  if(command!=="json")pages(map,command==="write");
  if(values.html){
    const path=resolve(values.html);
    assert(path.endsWith(".html"),"Use an .html report name");
    const revision=spawnSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).stdout?.trim();
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,html(map,revision));
  }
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
  const m=map.materials.totals;
  console.log("资料 "+m.available+"/"+m.versions+" 项有规则 · "+m.clauses+" 分句 · "+m.steps+" 条分步记录 · "+m.unknown+" 项无正文");
  if(map.observations){
    const o=map.observations.totals;
    console.log("实测 "+o.kinds+" 种 Effect · "+o.branches+" 个分支 · "+o.omitted+" 个参数缺省入口 · "+o.origins+" 个公开来源");
  }
  if(map.evidence)console.log("JUnit "+map.evidence.tests+" 例通过 · "+map.evidence.matchedSkills+" 个技能键有定向用例");
}

if(import.meta.main)main(process.argv.slice(2));
