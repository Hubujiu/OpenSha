import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {assertEffectShape} from "../engine/atomic/effect-schema.ts";
import {compileEffectSchema} from "./compile-effect-schema.mjs";

const reject=value=>assert.throws(()=>assertEffectShape(value),/Invalid Effect shape/);
const payment=after=>({kind:"payment",actor:0,count:1,title:"pay",equipment:true,cards:[3],after});
const frame=body=>({kind:"bus",frame:{op:"eval",body,key:{owner:0,id:1},
  event:{point:"signal/example",actor:0,target:null,name:"",family:"",amount:1,card:null}}});
const draw={kind:"draw",actor:1,count:1};

test("the checked-in grammar covers each distinct kind and payload, including grouped discriminators",()=>{
  const {nodes,routes,source}=compileEffectSchema();
  assert.equal(readFileSync(new URL("../engine/atomic/effect-schema.ts",import.meta.url),"utf8").replaceAll("\r\n","\n"),source);
  assert.equal(Object.keys(routes).length,149);
  assert.equal(Object.values(routes).flat().length,312);
  // One structural witness per TypeScript union arm. Game legality is tested
  // separately with real callers: these values are not execution permissions.
  function witness(ref){
    if(Array.isArray(ref))return ref[1];
    if(typeof ref==="string")return {integer:1,finite:0.5,boolean:false,string:"",null:null,
      undefined:undefined,signal:"signal/x",skill:"sk-1",effect:draw}[ref];
    const row=nodes[ref];
    if(row[0]==="list")return [];
    if(row[0]==="one")return row[2][0]??witness(row[1][0]);
    return Object.fromEntries(Object.entries(row[2]).map(([k,v])=>[k,witness(v)]));
  }
  for(const [kind,ids] of Object.entries(routes))for(const id of ids){
    const example={...witness(id),kind};
    assertEffectShape(example);
    reject({...example,unexpected:true});
    for(const key of Object.keys(example)){
      // Deliberately corrupt the type, since omitting a key can form another legal variant.
      reject({...example,[key]:()=>{}});
    }
  }
});

test("a new executable field fails compilation instead of opening the payload grammar",()=>{
  mkdirSync(".nsh",{recursive:true});
  const base=mkdtempSync(".nsh/effect-schema-");
  try{
    writeFileSync(base+"/model.ts",'export type Effect={kind:"call";execute:()=>void};');
    assert.throws(()=>compileEffectSchema(base,"model.ts"),/Unsupported Effect field type/);
  }finally{
    rmSync(base,{recursive:true,force:true});
  }
});

test("variants check their own fields, nested tags, nullable values and literal subtypes",()=>{
  const offer={kind:"offer",id:7,actor:1,target:0,cards:[],turn:1,stage:"reply",card:null};
  assertEffectShape(offer);
  reject({...offer,stage:"choose"});
  reject({...offer,stage:"unbound"});
  reject({...offer,card:undefined});
  const cursor={id:1,actor:0,block:0,index:1};
  const judge=cursor=>({kind:"judgeStart",judge:{reason:"event",actor:0,cursor}});
  assertEffectShape(judge(cursor));
  reject(judge({...cursor,kind:"eventChoice"}));
  const hit={kind:"damage",source:null,target:1,damage:1,nature:"fire",spread:false,card:undefined};
  assertEffectShape({kind:"applyDamage",hit,after:"redirect"});
  reject({kind:"applyDamage",hit,after:"damage"});
  reject({kind:"applyDamage",hit:{...hit,nature:"laser"}});
  const done={kind:"afterDamage",actor:1,source:null,amount:1,offerDone:true};
  assertEffectShape(done);
  reject({...done,offerDone:false});
  for(const count of [null,"1",NaN,Infinity,-Infinity,0.1,2**53])reject({...draw,count});
  const incomplete={kind:"distribute",actor:1,title:"split",count:2,priority:-0.25,others:true};
  reject(incomplete);
  const spread={...incomplete,allocation:{id:1,point:2}};
  assertEffectShape(spread);
  reject({...spread,allocation:{id:1}});
  reject({...spread,allocation:{id:1,point:"2"}});
  reject({...spread,priority:Infinity});
  const log=sourceId=>({kind:"logSkill",actor:1,name:"label",origin:{versionKey:"v",skillId:"s",sourceId,branchId:"b"}});
  assertEffectShape(log("sk-18"));
  reject(log("sk-"));
  reject(log("sk-3.14"));
});

test("payload inspection never invokes accessors and rejects hidden keys, sparse lists and inherited records",()=>{
  let reads=0;
  const accessor={get(){reads++;return 1;},enumerable:true};
  const inherited=Object.create(draw);
  const ids=[1,2];
  Object.defineProperty(ids,"0",accessor);
  for(const payload of [null,undefined,true,"draw",[],{},inherited,{kind:"toString"},{kind:"__proto__"},
    Object.defineProperty({...draw},"kind",accessor),Object.defineProperty({...draw},"count",accessor),
    Object.defineProperty({...draw},"hidden",{value:2}),{...draw,[Symbol("extra")]:1},
    {...payment([]),cards:ids},{...payment([]),cards:Array(2)},{...payment([]),cards:Object.assign([1],{x:1})}])
    reject(payload);
  assert.equal(reads,0);
  assertEffectShape(Object.freeze(Object.assign(Object.create(null),draw)));
});

test("recursive payments and bus expressions preserve aliases, revalidate changes and reject cycles",()=>{
  const shared={...draw};
  const job=payment([payment([shared]),shared]);
  assertEffectShape(job);
  assert.equal(job.after[0].after[0],shared);
  shared.count="corrupt";
  reject(job);
  const cycle=payment([]);
  cycle.after.push(cycle);
  reject(cycle);
  let program={act:{effect:{draw:{who:"owner",n:1}}}};
  for(let i=1;i<48;i++)program={seq:{first:program,rest:"skip"}};
  assertEffectShape(frame(program));
  reject(frame({ask:{yes:program,no:{act:{effect:{draw:{who:"unknown",n:1}}}}}}));
  const branch={ask:{yes:"skip",no:"skip"}};
  branch.ask.no=branch;
  reject(frame(branch));
  // A compact DAG must not trigger unbounded traversal.
  let sharedTree="skip";
  for(let i=0;i<35;i++)sharedTree={ask:{yes:sharedTree,no:sharedTree}};
  reject(frame(sharedTree));
});
