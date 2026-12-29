// Dispatch observations are bounded witnesses, distinct from the manual
// skill-step graph and from JUnit titles which name a particular skill.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync,readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {titles} from "./evidence.mjs";

export const snapshotPath=new URL("./data/observed.jsonl",import.meta.url);
const originKey=o=>[o.skill,o.sourceId,o.branchId].join("/");
export function labels(map) {
  const effects=map.effects.flatMap(e=>[e.kind,...e.branches.map(b=>b.ref),...(e.omitted?[e.kind+".?"]:[])]);
  const origins=[...new Set(map.origins.filter(o=>o.sourceId!=="-").map(originKey))];
  const fields=Object.fromEntries(map.effects.filter(e=>e.field).map(e=>[e.kind,e.field.split(".")]));
  return {effects,origins,fields};
}

// Compare code and test fixtures by content. A changed input invalidates this
// measurement without requiring an instrumented run during ordinary CI.
export function inputHash(root,map) {
  const hash=createHash("sha256").update(map.sourceHash);
  const files=readdirSync(root).filter(f=>/\.tsx?$/.test(f));
  for(const dir of ["tests","content","ui","art"]){
    for(const file of readdirSync(join(root,dir),{recursive:true})){
      if(/\.tsx?$/.test(file))files.push(dir+"/"+file.replaceAll("\\","/"));
    }
  }
  for(const file of files.sort()){
    hash.update("\0"+file+"\0").update(readFileSync(join(root,file),"utf8").replaceAll("\r\n","\n"));
  }
  return hash.digest("hex");
}

export function summarize(map,head,rows,xml) {
  const {effects,origins}=labels(map);
  const empty=keys=>Object.fromEntries(keys.map(k=>[k,[]]));
  const byEffect=empty(effects),byOrigin=empty(origins),tests=[];
  const add=(table,names,i)=>{
    assert(Array.isArray(names)&&new Set(names).size===names.length,"Duplicate observation");
    for(const name of names){
      assert(Object.hasOwn(table,name),"Unknown observation "+name);
      table[name].push(i);
    }
  };
  for(const [test,used,emitted] of rows){
    assert(typeof test==="string"&&test.includes(" / ")&&(!tests.length||tests.at(-1)<test),"Invalid observation order");
    tests.push(test);
    add(byEffect,used,tests.length);
    add(byOrigin,emitted,tests.length);
  }
  assert(head.tests===rows.length&&rows.length>0,"Incomplete observation snapshot");
  if(xml)assert.deepEqual(tests,titles(xml),"Observation and JUnit test identities differ");
  for(const e of map.effects){
    const parent=new Set(byEffect[e.kind]);
    for(const ref of [...e.branches.map(b=>b.ref),...(e.omitted?[e.kind+".?"]:[])]){
      assert(byEffect[ref].every(n=>parent.has(n)),"Branch without parent dispatch "+ref);
    }
  }
  const seen=effects.filter(k=>byEffect[k].length);
  const totals={tests:tests.length,kinds:seen.filter(k=>!k.includes(".")).length,
    branches:seen.filter(k=>k.includes(".")&&!k.endsWith(".?")).length,
    omitted:seen.filter(k=>k.endsWith(".?")).length,origins:origins.filter(k=>byOrigin[k].length).length};
  return {inputHash:head.inputHash,totals,tests,byEffect,byOrigin};
}

export function readObservations(root,map,xml) {
  if(!existsSync(snapshotPath))return;
  const [head,...rows]=readFileSync(snapshotPath,"utf8").trimEnd().split("\n").map(JSON.parse);
  if(head.inputHash!==inputHash(root,map))return;
  return summarize(map,head,rows,xml);
}
