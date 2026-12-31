import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import {identity} from "../standard/identity.ts";
import {admittedIdentity,heroIdentity,heroPoolIdentity,heroScenarioById,heroVersion,
  isHeroScenarioId,installedIdentity} from "../standard/unified-identity.ts";
import {heroCatalog,heroLegacyId} from "../content/hero-catalog.ts";
import {heroCompositions} from "../content/hero-compositions.ts";
import {poolKeys,profileFor,poolDefinition,poolFromId,inIdentityPool,ruleIdentity,ruleEdition} from "../content/installed-pool.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {checkScenario} from "../engine/cards.ts";
import {definePack,loadNamedPack,saveIdentity} from "../engine/ruleset/pack.ts";
import {encode,newMatch,restore,submit} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";

const stock=heroCatalog.filter(row=>!row.general.versionKey);
const pilots=heroCatalog.filter(row=>row.general.versionKey);
const fixed=pilots.filter(row=>row.identity.rulePack);
const pinned=pilots.find(row=>!row.identity.customRules&&!row.identity.rulePack&&row.general.revision);
const unknown="msgs-9999999999-classic";
const mixed=[...stock.slice(0,2),pinned,...fixed.slice(0,2)].map(row=>row.versionKey);
const reversedFields=row=>Object.fromEntries(Object.entries(row).reverse());
const modifier=point=>definePack([{id:9654127,point,bindTo:"actor",title:"Probe",replace:{set:{n:1}}}]);

function reject(s,label){
  assert.throws(()=>checkScenario(s),s.id+" / "+label);
}
function changed(s,edit){
  const copy=structuredClone(s);
  edit(copy);
  return copy;
}

test("canonical keys select an ordered, dense pool and exactly the admitted subset",()=>{
  assert.deepEqual(poolKeys,heroCatalog.map(row=>row.versionKey));
  const keys=[...mixed],pool=poolDefinition(keys);
  keys.reverse();
  assert.deepEqual(pool.generals.map(heroVersion),mixed);
  assert.deepEqual(poolFromId(pool.id),pool);
  const reverse=poolDefinition(keys);
  assert.notEqual(reverse.id,pool.id);
  assert.deepEqual(reverse.generals.map(heroVersion),keys);
  assert.equal(reverse.rulePack,pool.rulePack);
  const sparse=[...mixed];
  delete sparse[1];
  for(const invalid of [[],mixed.slice(1),sparse,mixed.with(0,mixed[1]),mixed.with(0,unknown),
      mixed.with(0,stock[0].general.name),mixed.with(0,pinned.general.skills[0]),[...poolKeys,unknown]]){
    assert.throws(()=>poolDefinition(invalid));
    assert.throws(()=>installedIdentity(invalid));
  }
  const catalog=JSON.parse(catalogSource);
  catalog.heroes=catalog.heroes.filter(row=>mixed.includes(row.versionKey));
  const receipt=admitCatalog(JSON.stringify(catalog));
  assert.deepEqual(admittedIdentity(receipt),installedIdentity(catalog.heroes.map(h=>h.versionKey)));
  assert.deepEqual(admittedIdentity(receipt,keys),installedIdentity(keys));
  assert.throws(()=>admittedIdentity(structuredClone(receipt),keys));
  assert.throws(()=>admittedIdentity(receipt,null));
  assert.throws(()=>admittedIdentity(receipt,keys.with(0,stock[2].versionKey)));
});

test("profile resolution accepts legacy and qualified spellings only for the complete printed profile",()=>{
  for(const {versionKey,general} of heroCatalog){
    const h=profileFor(versionKey);
    assert.deepEqual(h,{...general,versionKey});
    assert.equal(ruleIdentity(h),general.versionKey??general.name);
    assert.equal(heroVersion(structuredClone(general)),versionKey);
    assert.equal(heroVersion(reversedFields(structuredClone(h))),versionKey);
    for(const patch of [{hp:h.hp+1},{skills:[]},{portable:["other"]},{revision:(h.revision??0)+1},
        {versionKey:unknown},{gender:h.gender==="男"?"女":"男"},{faction:h.faction==="魏"?"吴":"魏"}])
      assert.equal(heroVersion({...h,...patch}),undefined,versionKey+" "+Object.keys(patch));
  }
  const {revision,...withoutRevision}=pinned.general;
  assert.ok(revision>0);
  assert.equal(heroVersion(withoutRevision),undefined);
  assert.equal(heroVersion({...stock[0].general,skills:stock[0].general.skills.toReversed()}),undefined);
  assert.throws(()=>profileFor(stock[0].general.name));
  assert.throws(()=>profileFor(unknown));
});

test("pool membership compares data independently of field order and does not equate aliases",()=>{
  const pool=installedIdentity(mixed);
  const copy=changed(pool,s=>s.identity.generals=s.identity.generals.map(reversedFields));
  checkScenario(copy);
  for(const key of mixed)assert.equal(inIdentityPool(copy,key),true,key);
  for(const alias of [stock[0].general.name,pinned.general.name,pinned.general.skills[0],stock[2].versionKey,unknown])
    assert.equal(inIdentityPool(copy,alias),false,alias);
  const swapped=changed(pool,s=>s.identity.generals.reverse());
  reject(swapped,"wrong order");
  assert.equal(inIdentityPool(swapped,mixed[0]),false);
  const holes=changed(pool,s=>delete s.identity.generals[0].skills[0]);
  reject(holes,"sparse skill list");
  assert.equal(inIdentityPool(holes,mixed[0]),false);
});

test("a shallow freeze cannot preserve membership after a mutable nested value changes",()=>{
  const pool=installedIdentity(mixed);
  for(const edit of [
    s=>s.identity.roles.reverse(),s=>s.seats[0].maxHp++,s=>s.cards.reverse(),
    s=>s.identity.generals[0].skills.reverse(),
  ]){
    const copy=structuredClone(pool);
    Object.freeze(copy);Object.freeze(copy.identity);Object.freeze(copy.identity.generals);
    assert.equal(inIdentityPool(copy,mixed[0]),true);
    edit(copy);
    reject(copy,"edited snapshot");
    assert.equal(inIdentityPool(copy,mixed[0]),false);
  }
  // Keep every factory profile reference but borrow a caller-owned deck.
  const borrowed=Object.freeze({...pool,cards:pool.cards.slice()});
  assert.equal(inIdentityPool(borrowed,mixed[0]),true);
  borrowed.cards.reverse();
  assert.equal(inIdentityPool(borrowed,mixed[0]),false);
});

test("a caller can reuse a copied layout without keeping write access to the live match",()=>{
  const pool=installedIdentity(mixed),copy=structuredClone(pool);
  const opening=newMatch(copy,49),control=newMatch(pool,49);
  copy.identity.generals.reverse();
  copy.identity.roles.reverse();
  copy.cards.reverse();
  assert.equal(inIdentityPool(copy,mixed[0]),false);
  assert.equal(inIdentityPool(opening.state.scenario,mixed[0]),true);
  const action=legalActions(control.state)[0];
  assert.equal(encode(submit(opening,action)),encode(submit(control,action)));
});

test("identity inspection rejects executable properties without calling them",()=>{
  const pool=installedIdentity(mixed),invoked=[];
  const saved=encode(newMatch(pool,49));
  function accessor(obj,key){
    const value=obj[key];
    Object.defineProperty(obj,key,{enumerable:true,get(){invoked.push(key);return value;}});
  }
  for(const edit of [
    s=>accessor(s,"id"),s=>accessor(s,"rulePack"),s=>accessor(s,"identity"),
    s=>accessor(s,"contest"),s=>accessor(s,"training"),s=>accessor(s,"opener"),
    s=>accessor(s.identity.generals,"0"),s=>accessor(s.identity.generals[0],"name"),
    s=>accessor(s.identity.generals[0].skills,"0"),s=>accessor(s.cards[0],"effect"),
  ]){
    const copy=changed(pool,edit);
    assert.equal(inIdentityPool(copy,mixed[0]),false);
    assert.throws(()=>checkScenario(copy));
    assert.throws(()=>newMatch(copy,49));
    assert.throws(()=>restore(copy,saved));
  }
  const h=structuredClone(profileFor(mixed[0]));
  accessor(h,"versionKey");
  assert.equal(heroVersion(h),undefined);
  const keys=mixed.slice();
  accessor(keys,"0");
  assert.throws(()=>poolDefinition(keys));
  const fake=changed(pool,s=>{
    const h=s.identity.generals[0];
    h.hp++;
    Object.defineProperty(h,"toJSON",{value(){invoked.push("toJSON");return profileFor(mixed[0]);}});
  });
  assert.equal(inIdentityPool(fake,mixed[0]),false);
  reject(fake,"an apparent profile supplied by toJSON");
  assert.deepEqual(invoked,[]);
});

test("a pilot ID never authorizes a missing member, a stock spelling or an unknown key",()=>{
  const original=heroIdentity(pinned.versionKey);
  assert.equal(inIdentityPool(original,pinned.versionKey),true);
  for(const key of [pinned.versionKey,stock[0].versionKey,unknown]){
    const forged={...identity(5),id:"identity-pilot-1-5-"+key};
    assert.equal(inIdentityPool(forged,key),false);
    reject(forged,"forged pilot");
    assert.throws(()=>newMatch(forged,1));
  }
  for(const key of [pinned.general.name,unknown,stock[0].versionKey])
    assert.equal(inIdentityPool(original,key),false);
  const wrong=changed(original,s=>s.identity.generals.at(-1).revision++);
  reject(wrong,"wrong pilot revision");
  assert.equal(inIdentityPool(wrong,pinned.versionKey),false);
});

test("only the original five-seat pilot baseline carries pilot callback authority",()=>{
  const multi=pilots.find(row=>row.identity.counts.length>1);
  for(const n of multi.identity.counts){
    const table=heroIdentity(multi.versionKey,undefined,n);
    checkScenario(table);
    assert.equal(inIdentityPool(table,multi.versionKey),n===5);
  }
  const custom=pilots.find(row=>row.identity.customRules);
  const modified=heroIdentity(custom.versionKey,modifier("@distance"));
  checkScenario(modified);
  assert.equal(inIdentityPool(modified,custom.versionKey),false);
  for(const group of heroCompositions){
    const layout=heroPoolIdentity(group.key);
    for(const key of group.versions)assert.equal(inIdentityPool(layout,key),false);
  }
});

test("all protected families bind their layout, card order, roster and role multiplicities",()=>{
  const current=installedIdentity(mixed);
  const families=[identity(5),identity(8,true),heroIdentity(pinned.versionKey),heroIdentity(fixed[0].versionKey),
    ...heroCompositions.map(row=>heroPoolIdentity(row.key)),current,
    heroScenarioById(current.id.replace("pool-3-","pool-2-"))];
  for(const s of families){
    checkScenario(structuredClone(s));
    for(const [label,edit] of Object.entries({
      roles:x=>x.identity.roles[1]="反贼",
      teams:x=>x.seats[1].team=0,
      health:x=>x.seats[0].maxHp++,
      count:x=>x.drawCount++,
      hand:x=>x.initialHand++,
      attack:x=>x.attackLimit++,
      range:x=>x.baseRange++,
      deck:x=>x.cards.reverse(),
      order:x=>x.identity.generals.reverse(),
      profile:x=>x.identity.generals[0].hp++,
      extra:x=>x.identity.generals[0].portable=["unregistered"],
    }))reject(changed(s,edit),label);
  }
  const single=identity(8),double=identity(8,true);
  reject({...double,id:single.id},"two spies in a single-spy game");
  reject({...single,id:double.id},"missing second spy");
});

test("the reserved identity namespace cannot label unrelated custom games",()=>{
  const ordinary=identity(5);
  const local={id:"local-four-cards",seats:ordinary.seats.slice(0,2),cards:ordinary.cards.filter(c=>c.effect.kind!=="program").slice(0,4),
    initialHand:1,drawCount:1,baseRange:1,attackLimit:1};
  checkScenario(local);
  assert.equal(heroScenarioById(local.id),undefined);
  assert.equal(isHeroScenarioId(local.id),false);
  for(const id of [ordinary.id,heroIdentity(pinned.versionKey).id,heroCompositions[0].scenarioId,
      installedIdentity(mixed).id,"identity-1-5-2","identity-unregistered","identity-pool-4-5-458.1166.1931.679.2017"]){
    reject({...local,id},"not an identity draft");
  }
  for(const id of ["identity-unregistered","identity-1-5-2",ordinary.id+"-extra","identity-pilot-1-5-"+unknown])
    reject({...ordinary,id},"unregistered id");
  const custom={...ordinary,id:"local-table"};
  checkScenario(custom);
  for(const profile of [profileFor(mixed[0]),pinned.general,{...stock[0].general,name:pinned.versionKey}]){
    const forged={...custom,identity:{...custom.identity,generals:custom.identity.generals.with(0,profile)}};
    reject(forged,"unreviewed local roster");
    assert.equal(inIdentityPool(forged,pinned.versionKey),false);
  }
});

test("a local identity table can reorder stock profiles but cannot alter the printed loadout",()=>{
  const local=structuredClone(identity(5));
  local.id="local-table";
  local.identity.generals=local.identity.generals.slice(0,6).reverse();
  const valid=structuredClone(local),m=newMatch(local,73);
  assert.deepEqual(m.state.scenario,valid);
  const before=encode(m);
  for(const change of [
    h=>h.skills.pop(),h=>h.skills.reverse(),h=>h.hp++,h=>h.faction="群",h=>h.name="unknown",
    h=>h.revision=1,h=>h.skills.push("extra"),
  ])reject(changed(valid,s=>change(s.identity.generals.at(-1))),"altered stock profile");
  let reads=0;
  const withGetter=structuredClone(valid);
  Object.defineProperty(withGetter.identity.generals[0],"skills",{get(){reads++;return []}});
  reject(withGetter,"getter in local roster");
  assert.equal(reads,0);
  local.identity.roles.reverse();
  local.identity.generals[0].skills.pop();
  local.identity.generals.reverse();
  assert.deepEqual(m.state.scenario,valid);
  assert.equal(encode(m),before);
  assert.equal(encode(restore(valid,before)),before);
  assert.throws(()=>m.state.scenario.identity.generals[0].skills.pop());
});

test("fixed decoders reject foreign rule packs while policy-approved local modifiers survive",()=>{
  const one=installedIdentity([fixed[0].versionKey,...poolKeys.slice(0,4)]);
  const other=installedIdentity([fixed[1].versionKey,...poolKeys.slice(0,4)]);
  assert.notEqual(one.rulePack,other.rulePack);
  for(const row of fixed){
    const pinnedPack=heroIdentity(row.versionKey).rulePack;
    assert.equal(typeof pinnedPack,"string");
    assert.throws(()=>heroIdentity(row.versionKey,pinnedPack),/Unsupported identity content/);
  }
  const crossed={...one,id:other.id,identity:other.identity};
  reject(crossed,"pack from a different pool");
  assert.equal(inIdentityPool(crossed,fixed[1].versionKey),false);
  const custom=modifier("@distance");
  for(const s of [one,heroScenarioById(one.id.replace("pool-3-","pool-2-")),heroIdentity(pinned.versionKey),
      heroIdentity(fixed[0].versionKey),...heroCompositions.map(row=>heroPoolIdentity(row.key))]){
    assert.deepEqual(heroScenarioById(s.id,s.rulePack),s);
    assert.throws(()=>heroScenarioById(s.id,custom),s.id);
    reject({...s,rulePack:custom},"custom pack on a fixed layout");
    if(s.rulePack!==undefined)reject({...s,rulePack:undefined},"missing declared pack");
  }
  const restricted=pilots.find(row=>row.identity.customRules&&row.identity.forbiddenQueries.includes("@rank"));
  for(const s of [identity(5),identity(8,true),heroIdentity(restricted.versionKey)]){
    const configured={...s,rulePack:custom};
    checkScenario(configured);
    assert.deepEqual(heroScenarioById(s.id,custom),configured);
  }
  const forbidden=modifier("@rank");
  checkScenario({...identity(5),rulePack:forbidden});
  reject({...heroIdentity(restricted.versionKey),rulePack:forbidden},"forbidden modifier");
  assert.throws(()=>heroScenarioById(heroIdentity(restricted.versionKey).id,forbidden));
});

test("colliding stock version IDs have one equivalent layout, including historical eight-seat decoding",()=>{
  const seen=new Map();
  let shared=0;
  for(const row of heroCatalog)for(const n of row.identity.counts){
    const expected=heroIdentity(row.versionKey,undefined,n),id=heroLegacyId(row,n);
    assert.equal(expected.id,id);
    if(seen.has(id)){
      assert.deepEqual(expected,seen.get(id),id);
      shared++;
    }else seen.set(id,expected);
  }
  assert.ok(shared>0);
  const double=identity(8,true);
  assert.ok(!seen.has(double.id));
  seen.set(double.id,double);
  for(const [id,expected] of seen){
    assert.equal(isHeroScenarioId(id),true,id);
    assert.deepEqual(heroScenarioById(id),expected,id);
    checkScenario(expected);
  }
});

test("previous and current pool editions keep their exact draft commands through cold restore",()=>{
  const current=installedIdentity(mixed);
  const previous=heroScenarioById(current.id.replace("pool-3-","pool-2-"));
  assert.equal(ruleEdition(previous),0);
  assert.equal(ruleEdition(current),1);
  assert.deepEqual(previous.identity,current.identity);
  const stock=identity(5),legacy=encode(newMatch({...stock,rulePack:undefined},49));
  assert.equal(encode(restore(stock,legacy)),legacy);
  for(const s of [previous,current,identity(8,true),heroPoolIdentity(heroCompositions[0].key)]){
    const opening=newMatch(s,49);
    const chosen=submit(opening,legalActions(opening.state)[0]);
    const text=encode(chosen),restored=restore(heroScenarioById(s.id),text);
    assert.equal(encode(restored),text);
    assert.deepEqual(restored.state.prompt,chosen.state.prompt);
    if(s===previous||s===current)assert.throws(()=>restore(s===previous?current:previous,text));
  }
});

test("every historical layout reproduces pre-unification save bytes at all draft steps",()=>{
  const fixture=JSON.parse(readFileSync(new URL("./fixtures/unified/layouts-v3.json",import.meta.url),"utf8"));
  const ids=new Set(fixture.rows.map(r=>r.id));
  assert.equal(ids.size,87);
  assert.equal(fixture.rows.length,ids.size);
  for(const h of heroCatalog)for(const n of h.identity.counts)assert(ids.has(heroLegacyId(h,n)));
  assert(ids.has(identity(8,true).id));
  for(const group of heroCompositions)assert(ids.has(group.scenarioId));
  for(const {id,seed,sha256} of fixture.rows){
    const scenario=heroScenarioById(id);
    assert.equal(scenario.id,id);
    let current=newMatch(scenario,seed);
    const old=JSON.parse(encode(current));
    old.rules=saveIdentity(scenario,loadNamedPack(scenario.rulePack));
    let m=restore(scenario,JSON.stringify(old));
    assert.notEqual(old.rules,JSON.parse(encode(current)).rules);
    const digest=createHash("sha256");
    digest.update(encode(m)+"\n");
    while(m.state.draft){
      assert(m.state.revision<scenario.seats.length);
      const choices=legalActions(m.state);
      assert.deepEqual(legalActions(current.state),choices);
      const action=choices[m.state.revision%choices.length];
      m=submit(m,action);
      current=submit(current,action);
      const modern=JSON.parse(encode(current));
      assert.equal(JSON.stringify({...modern,rules:old.rules}),encode(m));
      digest.update(encode(m)+"\n");
    }
    assert.equal(m.state.revision,scenario.seats.length);
    assert.deepEqual({...current.state,rules:m.state.rules},m.state);
    digest.update(JSON.stringify([m.state.first,m.state.players.map(p=>[p.role,p.general]),m.state.initialOrder]));
    assert.equal(digest.digest("hex"),sha256,"Opening drifted for "+id);
    const saved=encode(m),cold=restore(heroScenarioById(id),saved);
    assert.equal(encode(cold),saved);
    assert.deepEqual(cold.state,m.state);
    assert.deepEqual(restore(heroScenarioById(id),encode(current)).state,current.state);
  }
});
