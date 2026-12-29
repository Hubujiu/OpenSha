// Replay public commands on real tables. The Lean side receives just the
// admitted keys, the ordered request, seed, wire ID and chosen indices.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {heroCatalog} from "../content/hero-catalog.ts";
import {inIdentityPool,poolFromId,poolKeys,ruleEdition,ruleIdentity} from "../content/identity-pool.ts";
import {localRulePack} from "../content/selected.ts";
import {project} from "../engine/kernel.ts";
import {newMatch,submit,restore,encode} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";
import {readPack} from "../engine/ruleset/pack.ts";
import {admitCatalog,admittedKeys,catalogSource,productionCatalog} from "../engine/skill-dsl/catalog.ts";
import {perspective} from "../engine/view.ts";
import {admittedIdentity,heroScenarioById,heroVersion,unifiedIdentity} from "../standard/unified-identity.ts";
import {startChosenProductTable} from "../standard/product-table.ts";

const catalog=heroCatalog.map(h=>h.versionKey);
assert.deepEqual(poolKeys,catalog);
assert.deepEqual(admittedKeys(productionCatalog),catalog);

const pending=[],widths=new Set(),firstSeats=new Set(),seen=new Set(),versions=new Set();
const stats={products:catalog.length,drafts:0,promoted:0,restricted:0,legacy:0,commands:0,refusals:0,tampered:0};
const keep=(label,request,expected,actual)=>pending.push({label,input:{request,actual},expected});
const version=h=>{
  const key=heroVersion(h);
  assert(key && key===h.versionKey);
  return key;
};

function bundleOrder(s){
  const keys=catalog.filter(k=>inIdentityPool(s,k));
  const packs=heroCatalog.filter(h=>keys.includes(h.versionKey)&&h.identity.rulePack)
    .map(h=>JSON.parse(h.identity.rulePack));
  if(localRulePack!==undefined)packs.push(readPack(localRulePack));
  const expected=packs.length?{version:1,rules:packs.flatMap(p=>p.rules),labels:packs.flatMap(p=>p.labels)}:undefined;
  assert.deepEqual(s.rulePack===undefined?undefined:JSON.parse(s.rulePack),expected);
  return keys;
}

function record(label,s,seed,keys,{allowed=catalog,wanted=null,moves}={}){
  let match=newMatch(s,seed);
  const initial=match.state,frame=project(initial);
  const {id}=s,edition=ruleEdition(s);
  const actors=[...initial.draft.order],candidates=initial.draft.pool.map(row=>row.map(version));
  // Keep the license independent even when the requested order happens
  // to be the complete receipt. A test may corrupt either one in isolation.
  const request={id,edition,seed,allowed:[...allowed],keys:[...keys],wanted,picks:[]};
  const actual={id,edition,versions:s.identity.generals.map(version),bundleOrder:bundleOrder(s),
    roles:frame.people.map(p=>p.role),first:initial.first,actors,count:frame.count,candidates,
    projected:frame.pool,rng:initial.rng,initialOrder:[],chosen:[],generals:[]};
  assert.equal(frame.ruleEdition??0,edition);
  assert.deepEqual(frame.pool,initial.draft.pool.map(row=>row.map(ruleIdentity)));
  assert.deepEqual(poolFromId(id).generals.map(version),actual.versions);
  if(moves)assert.equal(moves.length,5);
  for(let i=0;i<5;i++){
    const g=match.state,{actor,kind}=g.prompt;
    assert.equal(kind,"draft");
    assert.equal(actor,actors[i]);
    assert.deepEqual(g.draft.order,actors.slice(i));
    const view=perspective(g,actor);
    assert.deepEqual(view.candidates.map(version),candidates[actor]);
    if(!i)for(const other of actors.slice(1))assert.deepEqual(perspective(g,other).candidates,[]);
    const options=legalActions(g);
    assert.deepEqual(options.map(a=>a.index),candidates[actor].map((_,k)=>k));
    const pick=moves?.[i]??options[(seed+i)%options.length];
    assert.equal(pick.type,"choose");
    assert.equal(pick.actor,actor);
    request.picks.push({actor,index:pick.index});
    match=submit(match,pick);
    const next=project(match.state);
    actual.chosen.push(version(match.state.players[actor].general));
    actual.generals.push(next.people[actor].general);
    if(i<4){
      assert.deepEqual(next.pool,actual.projected);
      assert.equal(match.state.rng,actual.rng);
      assert.deepEqual(match.state.initialOrder,[]);
    }
    stats.commands++;
  }
  assert.equal(match.state.draft,null);
  actual.initialOrder=match.state.initialOrder;
  assert.equal(actual.initialOrder.length,s.cards.length);
  if(wanted!==null){
    assert.equal(actual.candidates[0][0],wanted);
    assert.equal(version(match.state.players[0].general),wanted);
    seen.add(wanted);
    stats.promoted++;
  }
  widths.add(actual.count);
  firstSeats.add(actual.first);
  actual.chosen.forEach(k=>versions.add(k));
  if(allowed!==catalog)stats.restricted++;
  if(!edition)stats.legacy++;
  stats.drafts++;
  keep(label,request,actual);
  return {request,actual,match};
}

const rotate=(rows,n)=>rows.slice(n).concat(rows.slice(0,n));
const previous=id=>id.replace("identity-pool-3-5-","identity-pool-2-5-");
const records=[];
for(let n=5;n<=catalog.length;n++){
  const keys=rotate(catalog,(n*13+7)%catalog.length).slice(0,n);
  if(n%2===0)keys.reverse();
  const seed=n===5?0:n===10?0xffffffff:n===15?0x80000000:Math.imul(n,2654435761)>>>0;
  const s=unifiedIdentity(keys),old=heroScenarioById(previous(s.id));
  const a=record("current-"+n,s,seed,keys);
  const b=record("archived-"+n,old,seed,keys);
  assert.equal(a.request.edition,1);
  assert.equal(b.request.edition,0);
  for(const f of ["roles","first","actors","count","candidates","projected","rng","initialOrder","chosen","generals"])
    assert.deepEqual(a.actual[f],b.actual[f],"edition changed "+f);
  records.push(a);
}

// Reach every installed version through the same command path as the UI.
// This includes the no-op exchange with the original first candidate.
const seed=8932,base=record("unmodified",unifiedIdentity(),seed,catalog);
for(const wanted of catalog){
  const chosen=startChosenProductTable(wanted,seed);
  const r=record("promote-"+wanted,chosen.state.scenario,seed,catalog,{wanted,moves:chosen.moves});
  assert.equal(encode(r.match),encode(chosen));
  for(const f of ["roles","first","actors","count","bundleOrder","rng","initialOrder"])
    assert.deepEqual(r.actual[f],base.actual[f],"promotion changed "+f);
  if(wanted===base.actual.candidates[0][0])assert.equal(r.actual.id,base.actual.id);
  else assert.notEqual(r.actual.id,base.actual.id);
}
assert.deepEqual(seen,new Set(catalog));
assert.deepEqual(versions,new Set(catalog));
assert.deepEqual(widths,new Set([1,2,3]));
assert.deepEqual(firstSeats,new Set([0,1,2,3,4]));

// A genuine, separately admitted subset in a different order. No headless
// privilege or on-disk report can stand in for this catalog receipt.
const source=JSON.parse(catalogSource);
source.heroes=rotate(source.heroes,Math.floor(catalog.length/2)).slice(0,14).reverse();
const restricted=admitCatalog(JSON.stringify(source)),allowed=admittedKeys(restricted);
const limited=record("restricted-default",admittedIdentity(restricted),1729,allowed,{allowed});
const reduced=rotate(allowed,3).slice(0,7);
record("restricted-reordered",admittedIdentity(restricted,reduced),353,reduced,{allowed});
const outsider=catalog.find(k=>!allowed.includes(k));
assert.throws(()=>admittedIdentity(restricted,[outsider,...reduced]));
for(const {match} of [records[0],records[5],base,limited]){
  const wire=encode(match),decoded=restore(heroScenarioById(match.state.scenario.id),wire);
  assert.equal(encode(decoded),wire);
  assert.deepEqual(decoded.state.initialOrder,match.state.initialOrder);
}

// A malformed command, an unknown page and a valid but stale order fail
// before a report exists. A separate checker exercises forged observations.
function refuse(label,source,change){
  const request=structuredClone(source.request);
  change(request);
  keep("reject-"+label,request,null);
  stats.refusals++;
}
refuse("catalog",base,q=>q.allowed.push("msgs-0-classic"));
refuse("restricted",limited,q=>q.allowed.pop());
refuse("duplicate-license",limited,q=>q.allowed.push(q.allowed[0]));
refuse("duplicate-key",base,q=>q.keys[0]=q.keys[1]);
refuse("underfilled",records[0],q=>q.keys.pop());
refuse("wrong-actor",base,q=>q.picks[0].actor=q.picks[1].actor);
refuse("missing-seat",base,q=>q.picks.pop());
refuse("extra-choice",base,q=>q.picks.push(q.picks[0]));
refuse("wrong-edition",base,q=>q.edition=0);
refuse("invalid-seed",base,q=>q.seed=0x100000000);
refuse("outside-subset",limited,q=>{
  q.wanted=outsider;
  q.picks.find(p=>p.actor===0).index=0;
  // This would be a valid, canonical pool under the full license.
  q.id=unifiedIdentity(q.keys.map(k=>k===limited.actual.candidates[0][0]?outsider:k)).id;
});
refuse("stale-id",base,q=>q.keys.reverse());
refuse("ignored-choice",base,q=>{
  q.wanted=base.actual.candidates[0][0];
  q.picks.find(p=>p.actor===0).index=1;
});
for(const r of [records[0],records[5],records[10]])
  refuse("index-"+r.actual.count,r,q=>q.picks[0].index=r.actual.count);
for(const [label,invalid] of [
  ["leading-zero",base.request.id.replace("-5-","-5-0")],
  ["duplicate-page",base.request.id.replace(/\.[0-9]+$/,m=>m+m)],
  ["incomplete",base.request.id+"."],
  ["forged-page",base.request.id.replace(/\.[0-9]+$/,".0")],
]){
  assert.throws(()=>poolFromId(invalid));
  refuse(label,base,q=>q.id=invalid);
}
keep("authentic",base.request,true,base.actual);
for(const [label,change] of [
  ["aliases",r=>r.projected[0][0]="foreign"],
  ["wrong-position",r=>r.candidates[2].reverse()],
  ["repeated-version",r=>r.candidates[3][0]=r.candidates[4][0]],
  ["per-seat",r=>r.count--],
  ["roles",r=>r.roles[r.first]=2],
  ["first",r=>r.first=(r.first+1)%5],
  ["turn-order",r=>r.actors.reverse()],
  ["version-order",r=>r.versions.reverse()],
  ["rule-precedence",r=>r.bundleOrder.reverse()],
  ["wrong-edition",r=>r.edition=0],
  ["wrong-id",r=>r.id=previous(r.id)],
  ["random-stream",r=>r.rng++],
  ["deck",r=>r.initialOrder.reverse()],
  ["other-valid-candidate",r=>r.chosen[0]=r.candidates[r.first].find(k=>k!==r.chosen[0])],
  ["wrong-rule-name",r=>r.generals[0]=""],
]){
  const fake=structuredClone(base.actual);
  change(fake);
  assert.notDeepEqual(fake,base.actual);
  keep("tamper-"+label,base.request,false,fake);
  stats.tampered++;
}

const formal=fileURLToPath(new URL("../formal/",import.meta.url));
const lake=process.platform==="win32"?"lake.exe":"lake";
const result=spawnSync(lake,["env","lean","-DautoImplicit=false","-DwarningAsError=true",
  "--run","IdentityPoolChecks.lean"],{
  cwd:formal,input:pending.map(r=>JSON.stringify(r.input)).join("\n")+"\n",
  encoding:"utf8",maxBuffer:64*1024*1024,windowsHide:true,timeout:180000,
});
if(result.error||result.status!==0){
  const reason=result.error?.message??result.signal??"exit "+result.status;
  throw Error(["IdentityPoolChecks failed: "+reason,result.stderr?.trim().slice(-2048),
    result.stdout?.trim().slice(-768)].filter(Boolean).join("\n"),{cause:result.error});
}
const lines=result.stdout.trim().split(/\r?\n/);
assert.equal(lines.length,pending.length);
for(const [i,row] of pending.entries())assert.deepEqual(JSON.parse(lines[i]),row.expected,row.label);
console.log("IDENTITY_POOL "+JSON.stringify({...stats,checks:lines.length}));
