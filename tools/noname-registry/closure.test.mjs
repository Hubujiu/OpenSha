// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {collectFile,buildClosure,generate} from "./closure.mjs";
import {sha256} from "./import.mjs";
const registry={characters:[{canonicalId:"tw/unit",skills:["alpha"],source:{},qualification:"static-metadata-only"}]};
test("literal dependencies, collision by parent, runtime candidate and cycle remain held",()=>{
 const text=`const skills={alpha:{group:["beta"],subSkill:{child:{inherit:"beta"},1:{sourceSkill:"beta"}},content(){ player.addTempSkill("external"); game.addGlobalSkill(dynamic); lib.skill[skill].content(); }},alpha_child:{},beta:{inherit:"alpha",global:"coreSkill"}};`;
 const f=collectFile("apps/core/character/tw/skill.js",text,"fixture");
 const core=collectFile("apps/core/noname/library/skill.js","export default {global: ['coreSkill'],coreSkill:{}, _ambient:{}}","fixture");
 const out=buildClosure(registry,[f,core]),c=out.characters[0];
 assert.equal(out.nodes.filter(n=>n.qualified==="tw/alpha_child").length,2);
 const a=out.nodes.find(n=>n.id==="alpha");
 const sub=a.references.find(r=>r.kind==="subSkill");
 assert.equal(sub.state,"ambiguous"); assert.equal(sub.candidates.length,2);assert.ok(sub.declaredKey);
 assert.ok(a.unknown.some(r=>r.kind==="call:addGlobalSkill"));
 assert.ok(a.references.some(r=>r.kind==="subSkill"&&r.target==="alpha_1"&&r.state==="resolved"));
 assert.ok(out.nodes.find(n=>n.id==="alpha_1").references.some(r=>r.kind==="sourceSkill"&&r.target==="beta"));
 assert.ok(a.unknown.some(r=>r.kind==="lib.skill"));
 assert.ok(a.references.some(r=>r.kind==="call:addTempSkill"&&r.state==="missing"));
 assert.ok(c.reachable.some(k=>k.startsWith("core/coreSkill@")));
 assert.deepEqual(c.issues,["core-specialist","dependency-ambiguous","dependency-missing","unknown-dynamic-reference"]);
 assert.equal(c.playability,"unimplemented-not-accepted");
 assert.equal(out.ambient.globals.length,2);
});
test("dynamic roster and dynamic definition cannot be silently treated as approved",()=>{
 const f=collectFile("apps/core/character/tw/skill.js","const skills={alpha:{subSkill: factory(), group: x, ...props}}","fixture");
 const r={characters:[{canonicalId:"tw/unit",skills:["alpha"],qualification:"hold-unknown-fields"},{canonicalId:"tw/unknown",skills:null}]};
 const result=buildClosure(r,[f]);assert.equal(result.summary.accepted,0);
 assert.ok(result.characters.every(c=>c.staticState==="held"));
});
const repo=process.env.NONAME_CLOSURE_REPO;
test("pinned full source closure and actual collisions", {skip:!repo},()=>{
 const m=JSON.parse(readFileSync(new URL("./closure-manifest.json",import.meta.url)));
 const out=generate(repo,process.env.NONAME_CLOSURE_SOURCE||null);
 assert.equal(out.registrySha256,m.registrySha256);
 assert.deepEqual(out.sources,m.sources);
 assert.deepEqual(out.summary,m.summary);
 assert.equal(sha256(JSON.stringify(out,null,2)+"\n"),m.outputSha256);
 for(const id of ["twgongsun_shadow","twgongsun_shadow2"]){
   const matches=out.nodes.filter(n=>n.qualified==="tw/"+id);
   assert.equal(matches.length,2); assert.equal(matches.filter(n=>n.parent===null).length,1);
   assert.notEqual(matches[0].source.propertySha256,matches[1].source.propertySha256);
 }
 for(const id of ["diy/jugong_1","extra/drlt_jieying_1","extra/drlt_jieying_2","extra/drlt_jieying_3","mobile/guimou_0","mobile/guimou_1","mobile/guimou_2"]){
   const n=out.nodes.find(n=>n.qualified===id); assert.ok(n?.parent,id);
   assert.ok(out.nodes.find(p=>p.key===n.parent).references.some(r=>r.declaredKey===n.key));
 }
 assert.ok(out.characters.find(c=>c.canonicalId==="tw/tw_yangyi").issues.includes("dependency-ambiguous"));
 assert.ok(out.characters.every(c=>c.playability==="unimplemented-not-accepted"));
});
