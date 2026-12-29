import assert from "node:assert/strict";
import {test} from "node:test";
import {actors} from "../standard/lab.ts";
import {probes} from "../standard/probes.ts";
import {compileTraining} from "./compile-training.mjs";
import {accountOwner,licensed,openingDebit,parityAction,printedAbility} from "../engine/abilities/training.ts";
import {decisionFor,tactic} from "../engine/abilities/decisions.ts";
import {trainingDecisions as book,trainingLedgers} from "../content/training-ledgers.ts";
import {aliases,moduleKind,rewrite,substitutions} from "./hero-renaming/rename.mjs";

const setup=(general,training=true)=>({
  scenario:{training:training?{captain:null}:undefined,seats:[{general}]},
});
const fixture=name=>{
  const hero=actors.find(row=>row.name===name);
  assert(hero);
  return hero;
};

test("each ledger follows the printed permission on the initial seat",()=>{
  const former={
    endurance:"司马懿·神",flame:"陆逊·神",deathSilence:"蔡文姬",weather:"诸葛亮·神",
    lastStand:"周泰",fury:"吕布·神",rotation:"刘备·神",previousTargets:"王平",
    tokenSupply:"陆绩",loan:"张辽·神",nightmare:"关羽·神",
  };
  assert.deepEqual(Object.keys(trainingLedgers),Object.keys(former));
  for(const [ledger,name] of Object.entries(former)){
    const key=trainingLedgers[ledger];
    const frozen=fixture(name);
    const p={seat:0,general:frozen,silenced:true};
    for(const h of actors)assert.equal(accountOwner(setup(h),p,ledger),h.name===name);
    const other={...frozen,name:"新印刷名"};
    assert(accountOwner(setup(other),p,ledger));
    assert(!accountOwner(setup(other,false),p,ledger));
    assert(!accountOwner(setup(other),{...p,seat:1},ledger));
    const fake={...frozen,skills:[]};
    assert(!accountOwner(setup(fake),{...p,seized:{skill:key},spent:[key]},ledger));
    assert(!printedAbility({general:{...other,versionKey:"msgs-123-classic"}},key));
    assert(!printedAbility({general:{...other,portable:[key]}},key));
  }
});

test("only the thirteen recorded uses are licensed, with one captain condition",()=>{
  const permitted=new Set(["绽火","拜印","业炎","涅槃","乱武","奇谋","雄乱","破势","鸿举","魂姿","志继","凿险","若愚"]);
  const person={seat:0};
  for(const h of actors){
    const g=setup(h);
    for(const skill of h.skills)assert.equal(licensed(g,person,skill),permitted.has(skill)&&skill!=="若愚");
    g.scenario.training.captain=0;
    for(const skill of permitted)assert.equal(licensed(g,person,skill),h.skills.includes(skill));
    assert.equal(openingDebit(g,person),h.name==="甘宁·神"?3:0);
    assert.equal(openingDebit(setup(h,false),person),0);
    assert(!licensed(setup(h,false),person,h.skills[0]));
  }
});

test("the bench compiler rejects missing or ambiguous account authority",()=>{
  assert.throws(()=>compileTraining([...probes,probes[0]]),/duplicate bench name/);
  assert.throws(()=>compileTraining(probes.filter(p=>p.name!=="周泰")),/one initial holder/);
  assert.throws(()=>compileTraining([...probes,{name:"错印",skills:["不屈"]}]),/one initial holder/);
  const switched=probes.map(h=>h.name==="周泰"?{...h,name:"新名"}:h);
  const emitted=compileTraining(switched);
  assert(!emitted.includes("周泰"));
  assert(emitted.includes('("新名", ["不屈"])'));
});

test("each price is attached to one decision, independent of public captions",()=>{
  assert.equal(book.actions.length,6);
  for(const action of book.actions){
    assert.equal(tactic(action.op),action);
    assert.equal(decisionFor(action.key),action);
    assert.equal(action.price,Number(action.op!=="extraTurn"));
    assert(Object.isFrozen(action));
  }
  assert.throws(()=>decisionFor("极略 · 完杀"),/Unknown/);
  assert.throws(()=>tactic("alias"),/Missing/);
  for(let i=0;i<20;i++){
    const a=parityAction(i);
    assert.equal(a.mode,i%2?"damage":"linkAndDiscard");
    assert.equal(a.wire,i%2?"奇袭":"横置");
  }
  for(const n of [-2,2.5,NaN,Infinity])assert.throws(()=>parityAction(n));
});

test("the alternate roster transforms literal data only and never rewrites implementation branches",()=>{
  const spec=aliases([{versionKey:"msgs-1-classic",profile:{name:"甲"},
    skills:[{key:"旧技",programs:[{kind:"query",executable:{id:100007}}]}]}]);
  const table=substitutions(spec);
  assert.equal(moduleKind("engine/atomic/queries.ts"),undefined);
  const predicate='function branch(v){return v==="甲"||v===100007}';
  const input='const data={name:"甲",key:"旧技",id:100007};'+predicate;
  assert.equal(rewrite("engine/atomic/queries.ts",input,table),input);
  const altered=rewrite("content/skill-queries.ts",input,table);
  assert(altered.endsWith(predicate));
  assert(altered.includes('name:"本名0号"')&&altered.includes("150007"));
  assert.equal(substitutions(spec,true).apply(altered),input);
  assert.throws(()=>aliases([{versionKey:"msgs-1-classic",profile:{name:"甲"},
    skills:[{key:"甲",programs:[]}]}]),/Ambiguous/);
});
