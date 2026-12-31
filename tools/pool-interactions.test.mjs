import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {test} from "node:test";
import {poolKeys} from "../content/installed-pool.ts";
import {interactionCases,matrixCases} from "./pool-interactions.mjs";
import {siblingRow,successorCases} from "./pool-successors.mjs";

const key=page=>"msgs-"+page+"-classic";
const fingerprint=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const plan=cases=>cases.map(({id,seed,pool})=>[id,seed,pool]);

test("selecting individual matrix seeds preserves the original policy, pool and cold schedule",()=>{
  const blocks=Array.from({length:395},(_,i)=>[i]);
  const all=matrixCases(blocks,[]);
  const selected=matrixCases(blocks,["10258","10165","10155","10009"]);
  assert.equal(all.length,blocks.length);
  assert.deepEqual(selected,[9,155,165,258].map(i=>all[i]));
  assert.deepEqual(selected[0],{block:[9],seed:10009,varied:true,cold:true});
  assert.deepEqual(selected.at(-1),{block:[258],seed:10258,varied:false,cold:false});
  for(const seeds of [["10009","10009"],["10395"],["10000","010009"],["--wrong"]])
    assert.throws(()=>matrixCases(blocks,seeds),/matrix seed/);
});

test("a sibling row binds the entire ordered menu to one revision",()=>{
  const actions=[0,1,2].map(choice=>({stamp:7,choice}));
  const entries=actions.map(action=>({action,next:{revision:8}}));
  for(const chosen of [0,1,2]){
    const siblings=entries.filter((_,i)=>i!==chosen);
    assert.deepEqual(JSON.parse(siblingRow(7,actions,chosen,siblings)),{revision:7,actions,chosen,siblings});
    assert.throws(()=>siblingRow(7,actions,chosen,siblings.slice(1)),/Incomplete sibling/);
    assert.throws(()=>siblingRow(7,actions,chosen,siblings.slice().reverse()),/Reordered sibling/);
    assert.throws(()=>siblingRow(6,actions,chosen,siblings),/Wrong menu revision/);
  }
  assert.throws(()=>siblingRow(7,actions,-1,entries),/Missing selected/);
  assert.throws(()=>siblingRow(7,[actions[0],actions[0]],1,[entries[0]]),/Duplicate public/);
  assert.throws(()=>siblingRow(7,actions.slice(0,2),1,[{...entries[0],next:{revision:9}}]),/Wrong sibling/);
  assert.equal(JSON.parse(siblingRow(7,actions.slice(0,1),0,[])).chosen,0);
});

test("each successor rotation independently covers all pairs at equal frequency",()=>{
  const six=poolKeys.slice(0,6);
  const rows=six.map((_,i)=>six.flatMap((_,j)=>i===j?[]:[j]));
  assert.deepEqual(successorCases(six,()=>rows,true).map(x=>x.epoch),
    [0,1,2,3].flatMap(i=>rows.map(()=>i)));
  for(const [wrong,message] of [
    [[rows[0]],/Missing pairs in epoch 2/],
    [[...rows,rows[0]],/Unbalanced seats in epoch 2/],
    [[...rows,[0,1,2,3,3]],/Invalid five-seat/],
    [[...rows,[0,1,2,3,6]],/Invalid five-seat/],
  ]){
    let epoch=0;
    assert.throws(()=>successorCases(six,()=>epoch++===2?wrong:rows,true),message);
  }
});

test("the original 400 tables cover 79 versions and 1,933 distinct pairs",()=>{
  const cases=interactionCases(poolKeys);
  assert.equal(cases.length,400);
  const seen=new Set(),pairs=new Set(),tables=new Map();
  for(const [i,{id,pool}] of cases.entries()){
    assert.equal(id,i);
    assert.equal(pool.length,5);
    assert.equal(new Set(pool).size,5);
    for(const [j,version] of pool.entries()){
      seen.add(version);
      for(const other of pool.slice(0,j))pairs.add([version,other].sort().join("|"));
    }
    const row=pool.join("|");
    tables.set(row,(tables.get(row)??0)+1);
  }
  assert.deepEqual(seen,new Set(poolKeys.slice(0,79)));
  assert.equal(pairs.size,1933);
  assert.equal(tables.size,200);
  assert.equal([...tables.values()].filter(n=>n===6).length,40);
  assert.equal([...tables.values()].filter(n=>n===1).length,160);
  const rows=plan(cases);
  assert.deepEqual(rows[0],[0,8347,[2153,3101,3004,2797,2468].map(key)]);
  assert.deepEqual(rows[1],[1,22022,[458,351,1016,3664,3807].map(key)]);
  assert.deepEqual(rows[79],[79,9431,[13676,2731,1602,3776,3439].map(key)]);
  assert.deepEqual(rows[399],[399,11291,[12848,1532,4084,1556,3521].map(key)]);
  // Every id, seed and ordered seat list from the original diagnostic run.
  assert.equal(fingerprint(rows),"6f595895d08067757ece9bd42e68c85c937cee249378a286cfae24182d45f139");
});

function pick(labels){
  const options=labels.map(label=>({label}));
  return {prompt:{kind:"pick",options},actions:options.map((_,index)=>({type:"choose",index}))};
}
const views=[
  pick(["取消","不选","选择甲","跳过","选择乙","拒绝","放弃","结束"]),
  pick(["放弃","不要"]),
  {prompt:{kind:"play"},declined:["used"],actions:[
    {type:"end"},{type:"activate",name:"used"},{type:"activate",name:"open"},
    {type:"play"},{type:"recast"},{type:"activate",name:"other"}
  ]},
  {prompt:{kind:"play"},declined:["used"],actions:[{type:"end"},{type:"activate",name:"used"}]},
  {prompt:{kind:"respond"},actions:[{type:"pass"},{type:"respond"}]},
  {prompt:{kind:"play"},actions:[{type:"end"},{type:"play"},{type:"recast"}]}
];

function choices({select}){
  return Array.from({length:96},(_,i)=>{
    const view={...views[i%views.length],turn:{number:i%17===0?0:i+1}};
    const {actions,turn}=view;
    const action=select(view,actions[0]),index=actions.indexOf(action);
    assert(index>=0);
    if(turn.number===0)assert.equal(index,0);
    if(view.prompt.kind==="play")assert.notEqual(action.name,"used");
    return index;
  });
}

test("the four policies reproduce the original public decisions, including skipped random draws",()=>{
  const cases=interactionCases(poolKeys),trace=cases.map(choices);
  assert(trace[0].every(i=>i===0));
  assert(trace[79].some(i=>i!==0));
  // 96 synthetic decisions per seed, evaluated by the original policy.
  assert.equal(fingerprint(trace),"77acfd1bce3baef052afe3218ffdded59da50dd21f261a8e69045d3443d7b9c0");
  const view={...views[0],turn:{number:1}};
  assert.throws(()=>cases[79].select(view,{type:"choose",index:99}),/bot action/);
});

test("any range can run independently in any order after appending new versions",()=>{
  const original=interactionCases(poolKeys.slice(0,79));
  const expected=original.map(choices);
  const expanded=interactionCases(Object.freeze([...poolKeys,key(900001),key(900002)]));
  assert.deepEqual(plan(expanded),plan(original));
  for(const [start,count] of [[399,1],[75,8],[145,15],[0,10]]){
    for(const row of expanded.slice(start,start+count).reverse()){
      assert.deepEqual(choices(row),expected[row.id]);
    }
  }
  assert.deepEqual(choices(interactionCases(poolKeys)[79]),expected[79]);
});

test("missing or substituted historical versions cannot silently change the matrix",()=>{
  const keys=poolKeys.slice(0,79);
  for(const invalid of [keys.slice(1),[keys[1],...keys.slice(1)],[key(900001),...keys]]){
    assert.throws(()=>interactionCases(invalid),/historical interaction pool prefix/);
  }
});
