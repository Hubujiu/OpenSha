import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";
import { shapeIndex } from "./shapes.mjs";

// Compile a separate in-memory union. In particular, leave one valid payload
// unused: the return type of the generic factory must not cover that shape.
const text = `
  type Payload = {step:"add"|"sub"; n:number} | {step:"flip"; b:boolean} | {step:"unused"; x:string};
  type Job = {kind:"job"; actor:number} & Payload;
  type Effect = Job | {kind:"borrow"; actor:number};
  type Question = {kind:"borrow"; actor:number} | {kind:"idle"};
  declare function send(e:Effect):void;
  declare function ask(q:Question):void;
  function option(actor:number,p:Payload):{steps:Effect[]} {
    return {steps:[{kind:"job",actor,...p}]};
  }
  const via = (p:Payload) => option(0,p);
  function opaque(p:Payload) { return option(1,p); }
  function guarded(p:Payload) { if (p.step==="add")return option(2,p); }
  guarded({step:"unused",x:"never forwarded"});
  option(1,{step:"unused",x:42 as any});
  option(2,{step:"add",n:4});
  via({step:"flip",b:true});
  send({kind:"job",actor:0,step:"sub",n:1});
  function renew(e:Job) {
    if (e.step==="add")send({...e,n:e.n+1});
    send({...e});
  }
  ask({kind:"borrow",actor:1});
  send({kind:"borrow",actor:2});
  function unrelated() {
    const option = (actor:number,p:Payload) => p;
    option(3,{step:"unused",x:"another function"});
  }
  const fake = {kind:"job",actor:0,step:"unused",x:7} as unknown as Effect;
  send({kind:"job",actor:0,step:"unused",x:7 as any});
`;

function fixture() {
  const file="shapes-fixture.ts", options={strict:true,types:[],lib:["lib.es5.d.ts"],skipLibCheck:true};
  const host=ts.createCompilerHost(options), read=host.getSourceFile;
  host.getSourceFile=(name,...args)=>name===file?ts.createSourceFile(file,text,ts.ScriptTarget.ESNext,true):read(name,...args);
  const program=ts.createProgram([file],options,host), checker=program.getTypeChecker();
  assert.deepEqual(program.getSemanticDiagnostics().map(d=>d.messageText),[]);
  const sf=program.getSourceFile(file);
  const union=checker.getTypeAtLocation(sf.statements.find(d=>d.name?.text==="Effect"));
  const ref=n=>({file,line:sf.getLineAndCharacterOfPosition(n.getStart()).line+1,
    end:sf.getLineAndCharacterOfPosition(n.end).line+1});
  const index=shapeIndex(checker,ref,union), byName={};
  for (const kind of ["job","borrow"]) {
    const types=union.types.filter(t=>checker.getTypeOfSymbol(t.getProperty("kind")).value===kind);
    const row={kind,shapes:types.map(()=>({}))};
    index.define(row,types);
    for (const [i,t] of types.entries()) {
      const name=t.getProperties().find(p=>["n","b","x"].includes(p.name))?.name??kind;
      byName[name]=row.shapes[i].sites;
    }
  }
  function visit(node) {
    index.visit(node);
    ts.forEachChild(node,visit);
  }
  visit(sf);
  index.finish();
  return byName;
}
const sites=fixture(), source=s=>text.split("\n")[s.line-1].trim();

test("direct sites use the exact inferred member, including narrowed spread continuations",()=>{
  assert.deepEqual(sites.n.filter(s=>s.role==="direct").map(source),[
    'send({kind:"job",actor:0,step:"sub",n:1});',
    'if (e.step==="add")send({...e,n:e.n+1});',
  ]);
  assert.deepEqual(sites.borrow.map(source),['send({kind:"borrow",actor:2});']);
});

test("an embedded constructor follows only type-compatible calls through the same parameter",()=>{
  const [a]=sites.n.filter(s=>s.role==="factory"),[b]=sites.b;
  assert.equal(source(a),'option(2,{step:"add",n:4});');
  assert.equal(b.role,"factory");
  assert.equal(source(b),'via({step:"flip",b:true});');
  assert.deepEqual(b.via.map(source),["const via = (p:Payload) => option(0,p);"]);
  assert.equal(source(a.factory),'return {steps:[{kind:"job",actor,...p}]};');
  assert.deepEqual(b.factory,a.factory);
});

test("broad types, casts, excluded inputs and same-named functions cannot fill a missing shape",()=>{
  assert.deepEqual(sites.x,[]);
  assert.deepEqual([sites.n.length,sites.b.length],[3,1]);
});
