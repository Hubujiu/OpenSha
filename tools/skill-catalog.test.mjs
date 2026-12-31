import assert from "node:assert/strict";
import {test} from "node:test";
import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {heroSkillBindings} from "../content/hero-skill-bindings.ts";
import {profileFor} from "../content/identity-pool.ts";
import {admitCatalog,admittedProfile,catalogSource,productionCatalog} from "../engine/skill-dsl/catalog.ts";
import {admittedIdentity,heroScenarioById,unifiedIdentity} from "../standard/unified-identity.ts";
import {newMatch,submit,encode,restore} from "../engine/match.ts";
import {checkState} from "../engine/invariants.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {project} from "../engine/kernel.ts";

const complete=heroSkillBindings.filter(h=>h.executableDslComplete);
const keys=complete.map(h=>h.versionKey);
const parse=()=>JSON.parse(catalogSource);
const subset=n=>JSON.stringify({version:3,heroes:parse().heroes.slice(0,n)});

test("only complete, installed, ordered skills can enter the identity catalog",()=>{
  assert.deepEqual(productionCatalog.heroes.map(h=>h.versionKey),keys);
  assert.deepEqual(admitCatalog(catalogSource),productionCatalog);
  for(const [i,hero] of complete.entries()){
    const row=productionCatalog.heroes[i];
    assert.equal(row.profile,profileFor(hero.versionKey));
    assert.deepEqual(row.skills.map(s=>s.programs.map(p=>p.executable.id)),hero.skills.map(s=>s.dslRuleIds));
    for(const skill of row.skills)for(const p of skill.programs){
      assert(p.capabilities.length);
      assert(Object.isFrozen(p.executable));
      assert.throws(()=>{p.executable.id=0;});
    }
  }
  assert.equal(complete.length,79);
  assert.equal(complete.length,heroSkillBindings.length);
  assert.equal(complete.flatMap(h=>h.skills).length,133);
  assert.deepEqual(admitCatalog(catalogSource,true),productionCatalog);
  assert.throws(()=>admitCatalog(subset(keys.length-1),true),/incomplete catalog/);
  // A portable subset receipt cannot grant an omitted profile. Every
  // missing skill must fail even when the version metadata is authentic.
  for(const original of parse().heroes){
    const other=admitCatalog(JSON.stringify({version:3,heroes:[original]}));
    const foreign=keys.find(k=>k!==original.versionKey);
    assert.throws(()=>admittedProfile(other,foreign),/unadmitted/);
    for(const [i] of original.skills.entries()){
      const hero=structuredClone(original);
      hero.skills.splice(i,1);
      assert.throws(()=>admitCatalog(JSON.stringify({version:3,heroes:[hero]})),/incomplete or altered/);
    }
  }

});

test("reject altered version, profile, origin, order, authority, and executable terms",()=>{
  const negative=edit=>{
    const data=parse(),first=data.heroes[0];
    const all=data.heroes.flatMap(h=>h.skills).flatMap(s=>s.programs);
    edit(data,first,kind=>all.find(x=>x.kind===kind).data);
    assert.notEqual(JSON.stringify(data),catalogSource,String(edit));
    assert.throws(()=>admitCatalog(JSON.stringify(data)),/Invalid skill DSL/,String(edit));
  };
  for(const edit of [
    d=>d.version=2,d=>d.authorized=true,d=>d.heroes.splice(0),d=>d.heroes.push(d.heroes[0]),
    (_,h)=>h.versionKey="msgs-99999999-classic",(_,h)=>h.profile.hp++,(_,h)=>h.profile.faction="吴",
    (_,h)=>h.profile.skills.reverse(),(_,h)=>h.skills.reverse(),(_,h)=>h.skills.pop(),
    (_,h)=>h.skills[0].source.revision=1,(_,h)=>h.skills[0].key=h.skills[1].key,
    (_,h)=>h.skills[0].programs=[],(_,h)=>h.skills[0].programs[0].kind="native",
    (_,h)=>h.skills[0].programs[0].data.callback="run",(_,h,get)=>get("query").id++,
    (_,h,get)=>get("query").versionKey="msgs-351-classic",(_,h,get)=>get("query").value="闪",
    (_,h,get)=>get("event").body=[],
    (_,h,get)=>get("action").once=!get("action").once,
    (_,h,get)=>get("library").skills[0].rules[0].body={act:{effect:"announce"}},
    d=>d.heroes.find(h=>h.profile.name==="赵云").skills[0].programs.reverse(),
  ])negative(edit);
  assert.throws(()=>admitCatalog(parse()));
  assert.throws(()=>admitCatalog(" ".repeat(2_000_001)),/size/);
});

test("a catalog receipt grants only its exact subset, and cannot be serialized or copied",()=>{
  const receipt=admitCatalog(subset(5));
  const first=keys.slice(0,5);
  for(const fake of [{...receipt},structuredClone(receipt),JSON.parse(JSON.stringify(receipt)),productionCatalog.heroes]){
    assert.throws(()=>admittedIdentity(fake,first),/admission/);
  }
  assert.throws(()=>admittedIdentity(receipt,keys.slice(1,6)),/unadmitted/);
  assert.throws(()=>admittedIdentity(receipt,[...first,first[0]]),/distinct/);
  assert.deepEqual(admittedIdentity(receipt),unifiedIdentity(first));
  assert.deepEqual(admittedIdentity(receipt,first.reverse()),unifiedIdentity(first));
});

test("each recompiled version drafts, plays to a result and cold restores from canonical identity",()=>{
  const receipt=admitCatalog(catalogSource),seen=new Set();
  for(let i=0;i<keys.length;i+=5){
    const group=Array.from({length:5},(_,j)=>keys[(i+j)%keys.length]);
    const scenario=admittedIdentity(receipt,group);
    let match=newMatch(scenario,79000+i),cold=false;
    while(match.state.prompt&&match.state.revision<3000){
      const g=match.state;
      checkState(g);
      match=submit(match,chooseBotAction(perspective(g,g.prompt.actor)));
      if(match.state.revision===12){
        const save=encode(match),copy=restore(heroScenarioById(scenario.id),save);
        assert.equal(encode(copy),save);
        assert.deepEqual(project(copy.state),project(match.state));
        match=copy;cold=true;
      }
    }
    checkState(match.state);
    assert(cold&&match.state.result);
    const actual=match.state.players.map(p=>p.general.versionKey);
    assert.deepEqual(new Set(actual),new Set(group));
    actual.forEach(k=>seen.add(k));
    assert.equal(encode(restore(scenario,encode(match))),encode(match));
  }
  assert.deepEqual(seen,new Set(keys));
});

test("CLI exports re-compilable content separately from its report",t=>{
  const temp=mkdtempSync(join(tmpdir(),"opensha-catalog-"));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const tool=fileURLToPath(new URL("./compile-skills.mjs",import.meta.url));
  const run=(dir,...args)=>spawnSync(process.execPath,[tool,...args,"--output",join(temp,dir)],{encoding:"utf8"});
  const data=(dir,file)=>JSON.parse(readFileSync(join(temp,dir,file),"utf8"));
  const a=run("a","--catalog"),b=run("b","--input",join(temp,"a","catalog.json"));
  assert.equal(a.status,0,a.stderr);assert.equal(b.status,0,b.stderr);
  for(const file of ["admission.json","catalog.json","programs.json"])assert.deepEqual(data("a",file),data("b",file));
  assert.deepEqual(data("a","programs.json"),productionCatalog.heroes);
  assert.deepEqual(data("b","admission.json").omitted,[]);
  const full=run("all","--catalog","--require-all");
  assert.equal(full.status,0,full.stderr);
  assert.deepEqual(data("all","admission.json"),data("b","admission.json"));
  const partial=join(temp,"partial.json");
  writeFileSync(partial,subset(keys.length-1));
  const missing=run("partial-check","--input",partial,"--require-all");
  assert.notEqual(missing.status,0);
  assert.match(missing.stderr,/incomplete catalog/);
  assert.equal(existsSync(join(temp,"partial-check","admission.json")),false);
  assert.notEqual(run("c","--input",join(temp,"a","admission.json")).status,0);
  assert.notEqual(run("d","--catalog","--input",join(temp,"a","catalog.json")).status,0);
});
