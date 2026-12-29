import assert from "node:assert/strict";
import {test} from "node:test";
import {skillHistory} from "../content/skill-history.ts";
import {wuSkillLibrary} from "../content/wu-skill-library.ts";
import {compileHistory,historyOperations} from "../engine/skill-dsl/history.ts";
import {historyPrograms} from "../engine/skill-dsl/installed.ts";
import {committedEdit,allNear,distanceCredit,meetsThreshold,turnFlag} from "../engine/atomic/history.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {admitCatalog,catalogSource,productionCatalog} from "../engine/skill-dsl/catalog.ts";
import {admitSkillLibrary} from "../engine/skill-dsl/admission.ts";

const plans=()=>structuredClone(skillHistory);
test("scope, phase, sequence, cost and owner evidence are checked before a counter can run",()=>{
  assert.deepEqual(compileHistory(plans()),historyPrograms);
  for(const a of historyPrograms)for(const op of historyOperations(a))
    assert(atomicCapabilities.some(c=>c.operation===op));
  for(const mutate of [
    x=>x.push(x[0]),x=>x[1].id=x[0].id,x=>x[0].versionKey=x[2].versionKey,
    x=>x[0].shape="any",x=>x[0].body[0][1]=0,x=>x[0].body[0][1]=33,
    x=>x[0].body[0][2].push(1),x=>x[0].body[1][2][1]=-1,
    x=>x[0].body[1]=x[0].body[0],x=>x[0].body[0][2]=["draw",2],
    x=>x[1].responses.push("evade"),x=>x[1].responses[0]="attack",x=>x[1].scope="turn",
    x=>x[1].body[0][1]=0,x=>x[1].body[0][2]=["draw",17],x=>x[1].listen="use",
    x=>x[2].shape="slash",x=>x[2].responses=[],x=>x[2].body.push(["allNear",["moreTargets",1]]),
    x=>x[2].body=[["allNear",["moreTargets",3]]],x=>x[2].body=[["reduceDistance",0]],
    x=>x[2].body=[["execute",()=>true]],x=>x[2].body=[],x=>x[2].native=true,
  ]){
    const x=plans();mutate(x);assert.throws(()=>compileHistory(x),/Invalid skill DSL/,String(mutate));
  }
  const x=plans();
  let called=false;
  Object.defineProperty(x[0],"title",{get(){called=true;return "forged"}});
  assert.throws(()=>compileHistory(x));assert.equal(called,false);
});

test("composed ordinal edits use the shared committed ordinal and stop at the declared bound",()=>{
  const changed=plans()[0];
  changed.body=[["onCount",2,["denyResponse"]],["onCount",2,["addUseDamage",2]],
    ["onCount",4,["addUseDamage",1]]];
  const [counter]=compileHistory([changed]);
  assert.deepEqual([0,1,2,3,4,5].map(n=>committedEdit(counter,n)),[
    {advance:true,deny:false,bonus:0},{advance:true,deny:true,bonus:2},
    {advance:true,deny:false,bonus:0},{advance:true,deny:false,bonus:1},
    {advance:false,deny:false,bonus:0},{advance:false,deny:false,bonus:0},
  ]);
  changed.body[0][1]=1;
  assert.equal(committedEdit(counter,0).deny,false);
});

test("closing thresholds and proximity queries observe only their own scoped evidence",()=>{
  const [,close,turn]=historyPrograms;
  const data=plans()[1];
  for(const threshold of [2,"hp","maxHp"]){
    data.body[0][1]=threshold;
    const [plan]=compileHistory([data]);
    const n=threshold==="hp"?3:threshold==="maxHp"?5:2;
    const flags=[turn.key+"/use","other/1",...Array.from({length:n},(_,i)=>close.key+"/"+i)];
    assert.equal(meetsThreshold(plan,flags.slice(0,-1),3,5),false);
    assert.equal(meetsThreshold(plan,flags,3,5),true);
    assert.equal(meetsThreshold(plan,[...flags,plan.key],3,5),false);
  }
  const tag=turn.key+"/use";
  assert.equal(distanceCredit(turn,[tag+"x",tag,tag,turn.key,close.key]),2);
  assert.equal(turnFlag(tag),true);assert.equal(turnFlag(close.key+"/use"),false);
  assert.equal(allNear([1,1,1,1]),true);
  assert.equal(allNear([1,1,1,2]),false);
});

test("library modifiers alone cannot claim the production use-counter version",()=>{
  const key=wuSkillLibrary.heroes[0].versionKey;
  const checked=productionCatalog.heroes.find(h=>h.versionKey===key).skills[0];
  assert.deepEqual(checked.programs.map(p=>p.executable.id),[134081,134082,134083,134084,400001]);
  assert.throws(()=>admitSkillLibrary(JSON.stringify(wuSkillLibrary)));
  const rules=rows=>rows.find(p=>p.kind==="library").data.skills[0].rules;
  const range=rows=>rules(rows).find(r=>r.forCards).forCards;
  for(const edit of [rows=>rows.shift(),rows=>rows.pop(),rows=>rows.reverse(),
    rows=>rows.at(-1).data.body[0][1]=3,rows=>rules(rows).find(r=>r.id===134084).replace.add.n=3,
    rows=>range(rows).cases.reverse(),rows=>range(rows).cases.pop(),
    rows=>range(rows).cases[1].name="闪",rows=>range(rows).rule.replace.fix.n=0]){
    const data=JSON.parse(catalogSource);
    edit(data.heroes.find(h=>h.versionKey===key).skills[0].programs);
    assert.throws(()=>admitCatalog(JSON.stringify(data)),/altered/,String(edit));
  }
});
