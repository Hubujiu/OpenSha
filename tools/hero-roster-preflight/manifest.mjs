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
 exact(p,Object.hasOwn(p,"alias")?["path","blob","hero","skills","alias"]:["path","blob","hero","skills"],"profile");
 if(Object.hasOwn(p,"alias")){matches(p.alias,identifier,"explicit safe import alias");assert.notEqual(p.alias,p.hero,"alias must actually disambiguate");}matches(p.path,bindingPath,"binding path");matches(p.blob,oid,"binding blob");matches(p.hero,identifier,"hero identifier");
 if(!added&&Object.hasOwn(p.skills,"collection")){exact(p.skills,["collection"],"skills");matches(p.skills.collection,identifier,"collection identifier");}
 else {exact(p.skills,["symbols"],"skills");assert.ok(Array.isArray(p.skills.symbols)&&p.skills.symbols.length>=1&&p.skills.symbols.length<=8);for(const s of p.skills.symbols)matches(s,identifier,"skill identifier");unique(p.skills.symbols,"skill identifiers");}
 return p;
}
function profileExpr(p){return "{..."+(p.alias??p.hero)+",skills:"+(p.skills.collection??"["+p.skills.symbols.join(",")+"]")+"}";}
function importExpr(p){return "import {"+[p.alias?p.hero+" as "+p.alias:p.hero,...p.skills.symbols].join(",")+'} from "../'+p.path+'";';}
function comments(text){assert.ok(typeof text==="string"&&text.length<=1000&&text.split("\n").every(s=>s.startsWith("// ")&&!s.includes("\r")),"comment-only fixture change");}
export function parseManifest(raw,trustedSha){
 matches(trustedSha,digest,"independently trusted manifest SHA256");
 assert.equal(hash(raw),trustedSha,"manifest bytes do not match trusted SHA256");
 const m=JSON.parse(raw.toString("utf8"));exact(m,["schema","scope","baseline","candidate","append","fixtureComment",...(Object.hasOwn(m,"statusExtension")?["statusExtension"]:[]),...(Object.hasOwn(m,"registryImportPlacement")?["registryImportPlacement"]:[]),...(Object.hasOwn(m,"conversionEvidence")?["conversionEvidence"]:[])],"manifest");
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
 const all=[...b.profiles,...m.append.map(a=>a.profile)];unique(all.map(p=>p.path),"binding paths");unique(all.map(p=>p.alias??p.hero),"effective hero identifiers");unique([...b.active,...m.append.map(a=>a.row.name)],"candidate scope keys");
 exact(m.fixtureComment,["from","to"],"fixture comment");comments(m.fixtureComment.from);comments(m.fixtureComment.to);
 if(Object.hasOwn(m,"registryImportPlacement")){
   assert.equal(m.registryImportPlacement,"file-start","only exact explicit file-start import placement");
   if(m.scope==="i41-guo-cao-man"){
     assert.equal(b.rows,41);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-2846-classic","msgs-1642-classic","msgs-3300-classic"],"reviewed exact scope file-start");
   }else if(m.scope==="i44-cao-xiu-lou"){
     assert.equal(b.rows,44);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-3170-classic","msgs-14393-classic"],"reviewed exact scope file-start");
   }else if(m.scope==="i46-han"){
     assert.equal(b.rows,46);assert.deepEqual(m.append.map(a=>a.row.name),["msgs-2731-classic"],"reviewed exact scope file-start");
   }else assert.fail("reviewed scope only");
 }
 const xiaScope=m.append.some(a=>a.row.name==="msgs-14396-classic"),manScope=m.append.some(a=>a.row.name==="msgs-3300-classic");
 const oldStatus=[{operation:"chain",code:0},{operation:"release",code:1},{operation:"faceUp",code:2},{operation:"absorb",code:3},{operation:"jushou",code:4}],xiaStatus=[{operation:"xiaFlip",code:5},{operation:"xiaRestore",code:6}];
 if(xiaScope||manScope)assert.ok(Object.hasOwn(m,"statusExtension")&&m.statusExtension,"explicit status extension required");
 if(m.scope==="i44-cao-xiu-lou")assert.ok(!Object.hasOwn(m,"statusExtension")&&m.registryImportPlacement==="file-start","reviewed 44 scope retains status codes and exact file-start");
 if(m.scope==="i46-han"){
   assert.ok(!Object.hasOwn(m,"statusExtension")&&m.registryImportPlacement==="file-start"&&Object.hasOwn(m,"conversionEvidence"),"reviewed Han conversion evidence required, no status extension");
   assert.ok(Array.isArray(m.conversionEvidence));
   for(const e of m.conversionEvidence){exact(e,["path","blob"],"conversion evidence");matches(e.blob,oid,"conversion evidence blob");}
   assert.deepEqual(m.conversionEvidence.map(e=>e.path),["engine/kernel.ts","engine/game.ts","formal/OpenSha/Kernel.lean","formal/OpenSha/Extension.lean","formal/OpenSha/State.lean","engine/abilities/h4b-han.ts","engine/abilities/msgs-2731.ts","formal/OpenSha/Msgs2731.lean","tests/msgs-2731.test.ts","tools/verify-h4b-han.mjs","tools/verify.mjs"],"explicit conversion evidence paths");
 }else assert.ok(!Object.hasOwn(m,"conversionEvidence"),"Han only conversion evidence scope");
 if(Object.hasOwn(m,"statusExtension")){
  const s=exact(m.statusExtension,["prior","added","evidence"],"status extension");
  assert.ok(xiaScope!==manScope,"status shape must be exactly one reviewed extension");
  if(manScope)assert.ok(m.baseline.active.includes("msgs-14396-classic"),"Man extension requires previous exact Mou Xia baseline");
  assert.deepEqual(s.prior,manScope?[...oldStatus,...xiaStatus]:oldStatus,"old status codes immutable");
  assert.deepEqual(s.added,manScope?[{operation:"manFlip",code:7}]:xiaStatus,"new exact status codes");
  assert.ok(Array.isArray(s.evidence));for(const e of s.evidence){exact(e,["path","blob"],"status evidence");matches(e.blob,oid,"status evidence blob");}
  assert.deepEqual(s.evidence.map(e=>e.path),manScope?["engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Kernel.lean","engine/abilities/msgs-3300.ts","tests/msgs-3300.test.ts","tools/verify-h4a-man.mjs"]:["engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Kernel.lean","engine/abilities/h4b-xia-check.ts","tests/h4b-xia.test.ts","tools/verify-h4b-xia.mjs"],"explicit status evidence paths");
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
  try{assert.deepEqual(codes(readBaseline("engine/status.ts")),s.prior);assert.deepEqual(codes(readCandidate("engine/status.ts")),[...s.prior,...s.added]);}catch(e){fail("engine/status.ts",String(e.message));}
  for(const e of s.evidence){try{assert.equal(blob(readCandidate(e.path)),e.blob);}catch(err){fail(e.path,String(err.message));}}
  try{
   if(s.added[0].operation==="manFlip"){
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
  report.statusExtension={prior:s.prior,added:s.added,evidence:s.evidence};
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
 report.passed=report.errors.length===0;
 return report;
}
const git=(root,...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
export function runManifest(root,raw,sha,head,checkout){
 const start=performance.now(),m=parseManifest(raw,sha);matches(head,oid,"immutable head");assert.equal(head,m.candidate.commit,"manifest candidate head");
 const actualBaseTree=git(root,"rev-parse",m.baseline.commit+"^{tree}"),actualHeadTree=git(root,"rev-parse",head+"^{tree}");
 assert.equal(actualBaseTree,m.baseline.tree,"manifest verified baseline tree");assert.equal(actualHeadTree,m.candidate.tree,"manifest candidate tree");
 const r=checkManifest(raw,sha,path=>gitRead(root,m.baseline.commit,path),path=>gitRead(root,head,path));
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
