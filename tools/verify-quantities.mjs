import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {delimiter} from "node:path";
import {compileQuantity,installedProbes,programProbes} from "./quantity-runtime.mjs";

const rows=[];
const stats={quantity:0,accepted:0,rejected:0,installed:0,programs:{},scale:0,branch:0,
  prompts:0,commands:0,mutations:0,counterexamples:0};
function add(input,observed){
  rows.push({input,observed});
  stats[input.domain]++;
  if(input.domain==="quantity")stats[observed===null?"rejected":"accepted"]++;
  if(input.domain==="installed")stats.programs[input.id]=(stats.programs[input.id]??0)+1;
  if(input.domain==="branch"||input.domain==="scale"){
    stats.prompts+=observed.prompts.length;
    stats.commands+=observed.labels.filter(l=>l.automatic).length;
  }
}

// Exercise the real compiler functions. Only the IR token is interpreted
// here, never its source tree. The five installed cases below go through
// the host as well, including the choice and payment continuations.
function quantity(scope,expr){
  const i=stats.quantity;
  const sample={cards:i%11+1,loss:i%5,normal:i%7,amount:i%9+1,hp:i%7-2,maxHp:i%6+1};
  const input={domain:"quantity",payment:null,point:"",subject:"",...scope,expr,sample};
  let operand;
  try{operand=compileQuantity(input);}catch(error){
    assert.match(error.message,/^Invalid skill DSL:/);
    return add(input,null);
  }
  let value;
  if(Array.isArray(operand)){
    const [base,d]=operand;
    value=Math.max(0,(typeof base==="number"?base:sample[base])+d);
  }else if(typeof operand==="number")value=operand;
  else value=["selected","priceCount","cards"].includes(operand)?sample.cards:sample[operand];
  assert(Number.isSafeInteger(value));
  add(input,{operand,value});
}

const paid={count:"paidCards"},loss={lostHp:"owner"};
const normal={base:"normal",offset:0},amount={base:"amount",offset:0};
const subjects=["owner","source","recipient"];
const statsOf=subjects.flatMap(who=>["hp","maxHp"].map(stat=>({stat,who})));
const reads=[paid,loss,normal,amount,...statsOf];
const scopes=[
  ...["action","fixed32"].flatMap(slot=>[null,"variable",1,2,8,32,162].map(payment=>({slot,payment}))),
  {slot:"offer"},{slot:"offer",payment:"variable"},{slot:"fixed8"},
  {slot:"price"},{slot:"ceiling"},{slot:"ceiling",payment:"variable"},
  ...subjects.map(subject=>({slot:"hand",subject})),
  ...["replaceDraw","injured","prepare"].flatMap(point=>[null,1,2].map(payment=>({slot:"draw",point,payment}))),
];
for(const scope of scopes){
  for(const k of [-1,0,1,8,9,32,33,162,163,255,256,1.25])quantity(scope,k);
  for(const ref of reads){
    quantity(scope,ref);
    // A reference with coefficient zero must still be in scope.
    quantity(scope,{add:[1,{subtract:[ref,ref]}]});
    quantity(scope,{min:[ref,{add:[ref,1]}]});
    quantity(scope,{subtract:[1,ref]});
  }
  for(const expr of [
    {add:[paid,paid]},{add:[paid,{max:[1,{subtract:[6,4]}]}]},
    {add:[paid,{subtract:[amount,1]}]},{subtract:[amount,paid]},
    {add:[{subtract:[0,255]},255]},{add:[{subtract:[1,4]},5]},
    {subtract:[{stat:"maxHp",who:"recipient"},{stat:"hp",who:"recipient"}]},
    {base:"normal",offset:2,leak:1},{base:"amount",offset:1.5},{lostHp:"source"},
    {stat:"hp",who:"target"},{count:"price"},{add:[1,2],max:[1,3]},{divide:[2,1]},
    {min:[]},{subtract:[1]},{max:[1,2,3]},null,true,[],
  ])quantity(scope,expr);
}
for(const point of ["replaceDraw","injured"]){
  const ref=offset=>({base:point==="injured"?"amount":"normal",offset});
  const scope={slot:"draw",point};
  for(let i=-17;i<=17;i++){
    quantity(scope,ref(i));
    quantity(scope,{subtract:[ref(i),1]});
    quantity(scope,{add:[ref(i),1]});
    for(let j=-16;j<=16;j++)for(const op of ["min","max","subtract","add"])
      quantity(scope,{[op]:[ref(i),ref(j)]});
  }
  const deep=n=>n?{add:[0,deep(n-1)]}:ref(-1);
  const tree=n=>n?{max:[tree(n-1),tree(n-1)]}:ref(1);
  for(const expr of [deep(6),deep(7),tree(4),tree(5),{add:[tree(4),0]}])quantity(scope,expr);
}
for(const position of ["after","before","child","decline"])for(const expr of [
  paid,amount,{add:[paid,amount]},{subtract:[amount,paid]},{add:[1,{subtract:[paid,paid]}]},
])quantity({slot:"draw",point:"injured",payment:2,position},expr);
installedProbes(add);
programProbes(add);
assert(stats.accepted&&stats.rejected&&stats.prompts&&stats.commands);
assert.deepEqual(Object.keys(stats.programs),["200002","300004","300015","800006","900003"]);

// Falsification controls: retain the real host observation but change one
// premise supplied to Lean. Compare commands, not merely the changed input
// copied into the final view. Each edit must produce an observable mismatch.
const controls=[];
function challenge(name,find,edit,project=x=>x){
  const original=rows.find(({input,observed})=>observed!==null&&find(input));
  assert(original,"missing witness for "+name);
  const input=structuredClone(original.input);
  edit(input);
  controls.push({name,input,project,observed:original.observed});
}
challenge("static vs selected",q=>q.slot==="action"&&q.payment==="variable"&&q.expr===paid,
  q=>q.payment=2,r=>r.operand);
challenge("cancellation reads scope",q=>q.slot==="action"&&q.expr?.add?.[1]?.subtract?.[0]===paid,
  q=>q.payment=null);
challenge("child menu loses price",q=>q.position==="after"&&q.expr===paid,q=>q.position="child");
challenge("signed difference",q=>q.expr?.subtract?.[0]?.offset===-15&&q.expr.subtract[1]?.offset===-16,
  q=>q.expr.subtract[0].offset--,r=>r.value);
challenge("event point",q=>q.point==="replaceDraw"&&q.expr===normal,q=>q.point="injured");
challenge("subject",q=>q.subject==="recipient"&&q.expr?.stat==="maxHp",q=>q.subject="owner");
const setReady=q=>q.id===800006&&q.sample.loss===2&&q.sample.cards===2&&q.targets===2;
challenge("stale loss",setReady,q=>q.sample.loss++);
challenge("too many recipients",setReady,q=>q.targets++);
const bonus=q=>q.id===300015&&q.sample.maxHp===4&&q.hand===1&&q.alive;
challenge("recipient died",bonus,q=>q.alive=false);
challenge("recipient cap changed",bonus,q=>q.sample.maxHp--);
const commands=r=>r.labels.flatMap(l=>l.automatic?.note?.execute??[]);
challenge("missing measurement",q=>q.source?.scale?.from.hp&&q.source.scale.offset===1&&q.view.people[2].hp===3,
  q=>q.event.target=null,commands);
challenge("cap",q=>q.source?.scale?.from==="amount"&&q.event.amount===16&&q.source.scale.offset===0,
  q=>q.source.scale.cap=2,commands);
const route=q=>q.domain==="branch"&&q.accept&&q.event.amount===2&&q.view.people[0].alive&&q.source.invoke.body.forSeats;
challenge("invoke declined",route,q=>q.accept=false,commands);
challenge("owner dead",route,q=>q.view.people[0].alive=false,r=>r.prompts);
challenge("first match",route,q=>route(q).body.choose.cases.reverse(),commands);
challenge("first living",q=>route(q)&&!q.view.people[2].alive&&q.view.people[4].alive,
  q=>q.view.people[2].alive=true,commands);
challenge("outer fallback",q=>route(q)&&!q.view.people[2].alive&&!q.view.people[4].alive,
  q=>route(q).seats[0]=1,commands);

if(process.env.LEAN_BIN)process.env.PATH=process.env.LEAN_BIN+delimiter+process.env.PATH;
function lake(args,input){
  const result=spawnSync(process.platform==="win32"?"lake.exe":"lake",args,{
    cwd:fileURLToPath(new URL("../formal/",import.meta.url)),encoding:"utf8",windowsHide:true,
    maxBuffer:32*1024*1024,input,timeout:180_000,
  });
  if(result.error)throw result.error;
  assert.equal(result.status,0,(result.stderr??"")+(result.stdout??"").slice(-2500));
  return result.stdout;
}
lake(["build","OpenSha.Quantities","OpenSha.SourcePrograms","OpenSha.Ruleset.Transfer"]);
const lines=lake(["env","lean","-DautoImplicit=false","-DwarningAsError=true","--run","QuantityChecks.lean"],
  [...rows,...controls].map(({input})=>JSON.stringify(input)).join("\n")+"\n").trim().split(/\r?\n/);
assert.equal(lines.length,rows.length+controls.length);
for(const [i,{input,observed}] of rows.entries()){
  try{assert.deepEqual(observed,JSON.parse(lines[i]));}
  catch(error){
    stats.counterexamples++;
    console.error("QUANTITY_CHECKS "+JSON.stringify({index:i+1,input,stats}));
    throw error;
  }
}
for(const [i,{name,project,observed}] of controls.entries()){
  assert.notDeepEqual(project(JSON.parse(lines[rows.length+i])),project(observed),"missed mutation "+name);
  stats.mutations++;
}
console.log("QUANTITY_CHECKS "+JSON.stringify({total:rows.length,...stats}));
