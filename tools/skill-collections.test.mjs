import {test} from "node:test";
import assert from "node:assert/strict";
import {skillCollections} from "../content/skill-collections.ts";
import {compileCollections,collectionOperations} from "../engine/skill-dsl/collections.ts";
import {collectionPrograms} from "../engine/skill-dsl/installed.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {visitFor,discountFor,visitSeats,receiveSuit,removeHeld,countExits,discountPrice,absentFamily,
  distanceFlag,distanceScope} from "../engine/skill-dsl/collection-book.ts";
import {runCollection} from "../engine/atomic/collections.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {newMatch,legalActions,submit} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {zhenHero,chunHero} from "../tests/collection-reference.ts";
import {chunDecision} from "../tests/h4b-chun-policy.ts";
import {zhenDecision} from "../tests/h4b-zhen-policy.ts";

const v=visitFor(zhenHero.versionKey),a=discountFor(chunHero.versionKey);
test("ordered collections admit only exact immutable programs and bounded input sets",()=>{
  assert.deepEqual(compileCollections(structuredClone(skillCollections)),collectionPrograms);
  for(const p of collectionPrograms){
    assert(Object.isFrozen(p)&&Object.isFrozen(p.take?.[1]??p.offer[1]));
    for(const op of collectionOperations(p))assert(atomicCapabilities.some(r=>r.operation===op),op);
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===p.key);
    const data=skill.programs.find(d=>d.kind==="collection").data;
    if(data.take)data.take[1]=[1,3];
    else data.draw[1]++;
    assert.doesNotThrow(()=>compileCollections([data]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const mutate of [
    p=>p.push(p[0]),([x,y])=>x.id=y.id,([x])=>x.id--,([x])=>x.versionKey+="-other",([x])=>x.key="do",
    ([x])=>x.title="",([x])=>x.at="play",([x])=>x.collection="import",([x])=>x.start[0]="all",
    ([x])=>x.start[1]="required",([x])=>x.seats[0]="reverse",([x])=>x.seats[1]="include",
    ([x])=>x.seats[3]=0,([x])=>x.seats[3]=3,([x])=>x.seats[4]=0,([x])=>x.seats[4]=10,([x])=>x.seats[4]=1.5,
    ([x])=>x.reveal[1]="equipment",([x])=>x.reveal[2]="many",([x])=>x.take[1]=[],([x])=>x.take[1]=[1,1],
    ([x])=>x.take[1]=[4],([x])=>x.take[3]="unlimited",([x])=>x.take[4]="match",([x])=>x.otherwise="give",
    ([x])=>x.cue="unknown id",([x])=>x.native="import",([x])=>x.run=()=>0,
    ([,y])=>y.limit="turn",([,y])=>y.at="end",([,y])=>y.draw[0]="other",([,y])=>y.draw[1]=21,
    ([,y])=>y.cost[2]=0,([,y])=>y.cost[3]="hand",([,y])=>y.cost[4]="phase",([,y])=>y.cost[5]="",
    ([,y])=>y.offer[1]=[],([,y])=>y.offer[3]="桃",([,y])=>y.offer[4]="any",([,y])=>y.offer[5]="free",
    ([,y])=>y.distance[1].push("锦囊"),([,y])=>y.distance[3]=["基本"],([,y])=>y.distance[3]=["装备"],
    ([,y])=>y.distance[4]="turn",([,y])=>y.cues.pop(),([,y])=>y.cues.fill("same"),([,y])=>y.cues[1]=y.draw[2]
  ]){
    const input=structuredClone(skillCollections);mutate(input);
    assert.throws(()=>compileCollections(input),undefined,String(mutate));
  }
});
test("clockwise fractions are frozen before skipping empty hands and are independent of the recipient",()=>{
  const live=[0,1,3,5,6];
  assert.deepEqual(visitSeats(v,live,5,5),[6,0,1]);
  assert.deepEqual(visitSeats(v,live,5,6),[6,0,1]);
  assert.deepEqual(visitSeats(v,live,5,1),[1,3,6]);
  assert.deepEqual(visitSeats(v,live,2,1),[]);
  assert.deepEqual(visitSeats(v,live,1,2),[]);
  const changed=structuredClone(v);
  changed.seats[4]=3;changed.take[1]=[1,3];
  const [other]=compileCollections([changed]);
  assert.deepEqual(visitSeats(other,live,5,1),[1,3]);
  for(let suit=0;suit<4;suit++)assert.notEqual(receiveSuit(other,suit),receiveSuit(v,suit));
  assert.deepEqual(removeHeld([0,2,3],2),[0,3]);
});
test("equipment credits and two independent absence conditions follow data even at zero price",()=>{
  assert.deepEqual([0,1,2,3,4].map(n=>discountPrice(a,n,8)),[3,2,1,0,0]);
  assert.deepEqual([0,1,2,3,4].map(n=>countExits(a,1,n)),[1,2,3,3,3]);
  assert.equal(discountPrice(a,0,1),1);
  for(const [cards,expected] of [[[],"both"],[["装备"],"both"],[["锦囊"],"slash"],
    [["基本"],"range"],[["延时","基本"],"none"]])assert.equal(absentFamily(a,cards).branch,expected);
  const changed=structuredClone(a);
  changed.cost[2]=5;changed.distance[3]=["延时"];changed.offer[1]=["装备"];
  const [other]=compileCollections([changed]);
  assert.equal(discountPrice(other,1,8),4);
  assert.equal(absentFamily(other,["基本"]).branch,"both");
  assert(distanceScope(a,[distanceFlag(a)],"锦囊"));assert(!distanceScope(other,[distanceFlag(a)],"锦囊"));
  assert(!distanceScope(a,[a.key],"延时"));assert(!distanceScope(a,[distanceFlag(a)],"基本"));
});
function reach(program,wanted,decide){
  let m=newMatch(pilotIdentity(5,program.versionKey),0);
  while(m.state.prompt&&m.state.revision<1000){
    const w=project(m.state).pilot.collection;
    if(w?.stage===wanted)return m;
    m=submit(m,decide(m.state));
  }
  throw Error("No "+wanted);
}
test("different starting seats remain distinct when the visited suffix is identical",()=>{
  const m=reach(v,"start",g=>zhenDecision(g,true)),s=project(m.state);
  const actions=legalActions(m.state),first=s.pilot.collection.choices.indexOf(s.owner),other=(first+1)%(actions.length-1);
  const t=project(submit(m,actions[first]).state),u=project(submit(m,actions[other]).state);
  assert.deepEqual(t.pilot.collection,u.pilot.collection);
  assert.notDeepEqual(t.pilot.collectionNotes,u.pilot.collectionNotes);
  assert.throws(()=>certify(s,u,command(actions[first])),/ordered collection/);
  const g=structuredClone(m.state);
  g.prompt.options[0].steps[0].first=g.prompt.options[1].target;
  assert.throws(()=>project(g),/Unbound collection option/);
});
test("the offered virtual attack binds the actual seat, voice receipt and printed program",()=>{
  const m=reach(a,"target",g=>chunDecision(g,"both",true)),s=project(m.state);
  const action=legalActions(m.state)[0],result=submit(m,action),t=project(result.state);
  assert.equal(t.pilot.collectionNotes[0].seats[0],s.pilot.collection.choices[0]);
  assert.equal(result.state.turn.attacks,m.state.turn.attacks);
  const fake=structuredClone(t);
  fake.pilot.collectionNotes[0].seats[0]=s.owner;
  assert.throws(()=>certify(s,fake,command(action)),/ordered collection/);
  const g=structuredClone(result.state);
  g.collectionNotes[0].seats[0]=s.owner;
  assert.throws(()=>project(g),/Detached offered attack/);
  const before=structuredClone(m.state),e=before.prompt.options[0].steps[0];
  delete before.prompt;
  for(const change of [{id:v.id},{target:s.owner},{id:-1},{stage:"start"}]){
    const snapshot=structuredClone(before);
    assert.throws(()=>runCollection(before,{...e,...change}));
    assert.deepEqual(before,snapshot);
  }
});
