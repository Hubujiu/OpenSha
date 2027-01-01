import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dataStatements,ts} from "./ast.mjs";
import {audit,vocabulary} from "./index.mjs";

const roster=vocabulary([{general:{name:"曹操"},versionKey:"msgs-458-classic",
  skills:[{key:"奸雄",dslRuleIds:[1,7,1800001]}]}],[{name:"吕布·神"}],["msgs-99-classic/sk-777"]);
const probe=(source,other={})=>audit(new Map(Object.entries({"engine/probe.ts":source,...other})),roster).findings;
function rejects(samples){
  for(const source of samples){
    const hits=probe(source);
    assert.ok(!hits.some(f=>f.kind==="syntax"),source);
    assert.ok(hits.length,source);
  }
}

test("raw keys, grants, training names and prospective versions",()=>{
  rejects([
    'if(p.general?.name==="曹操") draw();',
    'const table={曹操:heal}; table[p.name](g);',
    'switch(printed(p)){case "吕布·神":change();}',
    'ask(p,"测试 · 奸雄");',
    'if(key.endsWith("/sk-777"))yes();',
    'if(key==="msgs-99-classic/sk-777")yes();',
    'if(key==="msgs-987654-future")yes();',
    'if(general.name==="新名")yes();',
    'if(/曹操|未知/.test(key))yes();',
    'if(/\\u66f9\\u64cd/.test(key))yes();',
    'if(p["versionKey"]==="standalone-future")yes();',
    'if(p.versionKey.split("-")[1]==="458")yes();',
    'if(p.versionKey.includes("458"))yes();',
    'const names=new Set(["\\u66f9\\u64cd"]);',
  ]);
  const future=vocabulary([{versionKey:"new-profile",general:{name:"新将"},
    skills:[{key:"未编",dslRuleIds:[86123]}]}],[],["授予"]);
  const next=audit(new Map([["engine/new.ts",'if(has(p,"未编")||has(p,"授予")||special===86123)draw();']]),future);
  for(const key of ["未编","授予","86123"])assert.ok(next.findings.some(f=>f.text===key),key);
});

test("assembled identifiers including templates, alternatives and imported constants",()=>{
  rejects([
    'const s="奸"; if(has(p,s+"雄"))draw();',
    'const title=prefix+"曹"+"操";',
    'const prefix="曹";const k=prefix+(ok?"操":"丕");',
    'const k="曹"+(valid?"昂":"操");',
    'const prefix="ms"; const k=prefix+"gs-"+(100+23)+"-classic";',
    'const n=458; const k=' + '\x60' + 'msgs-$'+'{n}-classic' + '\x60' + ';',
    'const title=["奸","雄"].join("");',
    'const title="奸".concat("雄");',
    'const title=String.fromCodePoint(0x66f9,0x64cd);',
    'const pieces=["奸","雄"]; const title=pieces[0]+pieces[1];',
    'const parts={prefix:"曹",suffix:"操"}; if(name===parts.prefix+parts.suffix)draw();',
  ]);
  const hits=probe('import {initial as a} from "./other.ts"; const k=a+"雄";',
    {"engine/other.ts":'export const initial="奸";'});
  assert.ok(hits.some(f=>f.file==="engine/probe.ts"&&f.text==="奸雄"));
});

test("program dispatch cannot pin a short, computed or future ID",()=>{
  rejects([
    'if(p.id===1)onlyOne();',
    'switch(e.program){case 7:special();}',
    'const {id:tag}=p; if(tag===7)draw();',
    'if(x.programId===990099)draw();',
    'const id=7; collectionById(id);',
    'const ids=[1,7]; if(ids.includes(program.id))yes();',
    'new Set([1,7]).has(e.id);',
    'new Map([[7,action]]).get(e.program)(g);',
    'const dispatch={7:doIt}; dispatch[e.id](g);',
    'const m=Object.freeze({1:yes});m[e.id](g);',
    'const routes=["none","gain"]; run(routes[e.program]);',
    'const key="program";if(e[key]===1)go();',
    'if(["1"].includes(e.id))run();',
    'if((a=>a.id)(p)===1)execute();',
    'const id=1_800_000+1; compare(id);',
    'send({program:7});',
    'if(g.generalPageId===458)gain();',
    'if(row.skillPageId===777)gain();',
    'if(["1800001"].includes(k))gain();',
  ]);
});

test("static product lookups cannot select catalog rows",()=>{
  rejects([
    'heroCatalog[3].general.skills[0];',
    'const a=heroSkillBindings; const i=1+2; const b=a[i];',
    'const p=book.progressPrograms.at(-1);',
    'const [first]=installedCatalog.heroes;',
    'const {0:hero}=heroCatalog;',
    'const chosen=heroCatalog.find((h,index)=>index===2);',
    'const first=heroCatalog.values().next();',
    'const x=[...roster]; const pick=x.shift();',
    'const pick=heroCatalog.find(()=>true);',
    'import {heroCatalog as rows} from "../../content/hero-catalog.ts"; const row=rows[1];',
    'const data=skillReferences.map(x=>x[0]);if(id===data[0])draw();',
    'const row=actionPrograms.filter(x=>x.form===op)[0];',
  ]);
});

test("generic namespace and operation predicates, dynamic indices and types",()=>{
  assert.deepEqual(probe([
    'type Id="msgs-458-classic"|"奸雄"; interface Actor {曹操:Id}',
    'import type {曹操} from "../content/data.ts";',
    'const choice=heroCatalog.find(row=>row.versionKey===profile.versionKey);',
    'if(key.startsWith("msgs-")&&key.includes("/sk-"))validate();',
    'if(versionKey==="equipment"||program.id===other.id) run();',
    'if(p.hp===1||p.seat===7||x.program===0||e.kind==="draw")draw();',
    'for(let i=0;i<roster.length;i++)read(roster[i]);',
    'for(const hero of heroCatalog)for(const skill of hero.general.skills) bind(skill);',
    'const row=actionPrograms.find(p=>p.id===id);',
    'const byVersion=new Map(actionPrograms.map(a=>[a.versionKey,a])); byVersion.get(v??"");',
    'const code=slot[1]; if(atoms.includes("heroCount")) go();',
    'const s=new Uint8Array(10).fill(255); if(s[id]===255)fail();',
  ].join("\n")),[]);
});

test("only genuine compiler band checks are not program references",()=>{
  const data={"engine/skill-dsl/data.ts":"export function integer(x,lo,hi){return x;}"};
  const check=body=>audit(new Map(Object.entries({...data,
    "engine/skill-dsl/op.ts":'import {integer} from "./data.ts";'+body})),roster).findings;
  assert.deepEqual(check("const id=integer(p.id,1800001,1899999);"),[]);
  assert.ok(check("const id=integer(p.id,1800001,1800001);").length);
  assert.ok(check("integer(p.hp,1800001,1899999);").length);
  assert.ok(check("function f(integer){return integer(p.id,1800001,1899999);}").length);
});

test("Lean replay, draft and deck tables must be unique, present and closed data",()=>{
  const file="engine/generated.ts";
  const source=readFileSync(new URL("../../"+file,import.meta.url),"utf8");
  function check(text){
    const sf=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),issues=[];
    assert.equal(sf.parseDiagnostics.length,0);
    dataStatements(sf,(_,kind,id)=>issues.push([kind,id]));
    return issues;
  }
  assert.deepEqual(check(source),[]);
  const rejects=text=>assert.ok(check(text).some(([kind])=>kind==="executable-data"));
  for(const id of ["replayWire","localDraftLimits","standardExtraExcluded"]){
    const line=new RegExp("^export const "+id+" = .*;$","m");
    assert.deepEqual(check(source.replace(line,"")),[["missing-data",id]]);
    rejects(source.replace(line,"export const "+id+" = readRules();"));
    rejects(source+"\nexport const "+id+" = [];");
  }
  rejects(source+"\nexport const extraRules = [];");
});

test("generated tables and training declarations cannot hide execution",()=>{
  const data="engine/atomic/effect-schema.ts";
  const safe='const schemas=[["equals","奸雄"]]; const routes={name:[0]};';
  const training="content/training-example.ts";
  assert.deepEqual(probe("",{[data]:safe,[training]:'export const rows=[{key:"奸雄",op:"draw"}] as const;'}),[]);
  for(const attack of [
    'export const rows=[{get key(){return "x"}}];',
    'const shim=()=>true;',
    'export const rows=[...extra];',
    'const rows={["k"]:"v"};',
    'const data=compile();',
    'export const a=1; install(a);',
    'export const a=referenced;',
    'import {run} from "./other.ts";',
  ])assert.ok(probe("",{[training]:attack}).some(f=>f.kind==="executable-data"),attack);
  assert.ok(probe("",{[data]:safe+'if(key==="曹操")run();'}).some(f=>f.kind==="identity"));
  assert.ok(probe("",{[data]:'const schemas=build();const routes={};'}).some(f=>f.kind==="executable-data"));
  assert.ok(probe("",{"engine/generated.ts":"export const roster=[()=>draw()];"}).some(f=>f.kind==="executable-data"));
  assert.ok(probe('const x=;').some(f=>f.kind==="syntax"));
});
