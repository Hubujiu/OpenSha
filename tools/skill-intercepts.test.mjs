import {test} from "node:test";
import assert from "node:assert/strict";
import {interceptPrograms} from "../engine/skill-dsl/installed.ts";
import {skillIntercepts} from "../content/skill-intercepts.ts";
import {interceptOperations,compileIntercepts} from "../engine/skill-dsl/intercepts.ts";
import {discounted,gateAllows} from "../engine/skill-dsl/intercept-book.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {hitGuard,acceptsBill,replaceVerdict} from "../engine/atomic/intercepts.ts";

test("interception stages reject malformed alternatives, price authority and forged scope",()=>{
  assert.deepEqual(compileIntercepts(structuredClone(skillIntercepts)),interceptPrograms);
  for(const a of interceptPrograms){
    assert(Object.isFrozen(a.body));
    for(const k of interceptOperations(a))assert(atomicCapabilities.some(r=>r.operation===k));
  }
  for(const mutate of [
    a=>a[0].locked=1,a=>a[0].body[0][1]=0,a=>a[0].body[0][1]=1.5,a=>a[0].body[1][1]="query",
    a=>a[1].key=a[0].key,a=>a[1].id=a[0].id,a=>a[1].id=1,a=>a[1].scope="unrestricted",
    a=>a[2].when.pop(),a=>a[2].when.push("slash"),a=>a[2].when.push("cheat"),a=>a[2].body[2]=0,
    a=>a[2].body[6].shift(),a=>a[2].body[6].splice(1,1),a=>a[2].body[7].push(["payCards","target"]),
    a=>a[2].body[7].push(["discardSlot","owner","weapon"]),a=>a[2].body[6][2][1]="target",
    a=>a[2].body[6][2][2]="defensive",a=>a[2].body[6].push(["payCards","target"]),
    a=>a[2].body[7][1][1]=9,a=>a[2].body[7][1][1]=0,a=>a[2].prompt.pop(),a=>a[2].prompt[3]=-1,
    a=>a[3].when.pop(),a=>a[3].body[2]="host",a=>a[3].body[3][0]="run",a=>a[3].body[3][1]="owner",
    a=>a[4].body[0][1]=0,a=>a[4].body[2][1]="deck",a=>a[4].body[3][2]=12,a=>a[4].body[4][2]="game",
    a=>a[4].body[4][3]=[],a=>a[4].body[4][3]=["play","play"],a=>a[4].body[4][3]=["discard"],
    a=>a[2].execute=()=>{},a=>a[2].execute="native",a=>a[2].body[7].push(["boost",1]),
    a=>a.push({...a[0],id:600077,key:a[0].versionKey+"/sk-12345"}),
  ]){
    const fresh=structuredClone(skillIntercepts);mutate(fresh);
    assert.throws(()=>compileIntercepts(fresh),/Invalid skill DSL/,String(mutate));
  }
  for(const [i,change] of [[0,a=>a.locked=false],[1,a=>a.body[0][1]=2],[2,a=>a.body[2]=1],
     [3,a=>a.body[2]="black"],[4,a=>a.body[4][3]=["play"]]]){
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===skillIntercepts[i].key);
    const program=skill.programs.find(p=>p.kind==="intercept");
    change(program.data);
    assert.doesNotThrow(()=>compileIntercepts([program.data]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
});

test("equipment credit, printed suit tests and turn gates compare actual materials",()=>{
  const [wound,locked,a,r,g]=interceptPrograms;
  assert.equal(discounted(5,locked.versionKey,false,3,4),4);
  assert.equal(discounted(5,wound.versionKey,false,2,5),2);
  assert.equal(discounted(5,wound.versionKey,true,2,5),2);
  assert.equal(discounted(1,wound.versionKey,true,2,5),1);
  const facts={weapon:true,slash:true,direct:true,useFrame:true,supply:true,adjacent:true};
  assert(hitGuard(a.when,{...facts,adjacent:false}));
  assert(!hitGuard(r.when,{...facts,adjacent:false}));
  assert(!hitGuard(a.when,{...facts,weapon:false}));
  assert(hitGuard(r.when,{...facts,weapon:false}));
  assert(!replaceVerdict(r.body[2],null));
  assert(!replaceVerdict(r.body[2],"♥"));
  assert(replaceVerdict(r.body[2],"♦"));
  assert(acceptsBill([21,7,3],2,[3,21]));
  for(const bad of [[],[3],[3,3],[21,99]])assert(!acceptsBill([21,7,3],2,bad));
  for(const black of [true,false])for(const kind of ["play","respond","discard"]){
    const ok=colours=>gateAllows(g.body[4][3],kind,black,colours);
    assert(ok([]));assert(ok([black,!black]));assert(ok([!black]));
    assert.equal(ok([black,black]),kind==="discard");
  }
});
