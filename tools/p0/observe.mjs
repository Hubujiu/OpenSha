// Optional measurement, separate from the unmodified NSH pass. The observer
// records membership within test boundaries, never edges or causal order.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {inputHash,labels,snapshotPath,summarize} from "./observations.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url));
const read=f=>readFileSync(f,"utf8").replaceAll("\r\n","\n");
const table=keys=>Object.fromEntries(keys.map((s,i)=>[s,i]));

export function collect(log,{effects,origins}) {
  let active;
  const rows=new Map();
  for(const line of log.split("\n")){
    const start=line.match(/@@P0BEGIN@@(.*)@@END@@/);
    if(start){
      assert(!active,"Overlapping tests require a serial NSH run");
      const [file,name]=JSON.parse(start[1]);
      active={title:file+" / "+name,uses:new Set(),published:new Set()};
      continue;
    }
    const child=line.match(/@@P0CHILD@@(.*)@@END@@/);
    if(child){
      // Some fixture builders run during module initialization.
      if(!active)continue;
      assert(/^[EO]\d+$/.test(child[1]),"Unknown application dispatch");
      const set=child[1][0]==="E"?active.uses:active.published;
      set.add(Number(child[1].slice(1)));
      continue;
    }
    const end=line.match(/@@P0@@(.*)@@END@@/);
    if(!end)continue;
    const [file,name,used,published,unknown]=JSON.parse(end[1]);
    assert.equal(active?.title,file+" / "+name,"Misattributed case");
    assert(!rows.has(active.title),"Duplicate case "+active.title);
    assert.deepEqual(unknown,[],"Unmapped runtime labels in "+active.title);
    function expand(set,ids,keys){
      for(const i of ids)set.add(i);
      return [...set].map(i=>{
        assert(Number.isInteger(i)&&i>=0&&i<keys.length,"Unknown observation index");
        return keys[i];
      }).sort();
    }
    rows.set(active.title,[active.title,expand(active.uses,used,effects),expand(active.published,published,origins)]);
    active=undefined;
  }
  assert(!active,"Unfinished observation");
  return [...rows.values()].sort(([a],[b])=>a<b?-1:1);
}

function instrument(file,text){
  // At the scheduler switch the outcome check has already run. The resolver
  // switch also sees any direct resolver calls. Sets collapse repeated visits.
  if(file==="engine/game.ts"||file==="engine/effects.ts"){
    const needle="switch (e.kind) {";
    assert.equal(text.split(needle).length,2,"Review dispatch point "+file);
    return 'import {observe as __p0Observe} from "../p0-observer.ts";\n'+
      text.replace(needle,"__p0Observe(e);\n  "+needle);
  }
  if(file==="engine/zones.ts"){
    // Redaction of a concealed origin must precede measurement.
    const needle="g.events.push({ ...data, seq: ++g.sequence, turn: g.turn.number });";
    assert.equal(text.split(needle).length,2,"Review event publication");
    assert(text.indexOf("data=visible")>=0&&text.indexOf("data=visible")<text.indexOf(needle));
    return 'import {announce as __p0Announce} from "../p0-observer.ts";\n'+
      text.replace(needle,'if(data.type==="skill"&&data.origin)__p0Announce(data.origin);\n  '+needle);
  }
  const registration=/import\s*\{[^{}]*\btest\b[^{}]*\}\s*from\s*"nsh\/test";/g;
  assert.equal([...text.matchAll(registration)].length,1,"Review test registration "+file);
  const prefix="../".repeat(file.split("/").length-1)||"./";
  return text.replace(registration,s=>s.replace(/\btest\b/,"test as __p0Test")+
    '\nimport {recording as __p0Recording} from "'+prefix+'p0-observer.ts";\n'+
    'const test=__p0Recording(__p0Test,'+JSON.stringify(file)+');\n');
}

function prepare(dir,index){
  const files=execFileSync("git",["ls-files","-z"],{cwd:root,encoding:"utf8"}).split("\0").filter(Boolean);
  for(const file of files){
    if(/^(?:tools|\.agents|\.github|LICENSES|formal)\//.test(file))continue;
    if(file.startsWith("docs/")&&!file.startsWith("docs/art-studio/"))continue;
    const path=join(root,file),dest=join(dir,file);
    mkdirSync(dirname(dest),{recursive:true});
    if(/^engine\/(game|effects|zones)\.ts$|\.test\.tsx?$/.test(file))writeFileSync(dest,instrument(file,read(path)));
    else copyFileSync(path,dest);
  }
  const data={refs:table(index.effects),origins:table(index.origins),selector:index.fields};
  const header=Object.entries(data).map(([k,v])=>"const "+k+":Record<string,"+
    (k==="selector"?"string[]":"number")+">="+JSON.stringify(v)+";").join("\n");
  writeFileSync(join(dir,"p0-observer.ts"),header+"\n"+read(new URL("./observer.ts.txt",import.meta.url)));
}

export function measure(map){
  const dir=mkdtempSync(join(tmpdir(),"opensha-p0-"));
  const index=labels(map),fingerprint=inputHash(root,map);
  try{
    prepare(dir,index);
    const xml=join(dir,"observed.xml");
    const result=spawnSync(process.platform==="win32"?"nsh.exe":"nsh",
      ["test","--jobs","1","--verbose","--junit",xml],{cwd:dir,encoding:"utf8",maxBuffer:128*1024*1024});
    if(result.error)throw result.error;
    const log=result.stdout+"\n"+result.stderr;
    if(result.status!==0)throw Error("Observation tests failed\n"+log.split("\n")
      .filter(s=>s.includes("✗")||s.includes("error ")).slice(-12).join("\n"));
    const rows=collect(log,index),head={inputHash:fingerprint,tests:rows.length};
    assert.equal(inputHash(root,map),fingerprint,"The application changed during observation");
    const {totals}=summarize(map,head,rows,read(xml));
    return {totals,snapshot:[head,...rows].map(r=>JSON.stringify(r)+"\n").join("")};
  }finally{
    rmSync(dir,{recursive:true,force:true});
  }
}

if(import.meta.main){
  assert(process.argv.length===3&&process.argv[2]==="write","node tools/p0/observe.mjs write");
  const {inspect}=await import("./inspect.mjs"),{build}=await import("./build.mjs");
  const {totals,snapshot}=measure(build(inspect(root)));
  writeFileSync(snapshotPath,snapshot);
  console.log("P0 dispatch observations",totals);
}
