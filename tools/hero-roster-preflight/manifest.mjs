import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
import {performance} from "node:perf_hooks";
import {checkConfiguredAppend,gitRead,patchFile} from "./index.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex");
const blob=x=>{const b=Buffer.from(x,"utf8");return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");};
const oid=/^[a-f0-9]{40}$/,digest=/^[a-f0-9]{64}$/,identifier=/^[A-Za-z_$][A-Za-z0-9_$]*$/,key=/^msgs-[1-9][0-9]*-[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,bindingPath=/^engine\/abilities\/[A-Za-z0-9_-]+\.ts$/,patchPath=/^docs\/tasks\/hero-bundles\/patches\/[A-Za-z0-9_.-]+\.patch$/;
function exact(value,keys,label){
 assert.ok(value&&typeof value==="object"&&!Array.isArray(value),label+" object");
 assert.deepEqual(Object.keys(value).sort(),keys.slice().sort(),label+" fields");return value;
}
const matches=(value,re,label)=>assert.ok(typeof value==="string"&&re.test(value),label);
const unique=(arr,label)=>assert.equal(new Set(arr).size,arr.length,label+" uniqueness");
function profile(p,added=false){
 exact(p,["path","blob","hero","skills",...(Object.hasOwn(p,"alias")?["alias"]:[]),...(Object.hasOwn(p,"skillAliases")?["skillAliases"]:[])],"profile");
 if(Object.hasOwn(p,"alias")){matches(p.alias,identifier,"explicit safe import alias");assert.notEqual(p.alias,p.hero,"alias must actually disambiguate");}matches(p.path,bindingPath,"binding path");matches(p.blob,oid,"binding blob");matches(p.hero,identifier,"hero identifier");
 if(!added&&Object.hasOwn(p.skills,"collection")){exact(p.skills,["collection"],"skills");matches(p.skills.collection,identifier,"collection identifier");}
 else {exact(p.skills,["symbols"],"skills");assert.ok(Array.isArray(p.skills.symbols)&&p.skills.symbols.length>=1&&p.skills.symbols.length<=8);for(const s of p.skills.symbols)matches(s,identifier,"skill identifier");unique(p.skills.symbols,"skill identifiers");}
 if(Object.hasOwn(p,"skillAliases")){
   assert.equal(p.path,"engine/abilities/h4c-sun-liu-binding.ts","reviewed skill alias binding only");assert.equal(p.hero,"sunLiuHero");
   assert.deepEqual(p.skills,{symbols:["guizaoSkill","jiyuSkill"]});
   assert.deepEqual(p.skillAliases,[{symbol:"jiyuSkill",alias:"sunLiuJiyuSkill"}],"explicit exact Sun Liu skill alias");
 }
 return p;
}
function skillAlias(p,s){return p.skillAliases?.find(a=>a.symbol===s)?.alias;}
function effectiveSkills(p){return p.skills.collection?[p.skills.collection]:p.skills.symbols.map(s=>skillAlias(p,s)??s);}
function profileExpr(p){return "{..."+(p.alias??p.hero)+",skills:"+(p.skills.collection??"["+effectiveSkills(p).join(",")+"]")+"}";}
function importExpr(p){return "import {"+[p.alias?p.hero+" as "+p.alias:p.hero,...p.skills.symbols.map(s=>skillAlias(p,s)?s+" as "+skillAlias(p,s):s)].join(",")+'} from "../'+p.path+'";';}
function comments(text){assert.ok(typeof text==="string"&&text.length<=1000&&text.split("\n").every(s=>s.startsWith("// ")&&!s.includes("\r")),"comment-only fixture change");}
export function parseManifest(raw,trustedSha){
 matches(trustedSha,digest,"independently trusted manifest SHA256");
 assert.equal(hash(raw),trustedSha,"manifest bytes do not match trusted SHA256");
 const m=JSON.parse(raw.toString("utf8"));exact(m,["schema","scope","baseline","candidate","append","fixtureComment",...(Object.hasOwn(m,"statusExtension")?["statusExtension"]:[]),...(Object.hasOwn(m,"registryImportPlacement")?["registryImportPlacement"]:[]),...(Object.hasOwn(m,"conversionEvidence")?["conversionEvidence"]:[]),...(Object.hasOwn(m,"yangEvidence")?["yangEvidence"]:[]),...(Object.hasOwn(m,"qianEvidence")?["qianEvidence"]:[])],"manifest");
 assert.equal(m.schema,"opensha-roster-scope/1");matches(m.scope,/^[a-z0-9-]{1,80}$/,"scope");
 const b=exact(m.baseline,["commit","tree","rows","rosterSha256","active","profiles"],"baseline");
 const t=exact(m.candidate,["commit","tree"],"candidate");
 for(const x of [b,t]){matches(x.commit,oid,"commit");matches(x.tree,oid,"tree");}
 matches(b.rosterSha256,digest,"baseline roster SHA256");assert.ok(Number.isSafeInteger(b.rows)&&b.rows>=37&&b.rows<=10000,"known append-only baseline family");
 assert.ok(Array.isArray(b.active)&&b.active.length===b.rows);for(const id of b.active)matches(id,key,"active key");unique(b.active,"baseline active");
 assert.ok(Array.isArray(b.profiles)&&b.profiles.length===b.rows-35,"prior appended profile count");b.profiles.forEach(p=>profile(p));
 assert.ok(Array.isArray(m.append)&&m.append.length>=1&&m.append.length<=32,"explicit new scope, max32");
 for(const a of m.append){
  exact(a,Object.hasOwn(a,"sourceVerified")?["row","displayName","revision","profile","source","sourceVerified"]:["row","displayName","revision","profile","source"],"append");
  if(Object.hasOwn(a,"sourceVerified"))assert.equal(a.sourceVerified,true,"only explicit verified source literal supported");
  const r=exact(a.row,["skills","name","hp","gender","faction"],"row");matches(r.name,key,"version key");
  assert.ok(Number.isSafeInteger(r.hp)&&r.hp>0&&r.hp<=99);assert.ok(["男","女"].includes(r.gender));assert.ok(["魏","蜀","吴","群","神","晋","其他"].includes(r.faction));
  assert.ok(typeof a.displayName==="string"&&a.displayName.trim()===a.displayName&&a.displayName.length>0&&a.displayName.length<=40);
  assert.ok(Number.isSafeInteger(a.revision)&&a.revision>0);
  profile(a.profile,true);assert.ok(Array.isArray(r.skills)&&r.skills.length===a.profile.skills.symbols.length);
  for(const id of r.skills){assert.ok(typeof id==="string"&&id.startsWith(r.name+"/")&&/^sk-[1-9][0-9]*$/.test(id.slice(r.name.length+1)),"exact printed skill key");}unique(r.skills,"skill keys");
  const source=exact(a.source,Object.hasOwn(a.source,"patch")?["commit","patch"]:["commit"],"producer");matches(source.commit,oid,"producer commit");
  if(source.patch){exact(source.patch,["path","sha256"],"producer patch");matches(source.patch.path,patchPath,"patch path");matches(source.patch.sha256,digest,"patch SHA256");}
 }
 const all=[...b.profiles,...m.append.map(a=>a.profile)];unique(all.map(p=>p.path),"binding paths");unique(all.map(p=>p.alias??p.hero),"effective hero identifiers");unique(all.flatMap(p=>[p.alias??p.hero,...effectiveSkills(p)]),"effective distinct binding import identifiers");unique([...b.active,...m.append.map(a=>a.row.name)],"candidate scope keys");
 exact(m.fixtureComment,["from","to"],"fixture comment");comments(m.fixtureComment.from);comments(m.fixtureComment.to);
 if(Object.hasOwn(m,"registryImportPlacement")){
   assert.equal(m.registryImportPlacement,"file-start","only exact explicit file-start import placement");
   if(m.scope==="i41-guo-cao-man"){
     assert.equal(b.rows,41);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-2846-classic","msgs-1642-classic","msgs-3300-classic"],"reviewed exact scope file-start");
   }else if(m.scope==="i44-cao-xiu-lou"){
     assert.equal(b.rows,44);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-3170-classic","msgs-14393-classic"],"reviewed exact scope file-start");
   }else if(m.scope==="i46-han"){
     assert.equal(b.rows,46);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-2731-classic"],"reviewed exact scope file-start");
   }else if(m.scope==="i47-sun-liu"){
     assert.equal(b.rows,47);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-1532-classic"],"reviewed exact scope file-start");
   }else if(m.scope==="i48-chen"){
     assert.equal(b.rows,48);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-3338-classic"],"reviewed exact scope file-start");
   }else if(m.scope==="i49-yang"){
     assert.equal(b.rows,49);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-3664-classic"],"reviewed exact Yang file-start");
   }else if(m.scope==="i50-qian"){assert.equal(b.rows,50);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-12848-classic"]);}else assert.fail("reviewed scope only");
 }
 const xiaScope=m.append.some(a=>a.row.name==="msgs-14396-classic"),manScope=m.append.some(a=>a.row.name==="msgs-3300-classic"),sunScope=m.append.some(a=>a.row.name==="msgs-1532-classic"),chenScope=m.append.some(a=>a.row.name==="msgs-3338-classic");
 const oldStatus=[{operation:"chain",code:0},{operation:"release",code:1},{operation:"faceUp",code:2},{operation:"absorb",code:3},{operation:"jushou",code:4}],xiaStatus=[{operation:"xiaFlip",code:5},{operation:"xiaRestore",code:6}];
 if(xiaScope||manScope||sunScope||chenScope)assert.ok(Object.hasOwn(m,"statusExtension")&&m.statusExtension,"explicit status extension required");
 if(sunScope){assert.equal(m.scope,"i47-sun-liu");assert.equal(b.rows,47);assert.equal(m.registryImportPlacement,"file-start");assert.ok(m.append[0].profile.skillAliases,"exact Sun Liu skill alias required");}
 if(chenScope){assert.equal(m.scope,"i48-chen");assert.equal(b.rows,48);assert.equal(m.registryImportPlacement,"file-start");assert.ok(m.baseline.active.includes("msgs-1532-classic"),"requires old9");}
 if(m.scope==="i44-cao-xiu-lou")assert.ok(!Object.hasOwn(m,"statusExtension")&&m.registryImportPlacement==="file-start","reviewed 44 scope retains status codes and exact file-start");
 if(m.scope==="i46-han"){
   assert.ok(!Object.hasOwn(m,"statusExtension")&&m.registryImportPlacement==="file-start"&&Object.hasOwn(m,"conversionEvidence"),"reviewed Han conversion evidence required, no status extension");
   assert.ok(Array.isArray(m.conversionEvidence));
   for(const e of m.conversionEvidence){exact(e,["path","blob"],"conversion evidence");matches(e.blob,oid,"conversion evidence blob");}
   assert.deepEqual(m.conversionEvidence.map(e=>e.path),["engine/kernel.ts","engine/game.ts","formal/OpenSha/Kernel.lean","formal/OpenSha/Extension.lean","formal/OpenSha/State.lean","engine/abilities/h4b-han.ts","engine/abilities/msgs-2731.ts","formal/OpenSha/Msgs2731.lean","tests/msgs-2731.test.ts","tools/verify-h4b-han.mjs","tools/verify.mjs"],"explicit conversion evidence paths");
 }else assert.ok(!Object.hasOwn(m,"conversionEvidence"),"Han only conversion evidence scope");
 if(m.scope==="i49-yang"){
   assert.ok(!Object.hasOwn(m,"statusExtension")&&m.registryImportPlacement==="file-start"&&Object.hasOwn(m,"yangEvidence"),"Yang requires explicit specialist source evidence without new status codes");
   assert.equal(b.rows,49);assert.ok(b.active.includes("msgs-3338-classic")&&b.active.includes("msgs-1532-classic"));
   assert.ok(Array.isArray(m.yangEvidence));
   for(const e of m.yangEvidence){exact(e,["path","blob"],"Yang evidence");matches(e.blob,oid,"Yang evidence blob");}
   assert.deepEqual(m.yangEvidence.map(e=>e.path),["engine/abilities/h2-yang-binding.ts","engine/abilities/h2-yang-borrow.ts","engine/abilities/h2-yang-compare.ts","engine/abilities/pilot-contract.ts","engine/abilities/private-compare-check.ts","engine/abilities/private-compare.ts","engine/abilities/yang-borrow-check.ts","engine/cards.ts","engine/damage.ts","engine/effects.ts","engine/game.ts","engine/generated.ts","engine/intent.ts","engine/kernel.ts","engine/model.ts","engine/movement.ts","engine/rules.ts","engine/skills.ts","formal/Main.lean","formal/OpenSha/Intent.lean","formal/OpenSha/Kernel.lean","formal/OpenSha/PrivateCompare.lean","formal/OpenSha/Roster.lean","formal/OpenSha/State.lean","formal/OpenSha/YangBorrow.lean","standard/hero-pilot.ts","tests/pilot-roster-contract.ts","tests/qingjian-migration.test.ts","tools/compare-preflight/compare.mjs","tools/compare-preflight/legacy49-wire.mjs","tools/compare-preflight/probe.mjs","tools/compare-preflight/real-action.mjs","tools/compare-preflight/real-borrow.mjs","tools/verify-h2-yang.mjs","tools/verify.mjs"],"explicit Yang specialist evidence");
 } else assert.ok(!Object.hasOwn(m,"yangEvidence"),"Yang only specialist evidence scope");
 if(m.scope==="i50-qian"){assert.equal(b.rows,50);assert.equal(b.active.at(-1),"msgs-3664-classic");assert.equal(m.registryImportPlacement,"file-start");assert.ok(!Object.hasOwn(m,"statusExtension")&&Array.isArray(m.qianEvidence));for(const e of m.qianEvidence){exact(e,["path","blob"],"Qian evidence");matches(e.blob,oid,"Qian evidence blob");}assert.deepEqual(m.qianEvidence.map(e=>e.path),["engine/abilities/h2-qian-binding.ts","engine/abilities/h2-qian.ts","engine/abilities/pilot-contract.ts","engine/abilities/qian-shixia-check.ts","engine/cards.ts","engine/damage.ts","engine/effects.ts","engine/game.ts","engine/generated.ts","engine/intent.ts","engine/kernel.ts","engine/model.ts","engine/rules.ts","engine/skills.ts","engine/status.ts","engine/zones.ts","formal/Main.lean","formal/OpenSha/Intent.lean","formal/OpenSha/Kernel.lean","formal/OpenSha/QianShixia.lean","formal/OpenSha/Roster.lean","formal/OpenSha/State.lean","formal/OpenSha/Status.lean","standard/hero-pilot.ts","tests/h2-qian-loss-scope.test.ts","tests/pilot-roster-contract.ts","tests/qingjian-migration.test.ts","tools/compare-preflight/legacy50-qian-wire.mjs","tools/compare-preflight/real-qian.mjs","tools/verify-h2-qian.mjs","tools/verify.mjs"],"exact Qian specialist evidence path list");}else assert.ok(!Object.hasOwn(m,"qianEvidence"),"Qian specialist only");
 if(Object.hasOwn(m,"statusExtension")){
  const s=exact(m.statusExtension,chenScope?["prior","added","evidence","fulfilled"]:sunScope?["prior","added","evidence","reserved"]:["prior","added","evidence"],"status extension");
  assert.equal([xiaScope,manScope,sunScope,chenScope].filter(Boolean).length,1,"status shape must be exactly one reviewed extension");
  if(manScope)assert.ok(m.baseline.active.includes("msgs-14396-classic"),"Man extension requires previous exact Mou Xia baseline");
  if(sunScope){
    assert.ok(m.baseline.active.includes("msgs-3300-classic")&&m.baseline.active.includes("msgs-14396-classic"),"Sun Liu requires full previous status baseline");
    assert.deepEqual(s.reserved,[{code:8,versionKey:"msgs-3338-classic"}],"Chen Qun 8 reserved, not enabled");
  }
  if(chenScope)assert.deepEqual(s.fulfilled,[{code:8,versionKey:"msgs-3338-classic"}],"reserved8 fulfilled only by Chen");
  assert.deepEqual(s.prior,chenScope?[...oldStatus,...xiaStatus,{operation:"manFlip",code:7},{operation:"sunLiuFlip",code:9}]:sunScope?[...oldStatus,...xiaStatus,{operation:"manFlip",code:7}]:manScope?[...oldStatus,...xiaStatus]:oldStatus,"old status codes immutable");
  assert.deepEqual(s.added,chenScope?[{operation:"chenFlip",code:8}]:sunScope?[{operation:"sunLiuFlip",code:9}]:manScope?[{operation:"manFlip",code:7}]:xiaStatus,"new exact status codes");
  assert.ok(Array.isArray(s.evidence));for(const e of s.evidence){exact(e,["path","blob"],"status evidence");matches(e.blob,oid,"status evidence blob");}
  assert.deepEqual(s.evidence.map(e=>e.path),chenScope?(["11cdad8eb20047ffc0cd37e9e69ffdc3f0834ed0","a566da41e10ad60bc79214d95f7bac5d953d363f"].includes(m.candidate.commit)?["engine/abilities/chen-judge-check.ts","engine/abilities/chen-judge-ledger.ts","engine/abilities/h4b-chen-binding.ts","engine/abilities/h4b-chen.ts","engine/abilities/msgs-3338.ts","engine/abilities/pilot-contract.ts","engine/cards.ts","engine/effects.ts","engine/game.ts","engine/generated.ts","engine/intent.ts","engine/judge.ts","engine/kernel.ts","engine/model.ts","engine/rules.ts","engine/skills.ts","engine/status.ts","engine/zones.ts","formal/Audit.lean","formal/OpenSha.lean","formal/OpenSha/Chen.lean","formal/OpenSha/Intent.lean","formal/OpenSha/Kernel.lean","formal/OpenSha/Msgs3338.lean","formal/OpenSha/Roster.lean","formal/OpenSha/State.lean","formal/OpenSha/Status.lean","standard/hero-pilot.ts","tests/h4b-chen.test.ts","tests/pilot-roster-contract.ts","tests/qingjian-migration.test.ts","tools/probe-chen-experiment.mjs","tools/verify-h4b-chen.mjs","tools/verify.mjs"]:["engine/abilities/chen-judge-check.ts","engine/abilities/chen-judge-ledger.ts","engine/abilities/h4b-chen-binding.ts","engine/abilities/h4b-chen.ts","engine/abilities/msgs-3338.ts","engine/abilities/pilot-contract.ts","engine/cards.ts","engine/effects.ts","engine/game.ts","engine/generated.ts","engine/intent.ts","engine/judge.ts","engine/kernel.ts","engine/model.ts","engine/rules.ts","engine/skills.ts","engine/status.ts","engine/zones.ts","formal/OpenSha/Chen.lean","formal/OpenSha/Intent.lean","formal/OpenSha/Kernel.lean","formal/OpenSha/Roster.lean","formal/OpenSha/State.lean","formal/OpenSha/Status.lean","standard/hero-pilot.ts","tests/pilot-roster-contract.ts","tests/qingjian-migration.test.ts","tools/probe-chen-experiment.mjs","tools/verify-h4b-chen.mjs","tools/verify.mjs"]):sunScope?["engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Kernel.lean","formal/OpenSha/State.lean","formal/OpenSha/Extension.lean","engine/kernel.ts","engine/game.ts","engine/abilities/pilot-contract.ts","engine/abilities/h4c-sun-liu-check.ts","engine/abilities/h4c-sun-liu.ts","engine/abilities/msgs-1532.ts","formal/OpenSha/Msgs1532.lean","tests/msgs-1532.test.ts","tools/verify-h4c-sun-liu.mjs","tools/verify.mjs",...(m.candidate.commit==="5086acffe98bb6edad2fccadf118ae2891bb31e0"?["formal/OpenSha/Intent.lean"]:[])]:manScope?["engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Kernel.lean","engine/abilities/msgs-3300.ts","tests/msgs-3300.test.ts","tools/verify-h4a-man.mjs"]:["engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Kernel.lean","engine/abilities/h4b-xia-check.ts","tests/h4b-xia.test.ts","tools/verify-h4b-xia.mjs"],"explicit status evidence paths");
 }
 return m;
}
export function options(m){
 return {specs:m.append.map(a=>({row:a.row,binding:[a.profile.path,a.profile.blob],source:a.source.commit,patch:a.source.patch,imported:importExpr(a.profile),profile:profileExpr(a.profile)})),
 baselineRows:m.baseline.rows,baselineActive:m.baseline.active,baselineRosterSha256:m.baseline.rosterSha256,
 priorBindings:m.baseline.profiles.map(p=>[p.path,p.blob]),
 priorAppend:"const appended=["+m.baseline.profiles.map(profileExpr).join(",")+"] as const;",
 fixtureCommentFrom:m.fixtureComment.from,fixtureCommentTo:m.fixtureComment.to,registryImportPlacement:m.registryImportPlacement};
}
export function checkManifest(raw,sha,readBaseline,readCandidate){
 const m=parseManifest(raw,sha),report=checkConfiguredAppend(readBaseline,readCandidate,m.scope,options(m));
 for(const p of m.baseline.profiles){let observed=null;try{observed=blob(readBaseline(p.path));}catch{}if(observed!==p.blob)report.errors.push({code:"prior-binding-baseline-mismatch",path:p.path,detail:"prior declared binding differs from verified baseline"});}
 for(const a of m.append){
   try{
    const s=readCandidate(a.profile.path),p=a.profile,r=a.row;
    const record="export const "+p.hero+"={versionKey:"+JSON.stringify(r.name)+",name:"+JSON.stringify(a.displayName)+",hp:"+r.hp+",faction:"+JSON.stringify(r.faction)+",gender:"+JSON.stringify(r.gender)+",revision:"+a.revision+(a.sourceVerified===true?",sourceVerified:true":"")+"} as const;";
    assert.equal(s.split(record).length,2,"exact profile data declaration");
    for(let i=0;i<r.skills.length;i++){
     const id=r.skills[i].split("/")[1],prefix="export const "+p.skills.symbols[i]+"={versionKey:"+p.hero+".versionKey,id:"+JSON.stringify(id)+",key:"+JSON.stringify(r.skills[i])+",title:";
     assert.equal(s.split(prefix).length,2,"exact printed skill declaration");
    }
   }catch(e){report.errors.push({code:"binding-profile-data-mismatch",path:a.profile.path,detail:String(e.message)});}
 }
 if(m.statusExtension){
  const s=m.statusExtension,fail=(path,detail)=>report.errors.push({code:"status-extension-mismatch",path,detail});
  function codes(text){
   const found=[...text.matchAll(/^const code = \{([^{}]+)\} as const;$/gm)];assert.equal(found.length,1);
   return found[0][1].split(",").map(item=>{const pair=item.trim().split(":");assert.equal(pair.length,2);matches(pair[0],identifier,"status op");assert.match(pair[1],/^\d+$/);return {operation:pair[0],code:Number(pair[1])};});
  }
  try{assert.deepEqual(codes(readBaseline("engine/status.ts")),s.prior);assert.deepEqual(codes(readCandidate("engine/status.ts")),s.added[0].operation==="chenFlip"?[...s.prior.slice(0,-1),...s.added,s.prior.at(-1)]:[...s.prior,...s.added]);}catch(e){fail("engine/status.ts",String(e.message));}
  for(const e of s.evidence){try{assert.equal(blob(readCandidate(e.path)),e.blob);}catch(err){fail(e.path,String(err.message));}}
  try{
   if(s.added[0].operation==="chenFlip"){
    const replace=(src,a,b)=>{assert.equal(src.split(a).length,2,"exact old/new anchor: "+a.slice(0,80));return src.replace(a,b);};
    for(const [path,hunks] of [["engine/status.ts",[["import {chenFlip} from \"./abilities/chen-judge-check.ts\";\n",""],["const code = {chain:0, release:1, faceUp:2, absorb:3, jushou:4, xiaFlip:5, xiaRestore:6, manFlip:7, chenFlip:8, sunLiuFlip:9} as const;\n","const code = {chain:0, release:1, faceUp:2, absorb:3, jushou:4, xiaFlip:5, xiaRestore:6, manFlip:7, sunLiuFlip:9} as const;\n"],["    case \"xiaFlip\":case \"manFlip\":case \"chenFlip\":case \"sunLiuFlip\":p.faceDown=!p.faceDown;break;\n","    case \"xiaFlip\":case \"manFlip\":case \"sunLiuFlip\":p.faceDown=!p.faceDown;break;\n"],["    const chen=chenFlip(t,i);\n    if(q.edits.filter(e=>e.kind===8).length!==Number(chen!==undefined))return false;\n",""],["      else if (kind === 8 && chen!==undefined && v===chen) faceDown = !faceDown;\n",""]]],["formal/OpenSha/Status.lean",[["  else if m.kind = 8 then some {s with faceDown := !s.faceDown}\n",""]]],["formal/OpenSha/Kernel.lean",[["import OpenSha.Chen\n",""],["    (ren : Bool := false) (flip : Bool := false) (restore : Bool := false) (man : Option Nat := none) (sun : Option Nat := none) (chen : Option Nat := none) :=\n","    (ren : Bool := false) (flip : Bool := false) (restore : Bool := false) (man : Option Nat := none) (sun : Option Nat := none) :=\n"],["    (q.edits.filter (·.kind == 8)).length == chen.isSome.toNat &&\n    (q.edits.filter (·.kind == 8)).all (fun e => chen == some e.value) &&\n",""],["  (s.people.zip t.people).all (fun pair => statusMatches (inUse s c) (activeCards s t) pair.1 pair.2 (renFlip s c pair.1) (xiaFlip s c pair.1) (xiaRestore s c pair.1) (manFlip s c pair.1) (sunLiuFlip s c pair.1) (Chen.flip s t pair.1)) &&\n","  (s.people.zip t.people).all (fun pair => statusMatches (inUse s c) (activeCards s t) pair.1 pair.2 (renFlip s c pair.1) (xiaFlip s c pair.1) (xiaRestore s c pair.1) (manFlip s c pair.1) (sunLiuFlip s c pair.1)) &&\n"],["  decide (e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true ∧ sunLiuMatches s e.next e.action = true ∧ Chen.ledgerMatches s e.next e.action = true)\n","  decide (e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true ∧ sunLiuMatches s e.next e.action = true)\n"],["    statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2 (renFlip s e.action pair.1) (xiaFlip s e.action pair.1) (xiaRestore s e.action pair.1) (manFlip s e.action pair.1) (sunLiuFlip s e.action pair.1) (Chen.flip s e.next pair.1) = true\n","    statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2 (renFlip s e.action pair.1) (xiaFlip s e.action pair.1) (xiaRestore s e.action pair.1) (manFlip s e.action pair.1) (sunLiuFlip s e.action pair.1) = true\n"],["  converts : e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true ∧ sunLiuMatches s e.next e.action = true ∧ Chen.ledgerMatches s e.next e.action = true\n","  converts : e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true ∧ sunLiuMatches s e.next e.action = true\n"]]],["formal/OpenSha/State.lean",[["structure ChenDingState where\n  owner : Nat\n  target : Nat\n  paid : Nat\n  card : Nat\n  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq\n\nstructure ChenReward where\n  owner : Nat\n  target : Nat\n  paid : Nat\n  card : Nat\n  wanted : Nat\n  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq\n\nstructure ChenDingEntry where\n  owner : Nat\n  target : Nat\n  paid : Nat\n  card : Nat\n  kind : Nat\n  old : Nat\n  actor : Nat\n  draw : Nat\n  start : Nat\n  «end» : Nat\n  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq\n\n",""],["  chenCards : List Nat := []\n  chenTargets : List Nat := []\n  chenPaid : Nat := 0\n  chenRetrials : List Nat := []\n  chenPending : List ChenDingState := []\n  chenRewards : List ChenReward := []\n  chenJournal : List ChenDingEntry := []\n",""]]],["formal/OpenSha/Intent.lean",[["     else (name == \"msgs-3338-classic/sk-3339\" && has p name && s.actor == s.owner && s.phase == 3 &&\n       p.hand.any (fun i => !s.flags.contains (name ++ \"/\" ++ ([\"基本\",\"锦囊\",\"锦囊\",\"装备\"][(Deck.card i).family]?).getD \"\")) &&\n       s.people.zipIdx.any (fun (t,i) => t.life == 0 && t.hp < (t.cap : Int) && !s.flags.contains (name ++ \"/done/\" ++ toString i))) ||\n       (name == \"msgs-3300-classic/sk-3301\" && has p name && s.actor == s.owner && s.phase == 3 &&\n","     else (name == \"msgs-3300-classic/sk-3301\" && has p name && s.actor == s.owner && s.phase == 3 &&\n"]]],["engine/kernel.ts",[["import {chenMatches} from \"./abilities/chen-judge-check.ts\";\n",""],["  const chenPay=first?.kind===\"chen\"&&first.stage===\"pay\";\n  const chenTarget=first?.kind===\"chen\"&&first.stage===\"ding\";\n  const chenRetrial=first?.kind===\"swapJudge\"&&g.chenDing?.card===first.old+1;\n",""],["      chenCards:chenPay&&q?.kind===\"pick\"?q.options.slice(0,-1).map(o=>o.card!):[],\n      chenTargets:chenTarget&&q?.kind===\"pick\"?q.options.slice(0,-1).map(o=>o.target!):[],\n      chenPaid:chenTarget?first.card+1:0,\n      chenRetrials:chenRetrial&&q?.kind===\"pick\"?q.options.map(o=>{const e=o.steps[0];return e?.kind===\"swapJudge\"?e.card+1:0;}):[],\n      chenPending:g.chenDing?[g.chenDing]:[],chenRewards:g.chenReward?[g.chenReward]:[],chenJournal:g.chenJournal??[],\n      tag:chenPay?\"chenPay\":chenTarget?\"chenTarget\":chenRetrial?\"chenRetrial\":sunLiuTarget?\"sunLiuTarget\":sunLiuPay?\"sunLiuPay\":sunLiuGui?\"sunLiuGui\":supply!==undefined?\"shenduan\":first?.kind===\"h4a\" && first.stage===\"reply\" && g.manDecision?.skill===\"msgs-3300-classic/sk-3301\"?\"manJunReply\":\n","      tag:sunLiuTarget?\"sunLiuTarget\":sunLiuPay?\"sunLiuPay\":sunLiuGui?\"sunLiuGui\":supply!==undefined?\"shenduan\":first?.kind===\"h4a\" && first.stage===\"reply\" && g.manDecision?.skill===\"msgs-3300-classic/sk-3301\"?\"manJunReply\":\n"],["  requireRule(chenMatches(before,next,c),\"Chen exact paid judgment, retrial, result and reward ledger\");\n",""]]],["engine/judge.ts",[["import {chenJudgeStart,chenJudgeSwap} from \"./abilities/chen-judge-ledger.ts\";\n",""],["  chenJudgeStart(g,judge,revealed);\n",""],["  chenJudgeSwap(g,e.old,e.card,e.actor);\n",""]]],["engine/abilities/pilot-contract.ts",[["import {dingpinSkill,faenSkill} from \"./h4b-chen-binding.ts\";\n",""],["  printed(\"msgs-2468-classic\",\"sk-2469\",\"翊赞\"),printed(\"msgs-2468-classic\",\"sk-2470\",\"龙渊\"),...commandSkills,loyalty,raid,{key:jinKey,title:\"进讨\"},...third.flatMap(h=>[...h.skills]),{key:expel,title:\"排异\"},...caoSkills,...caiSkills,...simaSkills,...guoSkills,...riders.flatMap(h=>h.skills),luoSkill,qingguoSkill,chunSkill,haoSkill,shensu,zhengzi,jingceSkill,sidiSkill,junxingSkill,yuceSkill,qianjuSkill,qingxiSkill,sandSkill,jiyuSkill,shenduanSkill,yonglueSkill,guizaoSkill,sunLiuJiyuSkill,dingpinSkill,faenSkill];\n","  printed(\"msgs-2468-classic\",\"sk-2469\",\"翊赞\"),printed(\"msgs-2468-classic\",\"sk-2470\",\"龙渊\"),...commandSkills,loyalty,raid,{key:jinKey,title:\"进讨\"},...third.flatMap(h=>[...h.skills]),{key:expel,title:\"排异\"},...caoSkills,...caiSkills,...simaSkills,...guoSkills,...riders.flatMap(h=>h.skills),luoSkill,qingguoSkill,chunSkill,haoSkill,shensu,zhengzi,jingceSkill,sidiSkill,junxingSkill,yuceSkill,qianjuSkill,qingxiSkill,sandSkill,jiyuSkill,shenduanSkill,yonglueSkill,guizaoSkill,sunLiuJiyuSkill];\n"]]],["tools/verify.mjs",[["for(const driver of [\"windows\",\"guo\",\"h207\",\"h3\",\"h3-third\",\"h109\",\"yizan\",\"sun\",\"deng\",\"gifts\",\"h4\",\"kuai\",\"voice-life\",\"h110-cohort\",\"caoang\",\"zhou-classic\",\"h4b-mou-cao\",\"h4b-ren\",\"h4b-zhen\",\"h4b-chun\",\"h4b-hao\",\"h4b-hao-high\",\"h4b-xia\",\"h4a-pair\",\"h4a-man\",\"h4b-cao-xiu\",\"lou\",\"h4b-han\",\"h4c-sun-liu\",\"h4b-chen\"])\n","for(const driver of [\"windows\",\"guo\",\"h207\",\"h3\",\"h3-third\",\"h109\",\"yizan\",\"sun\",\"deng\",\"gifts\",\"h4\",\"kuai\",\"voice-life\",\"h110-cohort\",\"caoang\",\"zhou-classic\",\"h4b-mou-cao\",\"h4b-ren\",\"h4b-zhen\",\"h4b-chun\",\"h4b-hao\",\"h4b-hao-high\",\"h4b-xia\",\"h4a-pair\",\"h4a-man\",\"h4b-cao-xiu\",\"lou\",\"h4b-han\",\"h4c-sun-liu\"])\n"]]]]){
      let restored=readCandidate(path);for(const [a,b] of hunks)restored=replace(restored,a,b);
      assert.equal(restored,readBaseline(path),"old exact source after isolating Chen changes: "+path);
    }
    if(["11cdad8eb20047ffc0cd37e9e69ffdc3f0834ed0","a566da41e10ad60bc79214d95f7bac5d953d363f"].includes(m.candidate.commit)){
      const ap="formal/Audit.lean",fp="formal/OpenSha.lean";
      assert.equal(replace(readCandidate(ap),"\n#print axioms OpenSha.Msgs3338.no_reuse\n#print axioms OpenSha.Msgs3338.black_lock\n#print axioms OpenSha.Msgs3338.wounded\n#print axioms OpenSha.Msgs3338.no_unlink\n",""),readBaseline(ap),"all previous audit declarations retained");
      assert.equal(replace(readCandidate(fp),"\nimport OpenSha.Msgs3338\n",""),readBaseline(fp),"all previous modules retained");
      const checker=readCandidate("formal/OpenSha/Chen.lean"),host=readCandidate("engine/abilities/chen-judge-check.ts"),driver=readCandidate("tools/verify-h4b-chen.mjs");
      if(m.candidate.commit==="a566da41e10ad60bc79214d95f7bac5d953d363f")assert.equal(blob(replace(host,"const ghost=(s:Frame):readonly string[]=>","const ghost=(s:Frame)=>")),"9d69dcb5830102ec85839fef188aa86ef09340f1","one-line type-only repair restores exact prior host validator");
      for(const [src,needle] of [[checker,"(t.transfers.drop a.pos).any (fun m => m.src == 0 && m.dst == 2)"],[checker,"j.card != j.old"],[checker,"old.dst == (if guiCai then 1 else 3+4*s.actor)"],[checker,"!guiCai && replacement.src == 4+4*s.actor"],[host,"j.card===j.old"],[host,"old.dst!==(guiCai?trash:hand(s.actor))"],[host,"active?.card===0&&t.transfers.some"],[driver,'for(const k of ["omit-original-pending-zero","swap-wrong-owner","swap-wrong-old-route","swap-omitted","final-owner","reward-amount"])assert.ok(verified.has(k),k);']])assert.ok(src.includes(needle),needle);
    }
    const oldDrivers=JSON.parse(readBaseline("tools/verify.mjs").match(/^for\(const driver of (\[.*\])\)$/m)[1]);
    for(const driver of oldDrivers)assert.equal(readCandidate("tools/verify-"+driver+".mjs"),readBaseline("tools/verify-"+driver+".mjs"),"old mandatory replay driver exact: "+driver);
    for(const path of ["formal/OpenSha/Extension.lean","formal/OpenSha/Pilot.lean","engine/abilities/h4c-sun-liu-check.ts","engine/abilities/lou-check.ts","tests/msgs-2731.test.ts","tests/msgs-1532.test.ts"])assert.equal(readCandidate(path),readBaseline(path),"old exact proof or test: "+path);
    const d=readCandidate("tools/verify-h4b-chen.mjs"),c=readCandidate("formal/OpenSha/Chen.lean"),host=readCandidate("engine/abilities/chen-judge-check.ts"),led=readCandidate("engine/abilities/chen-judge-ledger.ts");
    for(const [src,needle] of [[d,"[0,1,2,3,4,5,6,7,9]"],[d,'witness(\'status-\'+code'],[d,"[1,2,6]"],[d,'certifyLean("negative-"+n.name,modified,true)'],[d,'["sk-3339/judge","sk-3339/black","sk-3339/red","sk-3340/flip","sk-3340/link"'],[c,"slice == [⟨j.card-1,0,2,false⟩]"],[c,"replacement.id == j.card-1"],[c,"inTable s t j"],[c,"j.draw == (if red then 0 else wounds)"],[c,"actual <= r.wanted"],[c,"def flip (s t : Frame)"],[host,"wantedSwap!==j.card"],[host,"j.card!==active.card"],[host,"cursor=j.end-1"],[led,"pending.owner!==j.source||pending.target!==j.actor"]])assert.ok(src.includes(needle),needle);
   }else if(s.added[0].operation==="sunLiuFlip"){
    const replace=(src,a,b)=>{assert.equal(src.split(a).length,2,"exact old/new anchor: "+a.slice(0,80));return src.replace(a,b);};
    const kpath="formal/OpenSha/Kernel.lean",k=readCandidate(kpath),old=readBaseline(kpath),start=k.indexOf("def sunLiuOwner (s : Frame)"),end=k.indexOf("def statusMatches (rs : List Conversions.Receipt)");
    assert.ok(start>=0&&end>start);let restored=k.slice(0,start)+k.slice(end);
    restored=replace(restored," (man : Option Nat := none) (sun : Option Nat := none) :="," (man : Option Nat := none) :=");
    restored=replace(restored,"    (q.edits.filter (·.kind == 9)).length == sun.isSome.toNat &&\n    (q.edits.filter (·.kind == 9)).all (fun e => sun == some e.value) &&\n","");
    restored=replace(restored," (sunLiuFlip s c pair.1)","");restored=replace(restored," (sunLiuFlip s e.action pair.1)","");
    const extra=" ∧ sunLiuMatches s e.next e.action = true";assert.equal(restored.split(extra).length,3);assert.equal(restored.replaceAll(extra,""),old,"prior entire formal Kernel including Han exact after isolating new Sun block and witnesses");
    const stat=readCandidate("formal/OpenSha/Status.lean");
    assert.equal(replace(stat,"  else if m.kind = 9 then some {s with faceDown := !s.faceDown}\n",""),readBaseline("formal/OpenSha/Status.lean"),"old status proof source unchanged, reserved8 never enabled");
    assert.ok(!stat.includes("m.kind = 8"),"reserved8 absent from formal status operation");
    const h=readCandidate("engine/status.ts");let rh=h;
    for(const [a,b] of [['import {sunLiuFlip} from "./abilities/h4c-sun-liu-check.ts";\n',''],[', sunLiuFlip:9',''],['case "manFlip":case "sunLiuFlip":','case "manFlip":'],['    const sun=sunLiuFlip(s,c,i);\n    if(q.edits.filter(e=>e.kind===9).length!==Number(sun!==undefined))return false;\n',''],['      else if (kind === 9 && sun!==undefined && v===sun) faceDown = !faceDown;\n','']])rh=replace(rh,a,b);
    assert.equal(rh,readBaseline("engine/status.ts"),"all old runtime status operations exact");
    const ep="formal/OpenSha/Extension.lean";let ext=readCandidate(ep);
    if(m.candidate.commit==="5086acffe98bb6edad2fccadf118ae2891bb31e0"){
      ext=replace(ext,"      sameName,used,a,b,custom] at ok","      sameName,used,a,b] at ok");
      const ip="formal/OpenSha/Intent.lean";let intent=readCandidate(ip);
      for(const [a,b] of [["  else if !name.startsWith \"rule#\" && name == \"msgs-1532-classic/sk-1550\" then\n    p.general == \"msgs-1532-classic\" && s.actor == s.owner && s.phase == 3 && !s.flags.contains \"jiyu/stop\" &&\n    s.people.zipIdx.any (fun (t,i) => t.life == 0 && !t.hand.isEmpty && !s.flags.contains (\"jiyu/target/\" ++ toString i))\n",""],["def sunLiuUnblocked (s : Frame) (c : Command) : Bool :=\n  !(c.kind == 2 || (c.kind == 6 && (s.borrowUse || [1,3,4].contains s.demand))) ||\n    !c.costs.any (fun i => s.flags.contains (\"jiyu/\" ++ toString s.actor ++ \"/\" ++ toString (Deck.card i).suit))\n\n",""],["  | 2 => sunLiuUnblocked s c && unblockedHand s p c && (permitted s p c && (!s.pilot.blocked || (c.targets.all (· == s.actor) &&\n","  | 2 => unblockedHand s p c && (permitted s p c && (!s.pilot.blocked || (c.targets.all (· == s.actor) &&\n"],["  | 6 => sunLiuUnblocked s c && unblockedHand s p c && (policy s c && (bounds s p c && (!(s.borrowUse || s.demand == 3 || s.demand == 4) || permitted s p c))) && material s p c &&\n","  | 6 => unblockedHand s p c && (policy s c && (bounds s p c && (!(s.borrowUse || s.demand == 3 || s.demand == 4) || permitted s p c))) && material s p c &&\n"]])intent=replace(intent,a,b);
      assert.equal(intent,readBaseline(ip),"old entire Intent exact; Sun Liu exception only explicit non-rule# and suit guard");
    }else{
    ext=replace(ext,'  have c : f.action.name ≠ "msgs-1532-classic/sk-1550" := by intro eq; rw [eq] at custom; exact Bool.noConfusion custom\n','');
    ext=replace(ext,"      sameName,used,a,b,c] at ok","      sameName,used,a,b] at ok");
    }
    assert.equal(ext,readBaseline(ep),"old Han/Yizan receipt_origin and other Extension proofs exact");
    const fp="formal/OpenSha/State.lean";assert.equal(replace(readCandidate(fp),"  sunLiuScraps : List Nat := []\n  sunLiuTargets : List Nat := []\n  sunLiuCards : List Nat := []\n",""),readBaseline(fp),"only three new explicit wire fields");
    const native="engine/abilities/pilot-contract.ts",n=readCandidate(native);
    assert.equal(replace(replace(n,'import {guizaoSkill,jiyuSkill as sunLiuJiyuSkill} from "./h4c-sun-liu-binding.ts";\n',''),",guizaoSkill,sunLiuJiyuSkill];","];"),readBaseline(native),"old Lou urgent-yu binding remains exact; alias only new Sun skill");
    const vp="tools/verify.mjs",v=readBaseline(vp),line=v.match(/^for\(const driver of (\[.*\])\)$/m);assert.ok(line);assert.equal(readCandidate(vp),v.replace(line[0],"for(const driver of "+JSON.stringify([...JSON.parse(line[1]),"h4c-sun-liu"])+")"),"existing drivers exact new Sun driver added");
    for(const path of ["formal/OpenSha/Pilot.lean","engine/abilities/lou-check.ts","tools/verify-lou.mjs","tools/verify-h4b-cao-xiu.mjs","tools/verify-h4b-han.mjs","tests/msgs-2731.test.ts","tools/verify-h4a-man.mjs","tools/verify-h4b-ren.mjs","tools/verify-h4b-xia.mjs","tests/h4b-xia.test.ts","engine/abilities/h4b-xia-check.ts"])assert.equal(readCandidate(path),readBaseline(path),"prior exact proof "+path);
    const checker=readCandidate("engine/abilities/h4c-sun-liu-check.ts"),p=readCandidate("engine/kernel.ts"),d=readCandidate("tools/verify-h4c-sun-liu.mjs");
    for(let i=0;i<=8;i++)assert.ok(d.includes('"wrong-code-'+i+'"'),"all legacy and reserved code mutations "+i);
    for(const [src,needle] of [[checker,"export function sunLiuFlip"],[checker,"i===s.owner&&card!==undefined&&catalog[card][2]===0"],[checker,"same(ids,p.hand)"],[checker,"sunLiuMatches"],[k,"(q.edits.filter (·.kind == 9)).length == sun.isSome.toNat"],[k,"sun == some e.value"],[k,"def sunLiuMatches"],[p,"sunLiuScraps:g.players[g.turn.seat]?.general?.versionKey"],[p,"sunLiuTargets:sunLiuTarget"],[p,"sunLiuCards:sunLiuPay"],[p,"requireRule(sunLiuMatches"],[p,"supplyCard:supply===undefined?0:supply+1"],[p,"louPending:g.lou14393??[]"],[d,'"wrong-owner"'],[d,'"wrong-card"'],[d,'"missing-flip"']])assert.ok(src.includes(needle),needle);
   }else if(s.added[0].operation==="manFlip"){
    const k=readCandidate("formal/OpenSha/Kernel.lean"),h=readCandidate("engine/status.ts"),t=readCandidate("tests/msgs-3300.test.ts"),d=readCandidate("tools/verify-h4a-man.mjs"),stat=readCandidate("formal/OpenSha/Status.lean"),runtime=readCandidate("engine/abilities/msgs-3300.ts");
    for(const [text,needle] of [[k,"(q.edits.filter (·.kind == 4)).length == ren.toNat"],[k,"(q.edits.filter (·.kind == 5)).length == flip.toNat"],[k,"(q.edits.filter (·.kind == 6)).length == restore.toNat"],[k,"(q.edits.filter (·.kind == 7)).length == man.isSome.toNat"],[k,"man == some e.value"],[k,'s.generals[s.owner]? == some "msgs-3300-classic"'],[h,"q.edits.filter(e=>e.kind===7).length!==Number(man)"],[h,"kind === 7 && man && v === s.owner"],[h,'s.flags.includes("msgs-3300-classic/sk-3301")'],[stat,"m.kind = 7"],[runtime,'statusChange(g,p,"manFlip",w.actor)'],[t,"{kind:7,value:0}"],[d,'[4,5,6].map(kind=>["wrong-code-"+kind'],[d,'"wrong-source"']])assert.ok(text.includes(needle),needle);
    for(const path of ["tools/verify-h4b-ren.mjs","tools/verify-h4b-xia.mjs","tests/h4b-xia.test.ts","engine/abilities/h4b-xia-check.ts"])assert.equal(readCandidate(path),readBaseline(path),"prior exact Ren/Xia evidence unchanged "+path);
   }else{
   const k=readCandidate("formal/OpenSha/Kernel.lean"),h=readCandidate("engine/abilities/h4b-xia-check.ts"),t=readCandidate("tests/h4b-xia.test.ts"),d=readCandidate("tools/verify-h4b-xia.mjs"),stat=readCandidate("formal/OpenSha/Status.lean");
   for(const [text,needle] of [[k,"(q.edits.filter (·.kind == 4)).length == ren.toNat"],[k,"(q.edits.filter (·.kind == 5)).length == flip.toNat"],[k,"(q.edits.filter (·.kind == 6)).length == restore.toNat"],[h,"e.kind===5"],[h,"e.kind===6"],[stat,"m.kind = 5"],[stat,"m.kind = 6"],[d,'"forged-ren-status-code"']])assert.ok(text.includes(needle),needle);
   assert.ok(t.includes(".kind=4;")||t.includes("e.kind===5?{...e,kind:4}:e"),"exact forged old4 test copy shape");
   assert.ok(t.includes("expect(()=>certify(before,wrong,command(a))).toThrow();"),"old4 forged rejection assertion");
   assert.equal(readCandidate("tools/verify-h4b-ren.mjs"),readBaseline("tools/verify-h4b-ren.mjs"),"old actual Ren driver unchanged");
   }
  }catch(e){fail("status-evidence",String(e.message));}
  report.statusExtension={prior:s.prior,added:s.added,evidence:s.evidence,...(s.reserved?{reserved:s.reserved}:{}),...(s.fulfilled?{fulfilled:s.fulfilled}:{})};
 }
 if(m.scope==="i44-cao-xiu-lou"){
   const paths=["engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Kernel.lean","tools/verify-h4a-man.mjs","tests/msgs-3300.test.ts","tools/verify-h4b-ren.mjs","tools/verify-h4b-xia.mjs","tests/h4b-xia.test.ts","engine/abilities/h4b-xia-check.ts"];
   const retained=[];
   for(const path of paths){try{const b=readBaseline(path),c=readCandidate(path);assert.equal(c,b,"prior exact status source");retained.push({path,blob:blob(b)});}catch(e){report.errors.push({code:"prior-status-evidence-changed",path,detail:String(e.message)});}}
   try{assert.ok(readBaseline("engine/status.ts").includes("const code = {chain:0, release:1, faceUp:2, absorb:3, jushou:4, xiaFlip:5, xiaRestore:6, manFlip:7} as const;"),"exact verified 0..7 source map");}catch(e){report.errors.push({code:"prior-status-evidence-changed",path:"engine/status.ts",detail:String(e.message)});}
   report.retainedStatusEvidence=retained;
 }
 if(m.scope==="i46-han"){
   const fail=(path,detail)=>report.errors.push({code:"han-conversion-evidence-mismatch",path,detail});
   for(const e of m.conversionEvidence){try{assert.equal(blob(readCandidate(e.path)),e.blob);}catch(x){fail(e.path,String(x.message));}}
   const unchanged=["engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Pilot.lean","engine/abilities/lou-check.ts","tools/verify-lou.mjs","tools/verify-h4b-cao-xiu.mjs","tools/verify-h4a-man.mjs","tests/msgs-3300.test.ts","tools/verify-h4b-xia.mjs","tools/verify-h4b-ren.mjs"];
   for(const path of unchanged){try{assert.equal(readCandidate(path),readBaseline(path));}catch(e){fail(path,String(e.message));}}
   try{
     const kpath="formal/OpenSha/Kernel.lean",k=readCandidate(kpath),old=readBaseline(kpath),start=k.indexOf("-- A private menu holds the exact discarded physical card"),end=k.indexOf("def reclaim (s t : Frame) : Bool :=");
     assert.ok(start>=0&&end>start);
     let restored=k.slice(0,start)+k.slice(end);
     const guarded="def reclaim (s t : Frame) : Bool :=\n  if supplyRoute s t then true else";
     assert.equal(restored.split(guarded).length,2);restored=restored.replace(guarded,"def reclaim (s t : Frame) : Bool :=");
     const before="e.next.receipts = Conversions.advance (s.receipts ++ extraReceipts e.action) e.action.kind e.action.name e.action.costs e.next.transfers";
     const after="e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true) ∧ supplyTargetsMatch s e = true";
     assert.equal(restored.split(after).length,3);assert.equal(restored.replaceAll(after,before),old,"only specialist supply definitions + reclaim guard + receipt proof conjunction changed");
     for(const needle of ["def supplyRoute","def supplySources","def supplyUse","def supplyTargetsMatch","s.pilot.supplyTargets.length+1 == s.count","s.pilot.supplyTargets[e.action.choice]?","Conversions.advance s.receipts 2 \"兵粮寸断\" [s.pilot.supplyCard-1] (e.next.transfers.drop 1)","else Conversions.advance (s.receipts ++ extraReceipts e.action)"])assert.ok(k.includes(needle),needle);
     const ep="formal/OpenSha/Extension.lean",e=readCandidate(ep),eo=readBaseline(ep),begin="theorem receipt_origin",finish="theorem used_stays_used";
     assert.equal(e.slice(0,e.indexOf(begin))+e.slice(e.indexOf(finish)),eo.slice(0,eo.indexOf(begin))+eo.slice(eo.indexOf(finish)),"only receipt_origin theorem evolved");
     for(const n of ["e.action.choice = 2469","Yizan.receipts e.action","supplyUse atFrame e = true","r.id = atFrame.pilot.supplyCard-1","unfold extraReceipts at pair","Conversions.single_cost issued.1"])assert.ok(e.includes(n),n);
     const vp="tools/verify.mjs",v=readBaseline(vp),line=v.match(/^for\(const driver of (\[.*\])\)$/m);assert.ok(line);assert.equal(readCandidate(vp),v.replace(line[0],"for(const driver of "+JSON.stringify([...JSON.parse(line[1]),"h4b-han"])+")"),"all old mandatory drivers retained");
     const h=readCandidate("engine/kernel.ts");
     for(const n of ["supplyCard:supply===undefined?0:supply+1","supplyTargets:supply!==undefined","hanSupplies:g.hanSupplies??[]","requireRule(supplyTargetsMatch(before,next,c)","receiptsAfter(before,c,next.transfers)","louPending:g.lou14393??[]","louSpent:g.players.some"])assert.ok(h.includes(n),n);
   }catch(e){fail("han-specialist-conversion",String(e.message));}
   report.conversionEvidence=m.conversionEvidence;
 }
 if(m.scope==="i49-yang"){
   const fail=(path,detail)=>report.errors.push({code:"yang-specialist-evidence-mismatch",path,detail});
   for(const e of m.yangEvidence){try{assert.equal(blob(readCandidate(e.path)),e.blob);}catch(x){fail(e.path,String(x.message));}}
   const retained=["engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Extension.lean","engine/abilities/chen-judge-check.ts","engine/abilities/chen-judge-ledger.ts","engine/abilities/h4b-chen.ts","formal/OpenSha/Chen.lean","tools/verify-h4b-chen.mjs","tools/verify-h4c-sun-liu.mjs","tools/verify-h4b-han.mjs","tools/verify-lou.mjs","tools/verify-h4a-man.mjs","tools/verify-h4b-xia.mjs","tools/verify-h4b-ren.mjs"];
   for(const path of retained){try{assert.equal(readCandidate(path),readBaseline(path),"old role/status proof unchanged");}catch(e){fail(path,String(e.message));}}
   try{
     const stat=readCandidate("engine/status.ts");assert.ok(stat.includes("const code = {chain:0, release:1, faceUp:2, absorb:3, jushou:4, xiaFlip:5, xiaRestore:6, manFlip:7, chenFlip:8, sunLiuFlip:9} as const;"),"exact old0-9 codes");
     const k=readCandidate("formal/OpenSha/Kernel.lean"),old=readBaseline("formal/OpenSha/Kernel.lean"),suffix=" ∧ PrivateCompare.accepts s e.next e.action = true ∧ YangBorrow.accepts s e.next e.action = true";
     assert.equal(k.split(suffix).length,3,"both independent proof conjuncts present");
     assert.equal(k.replace("import OpenSha.PrivateCompare\n","").replace("import OpenSha.YangBorrow\n","").replaceAll(suffix,""),old,"old kernel proof predicates exactly preserved");
     const v=readBaseline("tools/verify.mjs"),line=v.match(/^for\(const driver of (\[.*\])\)$/m);assert.ok(line);assert.equal(readCandidate("tools/verify.mjs"),v.replace(line[0],"for(const driver of "+JSON.stringify([...JSON.parse(line[1]),"h2-yang"])+")"),"mandatory prior drivers exactly preserved");
     const driver=readCandidate("tools/verify-h2-yang.mjs");
     for(const needle of ['run("tools/compare-preflight/probe.mjs");','run("tools/compare-preflight/real-action.mjs");','run("tools/compare-preflight/real-borrow.mjs");','run("tools/compare-preflight/real-borrow.mjs","--seed2");','run("tools/compare-preflight/real-borrow.mjs","--seed12");','run("tools/compare-preflight/real-borrow.mjs","--seed-lightning");','run("tools/compare-preflight/legacy49-wire.mjs");'])assert.ok(driver.includes(needle),needle);
     if(m.candidate.commit==="39ff1cff2ecb3cb184932a857896755369216a5d"){
       const legacy=readCandidate("tools/compare-preflight/legacy49-wire.mjs");
       for(const needle of ['spawnSync(process.execPath,["tools/verify-h4b-chen.mjs","--host-only"]','assert.deepEqual(rows.map(x=>x.seed),[1,2,6]','assert.equal(sha(raw),row.raw','assert.equal(trace.moves.length,row.steps)'])assert.ok(legacy.includes(needle),needle);
     }
     const main=readCandidate("formal/Main.lean");
     for(const needle of ['unless counts.all (· == 0) do throw "mixed or partial Yang wire fields"','legacy Yang wire cannot contain Yang prompt','legacy Yang wire cannot contain Yang','let frames := #[initial] ++ later','let counts ← frames.mapM wireCount'])assert.ok(main.includes(needle),needle);
     const ts=readCandidate("engine/abilities/yang-borrow-check.ts");
     for(const needle of ["q.yangClosed","q.yangOpen","q.yangEquipment","s.people.some(p=>p.general===version)","exit.dst===trash&&(t.people[x.actor].life===2||t.result!==0)","Math.imul(1664525,p.yangRng)+1013904223"])assert.ok(ts.includes(needle),needle);
   }catch(e){fail("yang-specialist",String(e.message));}
   report.yangEvidence=m.yangEvidence;report.retainedYangOldPaths=retained;
 }
 if(m.scope==="i50-qian"){
   const fail=(path,detail)=>report.errors.push({code:"qian-specialist-evidence-mismatch",path,detail});
   for(const e of m.qianEvidence){try{assert.equal(blob(readCandidate(e.path)),e.blob);}catch(x){fail(e.path,String(x.message));}}
   const retained=["engine/abilities/private-compare.ts","engine/abilities/private-compare-check.ts","engine/abilities/h2-yang-binding.ts","engine/abilities/h2-yang-borrow.ts","engine/abilities/h2-yang-compare.ts","engine/abilities/yang-borrow-check.ts","formal/OpenSha/PrivateCompare.lean","formal/OpenSha/YangBorrow.lean","formal/OpenSha/Extension.lean","formal/OpenSha/Chen.lean","tools/compare-preflight/legacy49-wire.mjs","tools/compare-preflight/real-borrow.mjs","tools/compare-preflight/real-action.mjs","tools/compare-preflight/probe.mjs"];
   for(const path of retained){try{assert.equal(readCandidate(path),readBaseline(path),"old exact proof or core");}catch(e){fail(path,String(e.message));}}
   try{
     const replace=(src,a,b)=>{assert.equal(src.split(a).length,2,"one exact anchor "+a.slice(0,70));return src.replace(a,b);};
     let h=readCandidate("engine/status.ts");
     for(const [a,b] of [["import {qianGrant} from \"./abilities/qian-shixia-check.ts\";\n",""],[", qianGrant:10",""],["    case \"qianGrant\": if(value!==1)throw Error(\"Invalid Qian shield credit\");p.shield += value;break;\n",""],["    const grant=qianGrant(s,t,c,i);\n    if(q.edits.filter(e=>e.kind===10).length!==Number(grant))return false;\n",""],["      else if (kind === 10 && grant && v===1) shield+=1;\n",""]])h=replace(h,a,b);
     assert.equal(h,readBaseline("engine/status.ts"),"old runtime status exact with sole scoped 10 grant additions");
     const stat=readCandidate("formal/OpenSha/Status.lean"),begin=stat.indexOf("/-- Separate scope for an independently authorized one-point Qian receipt."),end=stat.indexOf("end OpenSha.Status");
     assert.ok(begin>0&&end>begin);assert.equal(stat.slice(0,begin)+stat.slice(end),readBaseline("formal/OpenSha/Status.lean"),"old Status.step/run/nonincreasing theorem exact");
     for(const n of ["stepQian","runQian","qian_credit_exact","qian_credit_wrong_amount","qian_no_credit_uses_old"])assert.ok(stat.includes(n));
     const oldK=readBaseline("formal/OpenSha/Kernel.lean"),newK=readCandidate("formal/OpenSha/Kernel.lean");
     const start=newK.indexOf("/-- The old status predicate remains the default;"),stop=newK.indexOf("theorem status_stable");
     assert.ok(start>0&&stop>start);let k=newK.slice(0,start)+newK.slice(stop);
     k=replace(k,"import OpenSha.QianShixia\n","");const extra=" ∧ QianShixia.accepts s e.next e.action = true";assert.equal(k.split(extra).length,3);k=k.replaceAll(extra,"");
     for(const [a,b] of [["  (s.people.zip t.people).zipIdx.all (fun (pair,i) => statusMatchesQian (inUse s c) (activeCards s t) pair.1 pair.2 (renFlip s c pair.1) (xiaFlip s c pair.1) (xiaRestore s c pair.1) (manFlip s c pair.1) (sunLiuFlip s c pair.1) (Chen.flip s t pair.1) (QianShixia.grant s t c i)) &&","  (s.people.zip t.people).all (fun pair => statusMatches (inUse s c) (activeCards s t) pair.1 pair.2 (renFlip s c pair.1) (xiaFlip s c pair.1) (xiaRestore s c pair.1) (manFlip s c pair.1) (sunLiuFlip s c pair.1) (Chen.flip s t pair.1)) &&"],["  status : ∀ entry ∈ (s.people.zip e.next.people).zipIdx,\n    let pair := entry.1\n    statusMatchesQian (inUse s e.action) (activeCards s e.next) pair.1 pair.2 (renFlip s e.action pair.1) (xiaFlip s e.action pair.1) (xiaRestore s e.action pair.1) (manFlip s e.action pair.1) (sunLiuFlip s e.action pair.1) (Chen.flip s e.next pair.1) (QianShixia.grant s e.next e.action entry.2) = true","  status : ∀ pair ∈ s.people.zip e.next.people,\n    statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2 (renFlip s e.action pair.1) (xiaFlip s e.action pair.1) (xiaRestore s e.action pair.1) (manFlip s e.action pair.1) (sunLiuFlip s e.action pair.1) (Chen.flip s e.next pair.1) = true"]])k=replace(k,a,b);
     assert.equal(k,oldK,"old complete kernel exactly restored after isolating new indexed grant and proof");
     for(const n of ["if !grant then statusMatches","(q.edits.filter (·.kind == 10)).length == 1","status_no_qian_credit","(q.edits.filter (·.kind == 10)).all (fun e => e.value == 1)"])assert.ok(newK.includes(n));
     const oldM=readBaseline("formal/Main.lean"),newM=readCandidate("formal/Main.lean"),ma=newM.indexOf("/-- Independent historical 50-hero compatibility."),mb=newM.indexOf("instance : FromJson Transcript");
     assert.ok(ma>0&&mb>ma);assert.equal(replace(newM.slice(0,ma)+newM.slice(mb),"    let normalized ← normalizeQianWire normalized\n",""),oldM,"old Yang12 normalization exactly inherited");
     for(const n of ["unless counts.all (· == 0) do throw \"mixed or partial Qian wire fields\"","legacy Qian wire cannot contain Qian prompt","legacy Qian wire cannot contain Qian","let frames := #[initial] ++ later","let counts ← frames.mapM qianWireCount"])assert.ok(newM.includes(n),n);
     const v=readBaseline("tools/verify.mjs"),line=v.match(/^for\(const driver of (\[.*\])\)$/m);assert.ok(line);const oldList=JSON.parse(line[1]);
     assert.equal(readCandidate("tools/verify.mjs"),v.replace(line[0],"for(const driver of "+JSON.stringify([...oldList,"h2-qian"])+")"),"all old mandatory drivers exact");
     for(const x of oldList)assert.equal(readCandidate("tools/verify-"+x+".mjs"),readBaseline("tools/verify-"+x+".mjs"),"old driver exact: "+x);
     const driver=readCandidate("tools/verify-h2-qian.mjs");for(const n of ['run("tools/compare-preflight/real-qian.mjs");','run("tools/compare-preflight/real-qian.mjs","--foreign-fixed");','run("tools/compare-preflight/real-qian.mjs","--shield-fixed");','run("tools/compare-preflight/real-qian.mjs","--take-fixed");','run("tools/compare-preflight/legacy50-qian-wire.mjs");'])assert.ok(driver.includes(n),n);
     const runtime=readCandidate("engine/abilities/h2-qian.ts");assert.ok(runtime.includes('if(owner!==g.turn.seat||!exact(g,p)||e.card===null)return;'));assert.ok(runtime.includes('return exact(g,p)&&p.life==="alive"&&has(p,zhenfuSkill.key)'));
     const checker=readCandidate("tools/compare-preflight/real-qian.mjs");for(const n of ['"comparison-fake-discard"','"take-wrong-discarder"','"take-wrong-owner-turn"','"wrong-shield-value"'])assert.ok(checker.includes(n),n);
   }catch(e){fail("qian-specialist",String(e.message));}
   report.retainedQianPaths=retained;report.qianEvidence=m.qianEvidence;
 }
 report.passed=report.errors.length===0;
 return report;
}
const git=(root,...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
export function runManifest(root,raw,sha,head,checkout){
 const start=performance.now(),m=parseManifest(raw,sha);matches(head,oid,"immutable head");assert.equal(head,m.candidate.commit,"manifest candidate head");
 const actualBaseTree=git(root,"rev-parse",m.baseline.commit+"^{tree}"),actualHeadTree=git(root,"rev-parse",head+"^{tree}");
 assert.equal(actualBaseTree,m.baseline.tree,"manifest verified baseline tree");assert.equal(actualHeadTree,m.candidate.tree,"manifest candidate tree");
 const r=checkManifest(raw,sha,path=>gitRead(root,m.baseline.commit,path),path=>gitRead(root,head,path));
 if(m.scope==="i50-qian"){const paths=git(root,"diff","--name-only",m.baseline.commit,head).split(/\r?\n/).sort();assert.deepEqual(paths,m.qianEvidence.map(e=>e.path),"exact candidate changed paths, no hidden scope");}
 r.manifestSha256=sha;r.git={baseline:m.baseline.commit,baselineTree:actualBaseTree,head,headTree:actualHeadTree,checkout:null};
 r.producerBindings=[];
 for(const a of m.append){
  const {path,blob:expected}=a.profile;let observed=null;
  try{if(a.source.patch){const p=gitRead(root,a.source.commit,a.source.patch.path);assert.equal(hash(p),a.source.patch.sha256);observed=blob(patchFile(p,path));}else observed=blob(gitRead(root,a.source.commit,path));}catch{}
  r.producerBindings.push({commit:a.source.commit,path,expectedBlob:expected,observedBlob:observed,...(a.source.patch?{sourcePatch:a.source.patch}:{})});
  if(observed!==expected)r.errors.push({code:"producer-binding-source-mismatch",path,detail:"fixed independent producer source differs"});
 }
 if(checkout){matches(checkout,oid,"immutable checkout");const tree=git(root,"rev-parse",checkout+"^{tree}");let ancestor=true;try{git(root,"merge-base","--is-ancestor",head,checkout);}catch{ancestor=false;}r.git.checkout={commit:checkout,tree,headAncestor:ancestor,treeEqualsHead:tree===actualHeadTree};if(!ancestor||tree!==actualHeadTree)r.errors.push({code:"checkout-head-tree-mismatch",path:"git",detail:"actual checkout must match candidate tree"});}
 r.passed=r.errors.length===0;r.elapsedMs=Number((performance.now()-start).toFixed(3));return r;
}
function main(args){const o={};for(let i=0;i<args.length;i+=2){assert.ok(["--root","--manifest","--manifest-sha","--head","--checkout"].includes(args[i])&&args[i+1]&&!Object.hasOwn(o,args[i]),"invalid options");o[args[i]]=args[i+1];}
 const r=runManifest(resolve(o["--root"]??"."),readFileSync(o["--manifest"]),o["--manifest-sha"],o["--head"],o["--checkout"]);console.log(JSON.stringify(r,null,2));process.exitCode=r.passed?0:2;}
if(import.meta.main)try{main(process.argv.slice(2))}catch(e){console.error(String(e.message));process.exitCode=2;}
