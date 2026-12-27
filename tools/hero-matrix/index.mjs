import {createHash} from "node:crypto";
import {parseRoster,digest} from "../hero-acceptance/index.mjs";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {parseArgs} from "node:util";
import {posix} from "node:path";
const full=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x), hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const text=x=>typeof x==="string"&&x.trim().length>0,arr=x=>Array.isArray(x)?x:[],uniq=a=>[...new Set(a)].sort();
function need(ok,message){if(!ok)throw Error(message);}
const recordPattern=/^docs\/tasks\/hero-bundles\/(deliveries|integration|ranked|acceptance)\/[^/]+\.json$/;
const sourceKinds=["production","identity","ranked","activity"];
const pathOk=p=>typeof p==="string"&&!p.includes("\\")&&!p.includes(":")&&!/[\p{Cc}]/u.test(p)&&p.split("/").every(x=>x&&x!=="."&&x!=="..");
function cells(line){
  const re=/(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y,a=[];
  while(true){const m=re.exec(line);need(m,"invalid CSV");a.push(m[1]===undefined?m[2]:m[1].replaceAll('""','"'));if(!m[3])return a;}
}
export function handoffRows(csv){
  const ls=csv.replace(/^\uFEFF/,"").trimEnd().split(/\r?\n/),head=cells(ls.shift()??"");
  need(new Set(head).size===head.length&&["unit_key","version_key","hero","version","original_batch","proposed_lane","claim_state","portrait_work","reference_state","reference_url","wiki_revision","source_sha256"].every(k=>head.includes(k)),"invalid handoff");
  const map=new Map();
  for(const line of ls){const a=cells(line);need(a.length===head.length,"invalid handoff row");const r=Object.fromEntries(head.map((k,i)=>[k,a[i]]));need(!map.has(r.version_key),"duplicate handoff "+r.version_key);map.set(r.version_key,r);}
  return map;
}
function gitBlob(content){const bytes=Buffer.from(content,"utf8");return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");}
function verifyBlob(r){return text(r.content)&&full(r.blob)&&gitBlob(r.content)===r.blob;}
function src(s,r){return {pr:s.pr,commit:s.head,path:r.path,blob:r.blob,sha256:digest(Buffer.from(r.content)),ci:s.ci?.find(x=>x.status==="completed"&&x.conclusion==="success")?.id??null};}
function normalize(d){
  return {...d,versionKey:d.versionKey??d.version_key,name:d.name??d.hero,source:d.source??d.page,sex:d.sex??d.gender,
    history:d.history??d.profile,historySource:d.historyUrl??d.historySource??d.profile_source??(d.historyKind?d.source:null),
    art:{...d.art,referenceSha256:d.art?.referenceSha256??d.portrait?.reference_sha256},
    voice:Array.isArray(d.voice)?d.voice:d.lines};
}
function skillKey(s){return [s.skillId,s.source??s.url??"",String(s.revision??"")].join("|");}
function modeInfo(d){
  const labels=[...arr(d.pageLabels),...arr(d.modesOnPage),...arr(d.modes)];
  if(/爆料|preview/i.test(String(d.availability??"")+" "+String(d.mode??"")))return {identity:"preview-only",ranked:"unknown"};
  if(d.targetModes?.identity==="excluded"||d.mode==="驱鬼逐邪"||labels.some(x=>/活动关卡|守卫剑阁/.test(x)))return {identity:"non-target-reported",ranked:d.targetModes?.ranked==="excluded"?"non-target-reported":"unknown"};
  const identity=labels.includes("身份")||d.targetModes?.identity==="listed"||String(d.targetModes?.identity??"").startsWith("身份 fa-check")?"source-listed":"unknown";
  const q=d.ranked;
  const ranked=q&&text(q.season)&&text(q.notice)&&hash(q.sha256)&&text(q.position)?(/未列|不开放/.test(q.position)?"season-excluded-reported":/将池|正式|名单/.test(q.position)?"season-listed-reported":"unknown"):"unknown";
  return {identity,ranked,rankedSeason:ranked==="unknown"?null:q.season};
}
function evidenceStatus(records){return records.some(r=>r.source.ci!=null)?"ci-green":"ci-unverified";}
function importsOf(code,path){
  const a=[];
  for(const m of code.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g)){
    const source=m[2].startsWith(".")?posix.normalize(posix.join(posix.dirname(path),m[2])):m[2];
    if(!/^engine\//.test(source)||source.startsWith("engine/abilities/"))continue;
    for(const raw of m[1].split(",")){
      const n=raw.trim().split(/\s+as\s+/)[0];if(/^[A-Za-z_$][\w$]*$/.test(n))a.push(source+"#"+n);
    }
  }
  return uniq(a);
}
function linkedSkills(f,v){
  const matches=[];
  for(const line of f.content.split(/\r?\n/))if(line.includes(v)){
    for(const m of line.matchAll(/sk-\d+/g))matches.push(m[0]);
  }
  return uniq(matches);
}
function eligibleIdentity(d,x){
  return (d.mode??"").startsWith("identity-pilot-")&&d.versionKey===x&&d.verification?.identity&&Number.isInteger(d.verification.moves)&&d.verification.moves>0;
}
function eventsFrom(events,v,source,mode,where,out,acceptFallback=false){
  for(const e of arr(events)){
    const a=e.origin??e;
    if((a.versionKey??(acceptFallback?v:null))!==v||!text(a.skillId)||!text(a.branchId??a.branch)||!Number.isInteger(e.seq)||!Number.isInteger(e.revision??e.at))continue;
    out.push({skillId:a.skillId,branchId:a.branchId??a.branch,sourceId:a.sourceId??null,mode,where,source,seq:e.seq,step:e.revision??e.at});
  }
}
function noDelivery(row,claim){
  return {versionKey:row.version_key,unitKey:row.unit_key,name:row.hero,lane:row.proposed_lane,claim,delivery:"not-in-snapshot",final:"pending",next:["lookup-delivery","verify-mode-eligibility","independent-skills","identity/ranked-individual-match","portrait-and-rights","voice-and-rights","independent-receipt"]};
}
function stage(row,records,gate){
  const v=row.version_key,claim=row.claim_state,prod=records.filter(x=>x.kind==="production"&&x.type==="deliveries");
  const unique=uniq(prod.map(x=>x.source.sha256));
  if(!unique.length)return noDelivery(row,claim);
  if(unique.length!==1)return {...noDelivery(row,claim),delivery:"conflicting-production-records",sources:prod.map(x=>x.source),next:["resolve-conflicting-delivery-before-integration"]};
  const p=prod[0],raw=p.data,d=normalize(raw),source=p.source,issues=[];
  const rosterMatch=d.versionKey===v&&d.unit_key===row.unit_key&&d.name===row.hero&&d.version===row.version&&d.faction===row.faction&&d.source===row.reference_url&&String(d.revision)===row.wiki_revision&&!([["versionKey","version_key"],["name","hero"],["source","page"]].some(([a,b])=>raw[a]!=null&&raw[b]!=null&&raw[a]!==raw[b]));
  const laneMatch=d.owner===row.proposed_lane;if(!rosterMatch)issues.push("roster-version-source-mismatch");if(!laneMatch)issues.push("delivery-owner-mismatch");
  const profileComplete=text(d.history)&&text(d.historySource)&&text(d.sex)&&Number.isFinite(d.hp)&&Number.isFinite(d.maxHp);
  const skillIds=arr(d.skills).map(s=>s.skillId);
  if(!skillIds.length||skillIds.some(x=>!text(x))||new Set(skillIds).size!==skillIds.length)issues.push("invalid-skill-list");
  const files=p.files,allFiles=new Map(files.map(f=>[f.path,f])),assets=new Map(p.assets.map(f=>[f.path,f]));
  const tests=files.filter(f=>f.path.startsWith("tests/")&&f.path.endsWith(".ts"));
  const declaredTests=uniq([d.test,d.tests].flat().filter(text));
  const skills=arr(d.skills).map(s=>{
    const module=s.module??d.module,f=allFiles.get(module),matching=tests.filter(t=>linkedSkills(t,v).includes(s.skillId)),declared=declaredTests.filter(path=>allFiles.has(path));
    const testPaths=uniq([...matching.map(t=>t.path),...declared]);
    return {id:s.skillId,name:s.title??s.name,source:s.source??s.url??null,revision:s.revision??null,
      role:s.role??(s.derived===true?"derived":"printed"),module:module??null,moduleBlob:f?.blob??null,
      testPaths,markerTests:matching.map(t=>t.path),interface:f?importsOf(f.content,f.path):[],
      state:f&&full(f.blob)&&testPaths.length?(source.ci!=null?"module-test-ci-green":"module-test-ci-unverified"):"missing-module-test-binding"};
  });
  const modes=modeInfo(d),events=[],reported=[],shared=[],isolated=[],ranked=[],rankedProof=[];
  if(d.trial?.versionKey===v&&Number.isInteger(d.trial.steps)&&d.trial.steps>0&&text(d.trial.result)&&text(d.restore)&&text(d.lean)){
    isolated.push({source,steps:d.trial.steps,mode:"identity",scope:"isolated-delivery",restore:true,lean:"reported"});
    eventsFrom(d.trial.events,v,source,"identity","isolated-delivery",events);
  }
  for(const x of records){
    const j=x.data,s=x.source;
    if(x.kind==="identity"&&x.type==="integration"&&eligibleIdentity(j,v)){
      const ids=arr(j.skills),same=ids.length===skillIds.length&&new Set(ids).size===ids.length&&ids.every(id=>skillIds.includes(id));
      if(!same)issues.push("shared-integration-skill-inventory-mismatch");
      shared.push({source:s,steps:j.verification.moves,scope:"I-shared-pilot",restore:!!j.verification.resume,application:!!j.verification.application,lean:"reported",skillInventoryMatches:same,pending:arr(j.pending)});
      for(const [id,info] of Object.entries(j.acceptance?.skills??{}))if(skillIds.includes(id))reported.push({skillId:id,mode:"identity",branches:arr(info.branches),unobserved:arr(info.unobserved),source:s});
      continue;
    }
    if(x.type==="acceptance"&&x.kind==="production"&&j.version===v&&full(j.isolatedCommit)){
      for(const [label,mode] of [["identity","identity"],["pairs","ranked"]]){
        const q=j.modes?.[label];if(!q)continue;
        const matches=arr(q.matches).filter(m=>Number.isInteger(m.moves)&&m.moves>0&&(text(m.result)||Number.isInteger(m.result))&&arr(m.winners).length);
        if(matches.length&&q.appDraft?.selectedVersion===v){
          const entry={source:s,scope:"producer-isolated",isolatedCommit:j.isolatedCommit,matches:matches.length,steps:matches.reduce((n,m)=>n+m.moves,0),lean:"reported",restore:"reported"};
          (mode==="identity"?isolated:ranked).push(entry);
          for(const m of matches)eventsFrom(m.events,v,s,mode,"isolated-match",events,true);
        }
      }
      continue;
    }
    if(x.type==="ranked"&&x.kind==="ranked"&&j.versionKey===v&&j.mode?.startsWith("contest-pairs-pilot-")){
      if(text(j.eligibility?.source)&&arr(j.eligibility?.changes).some(c=>text(c.season)&&text(c.url)))rankedProof.push({source:s,scope:j.eligibility.scope,seasons:arr(j.eligibility.changes).map(c=>c.season)});
      if(Number.isInteger(j.run?.moves)&&j.run.moves>0&&Number.isInteger(j.run?.winner)&&text(j.run.verification)){
        ranked.push({source:s,scope:"I2-local-ranked-pilot",steps:j.run.moves,lean:"reported",restore:"reported",pending:arr(j.pending)});
        eventsFrom(j.run.events,v,s,"ranked","completed-match",events);
        for(const q of arr(j.run.prefixes))eventsFrom(q.events,v,s,"ranked","prefix",events);
      }
    }
  }
  if(rankedProof.length&&modes.ranked==="unknown")modes.ranked="historical-pool-reported";
  if(shared.length||isolated.length){if(modes.identity==="unknown")modes.identity="trial-reported";}
  if(ranked.length&&modes.ranked==="unknown")modes.ranked="trial-reported-pool-unknown";
  const eventBranches=mode=>skills.map(s=>{
    const actual=events.filter(e=>e.mode===mode&&e.skillId===s.id);
    const claims=reported.filter(e=>e.mode===mode&&e.skillId===s.id);
    return {skillId:s.id,recordedBranches:uniq(actual.map(e=>e.branchId)),explicitEvents:actual.length,
      citations:actual.slice(0,1),reportedBranches:uniq(claims.flatMap(e=>e.branches)),reportedUnobserved:uniq(claims.flatMap(e=>e.unobserved)),
      evidence:actual.length?"event-record":claims.length?"branch-report-only":"missing"};
  });
  const identitySkills=eventBranches("identity"),rankedSkills=eventBranches("ranked");
  const artRaw=d.art??{},portraitRaw=raw.portrait??{};
  const draftHash=artRaw.localCandidateSHA256??artRaw.candidateSha256??raw.masterSHA256??portraitRaw.sha256?.candidate??portraitRaw.layout_sha256??null;
  const voice=arr(d.voice),lines=voice.filter(x=>x.address?.versionKey===v&&text(x.subtitle)&&text(x.trigger));
  const cueKeys=lines.map(x=>JSON.stringify([x.address.kind,x.address.sourceId,x.address.skillId??"",x.address.branchId,x.take??1]));
  const voiced=lines.map(x=>({path:x.audio??x.delivery?.audio,sha256:x.sha256??x.delivery?.sha256})).filter(x=>text(x.path)&&hash(x.sha256));
  const committedAudio=voiced.filter(x=>assets.has(x.path)&&full(assets.get(x.path).blob));
  const artPaths=uniq([artRaw.masterPath,artRaw.foregroundPath,artRaw.paperPath,artRaw.renderPath,artRaw.artifactPath,portraitRaw.render,portraitRaw.master,raw.render].filter(text));
  const indexedArt=artPaths.filter(path=>assets.has(path));
  const boundGate=gate?.deliverySha256===source.sha256&&hash(gate?.receiptSha256);
  if(["pass","deferred"].includes(gate?.status)&&!boundGate)issues.push("stale-final-gate-delivery");
  const gateState=boundGate&&gate?.status==="pass"?"pass":boundGate&&gate?.status==="deferred"?"deferred":"pending";
  const media={portrait:{referenceHash:hash(artRaw.referenceSha256),candidateHash:hash(draftHash),candidateFiles:gateState==="pass"?"gate-pass":indexedArt.length?"repo-blob-indexed":"not-independently-verified",indexedPaths:indexedArt,visual:gateState==="pass"?"gate-pass":"pending",rights:gateState==="pass"?"gate-pass":"pending"},
    voice:{scriptLines:lines.length,declaredLines:voice.length,duplicateAddresses:cueKeys.length-new Set(cueKeys).size,recordingRefs:voiced.length,indexedRepoFiles:committedAudio.length,
      realPlayback:gateState==="pass"?"gate-pass":"pending",listen:gateState==="pass"?"gate-pass":"pending",rights:gateState==="pass"?"gate-pass":"pending"}};
  const next=[];
  const independent=skills.length>0&&skills.every(s=>s.state==="module-test-ci-green");
  if(!rosterMatch||!laneMatch)next.push("fix-roster-binding");
  if(!profileComplete)next.push("fill-profile-fields");
  if(skills.some(s=>!text(s.source)||!s.revision))next.push("verify-skill-source-revision");
  if(!independent)next.push("bind-module-test-and-ci");
  if(modes.identity==="unknown")next.push("verify-identity-eligibility");
  if(modes.ranked==="unknown"||modes.ranked==="historical-pool-reported"||modes.ranked==="trial-reported-pool-unknown")next.push("verify-target-ranked-season");
  if(["source-listed","trial-reported"].includes(modes.identity)){
    if(!shared.length)next.push("I-consume-version-module");
    if(identitySkills.some(s=>s.evidence!=="event-record"))next.push("identity-record-each-skill-event");
  }
  if(modes.ranked==="season-listed-reported"||modes.ranked==="historical-pool-reported"){
    if(!ranked.length)next.push("I2-consume-ranked-module");
    if(rankedSkills.some(s=>s.evidence!=="event-record"))next.push("ranked-record-each-skill-event");
  }
  if(gateState!=="pass")next.push("portrait-files-visual-rights","voice-files-playback-listen-rights","independent-final-receipt");
  if(lines.length!==voice.length||!voice.length||media.voice.duplicateAddresses)next.push("complete-exact-subtitle-addresses");
  if(skills.some(s=>!lines.some(x=>x.address?.skillId===s.id)))next.push("missing-skill-subtitle");
  const dependencies=uniq([d.implementation,d.evidenceCommit,...records.map(x=>x.data.isolatedCommit)].filter(full));
  return {versionKey:v,unitKey:row.unit_key,name:row.hero,lane:row.proposed_lane,claim,delivery:"recorded",source,copySources:prod.slice(1).map(x=>x.source),issues,profileComplete,
    independent:independent?"module-test-ci-green":"partial",skills,identity:{eligibility:modes.identity,shared,isolated,skillEvents:identitySkills},ranked:{eligibility:modes.ranked,season:modes.rankedSeason??null,poolEvidence:rankedProof,trials:ranked,skillEvents:rankedSkills},
    ...media,dependencies,final:gateState,next:uniq(next)};
}
export function matrix(snapshot,{gateReport=null,gateDigest=null,gateCandidate=null}={}){
  need(snapshot?.schema==="opensha-hero-matrix-snapshot/1","wrong snapshot schema");
  need(full(snapshot.roster?.ref)&&full(snapshot.handoff?.ref)&&verifyBlob(snapshot.roster)&&verifyBlob(snapshot.handoff),"unpinned or mismatched scope blob");
  const roster=parseRoster(snapshot.roster.content),handoff=handoffRows(snapshot.handoff.content),byVersion=new Map(),byUnit=new Map(),keys=new Set(roster.map(r=>r.version_key));
  for(const r of roster)byUnit.set(r.unit_key,[...(byUnit.get(r.unit_key)??[]),r]);
  const seen=new Set();
  for(const s of snapshot.sources){
    need(Number.isInteger(s.pr)&&sourceKinds.includes(s.kind)&&full(s.head)&&full(s.base)&&!seen.has(s.pr),"invalid/duplicate source");seen.add(s.pr);
    const files=arr(s.files),assets=arr(s.assets);for(const f of files)need(pathOk(f.path)&&verifyBlob(f),"invalid code blob evidence "+s.pr+":"+f.path);
    for(const f of assets)need(pathOk(f.path)&&full(f.blob),"invalid asset blob index");
    for(const r of arr(s.records)){
      need(recordPattern.test(r.path)&&verifyBlob(r),"invalid record evidence "+s.pr+":"+r.path);
      const d=JSON.parse(r.content),type=recordPattern.exec(r.path)[1],v=d.versionKey??d.version_key??(type==="acceptance"?d.version:null);
      need(text(v)&&keys.has(v),"record outside ledger "+v);
      const x={kind:s.kind,type,data:d,source:src(s,r),files,assets};
      byVersion.set(v,[...(byVersion.get(v)??[]),x]);
    }
  }
  let gate=new Map(),gateState="not-supplied";
  // Caller pins digest of independent QA's gate output separately. This is not
  // a substitute for running #41 or trusting its reviewer registry.
  if(gateReport!=null){
    need(hash(gateDigest)&&digest(Buffer.from(gateReport))===gateDigest,"untrusted final report");
    const g=JSON.parse(gateReport);need(full(gateCandidate)&&g.candidate===gateCandidate&&g.rosterSha256===digest(Buffer.from(snapshot.roster.content)),"gate scope/candidate mismatch");
    for(const row of arr(g.rows)){need(keys.has(row.versionKey)&&!gate.has(row.versionKey)&&["pass","pending","deferred"].includes(row.status),"invalid gate row");gate.set(row.versionKey,row);}
    need(gate.size===roster.length,"incomplete gate scope");gateState=g.candidate;
  }
  const rows=roster.map(r=>stage(r,byVersion.get(r.version_key)??[],gate.get(r.version_key)));
  const rowMap=new Map(rows.map(r=>[r.versionKey,r])),queue=[],blocked={};
  const omit=reason=>blocked[reason]=(blocked[reason]??0)+1;
  for(const [unit,rs] of byUnit){
    if(rs.some(r=>r.claim_state.startsWith("reserved-")||["LEGACY","P0"].includes(r.proposed_lane))){omit("protected-group");continue;}
    if(rs.some(r=>r.claim_state!=="transfer-pending")){omit("already-claimed-or-mixed");continue;}
    if(new Set(rs.map(r=>r.proposed_lane)).size!==1){omit("cross-lane-group");continue;}
    if(rs.some(r=>r.special_review!=="normal")){omit("special-review");continue;}
    if(rs.some(r=>rowMap.get(r.version_key).delivery!=="not-in-snapshot")){omit("existing-delivery");continue;}
    if(rs.some(r=>{const h=handoff.get(r.version_key);return !h||h.claim_state!=="transfer-pending"||h.reference_state!=="文件已核"||h.portrait_work!=="未开画"||!hash(h.source_sha256)||!["unit_key","version_key","hero","version","original_batch","proposed_lane","reference_url","wiki_revision"].every(k=>h[k]===r[k]);})){omit("handoff-not-confirmed");continue;}
    queue.push({unitKey:unit,lane:rs[0].proposed_lane,versionKeys:rs.map(r=>r.version_key),action:"verify-target-mode-before-development",reference:"handoff-verified"});
  }
  const coherent=r=>{const a=byUnit.get(r.unitKey)??[];return a.length>0&&a.every(x=>x.claim_state.startsWith("claimed-")&&x.proposed_lane===r.lane&&rowMap.get(x.version_key).delivery==="recorded");};
  const candidates=rows.filter(r=>coherent(r)&&r.delivery==="recorded"&&!r.issues.length&&r.independent==="module-test-ci-green"&&r.claim.startsWith("claimed-")&&r.next.includes("I-consume-version-module"));
  const group=(keyOf,kind)=>{
    const map=new Map();
    for(const r of candidates)for(const k of uniq(keyOf(r).filter(text)))map.set(k,new Set([...(map.get(k)??[]),r.versionKey]));
    return [...map].filter(([,v])=>v.size>1).map(([signature,vs])=>({kind,signature,versionKeys:[...vs].sort(),action:"review-common-adapter-and-test-each-version"})).sort((a,b)=>b.versionKeys.length-a.versionKeys.length||a.signature.localeCompare(b.signature));
  };
  const reuse=[...group(r=>r.skills.map(s=>s.moduleBlob),"same-module-blob"),...group(r=>r.skills.filter(s=>s.revision&&s.source).map(s=>[s.id,s.source,String(s.revision)].join("|")),"exact-skill-revision"),...group(r=>r.skills.filter(s=>s.interface.length>=2).map(s=>s.interface.join("|")),"same-import-interface")];
  const produced=rows.filter(r=>r.delivery==="recorded"),sum=(p)=>produced.filter(p).length;
  const summary={versions:rows.length,pageGroups:byUnit.size,byClaim:Object.fromEntries(uniq(rows.map(r=>r.claim)).map(k=>[k,rows.filter(r=>r.claim===k).length])),
    productionRecords:produced.length,conflictingRecords:rows.filter(r=>r.delivery==="conflicting-production-records").length,notInSnapshot:rows.filter(r=>r.delivery==="not-in-snapshot").length,
    independentModuleTestCi:sum(r=>r.independent==="module-test-ci-green"),identitySourceListed:sum(r=>r.identity.eligibility==="source-listed"),
    identitySharedPilot:sum(r=>r.identity.shared.length>0),identityIsolatedPilot:sum(r=>r.identity.isolated.length>0),
    identityExplicitEventAllSkills:sum(r=>r.skills.length>0&&r.identity.skillEvents.every(s=>s.evidence==="event-record")),
    rankedHistoricalPool:sum(r=>r.ranked.poolEvidence.length>0),rankedSeasonListed:sum(r=>r.ranked.eligibility==="season-listed-reported"),
    rankedTrial:sum(r=>r.ranked.trials.length>0),rankedExplicitEventAllSkills:sum(r=>r.skills.length>0&&r.ranked.skillEvents.every(s=>s.evidence==="event-record")),
    portraitCandidateHash:sum(r=>r.portrait.candidateHash),voiceScriptVersions:sum(r=>r.voice.scriptLines>0),
    voiceRecordingRefs:produced.reduce((n,r)=>n+r.voice.recordingRefs,0),voiceIndexedRepoFiles:produced.reduce((n,r)=>n+r.voice.indexedRepoFiles,0),
    finalPass:rows.filter(r=>r.final==="pass").length,finalDeferred:rows.filter(r=>r.final==="deferred").length,
    newPageCandidates:queue.length,newVersionCandidates:queue.reduce((n,r)=>n+r.versionKeys.length,0),IConsumptionCandidates:candidates.length,reuseGroups:reuse.length};
  return {schema:"opensha-hero-matrix-report/1",roster:{ref:snapshot.roster.ref,sha256:digest(Buffer.from(snapshot.roster.content))},handoff:{ref:snapshot.handoff.ref,sha256:digest(Buffer.from(snapshot.handoff.content))},
    sources:snapshot.sources.map(s=>({pr:s.pr,head:s.head,base:s.base,kind:s.kind,ci:s.ci,records:s.records.length})),gateState,summary,rows,queue,blocked,reuse,
    IConsumption:candidates.map(r=>({versionKey:r.versionKey,source:r.source,modules:uniq(r.skills.map(s=>s.module).filter(text)),dependencies:r.dependencies,identity:r.identity.eligibility,needs:r.next})),
    I2Consumption:produced.filter(r=>coherent(r)&&r.claim.startsWith("claimed-")&&!r.issues.length&&r.independent==="module-test-ci-green"&&r.next.includes("I2-consume-ranked-module")).map(r=>({versionKey:r.versionKey,source:r.source,season:r.ranked.season,dependencies:r.dependencies,needs:r.next}))};
}
function fromGit(root,manifest){
  const git=(a,encoding="utf8")=>execFileSync("git",["-C",root,...a],{encoding,windowsHide:true,maxBuffer:32*1024*1024});
  const file=(ref,path)=>{need(full(ref)&&pathOk(path),"unsafe snapshot reference");const content=git(["cat-file","blob",ref+":"+path]);const blob=git(["rev-parse",ref+":"+path]).trim();return {path,blob,content};};
  const ledger=key=>({...manifest[key],...file(manifest[key].ref,manifest[key].path)});
  const sources=manifest.sources.map(s=>{
    need(full(s.head)&&full(s.base),"unpinned PR");
    const paths=git(["diff","--name-only","--diff-filter=ACMRT","-z",s.base,s.head]).split("\0").filter(Boolean);
    return {...s,records:paths.filter(p=>recordPattern.test(p)).map(p=>file(s.head,p)),
      files:s.kind==="production"?paths.filter(p=>/^(engine\/abilities\/|tests\/).*\.ts$/.test(p)).map(p=>file(s.head,p)):[],assets:paths.filter(p=>/^(art\/voice\/hero\/|art\/heroes\/|style-review\/masters\/portraits\/)/.test(p)).map(path=>({path,blob:git(["rev-parse",s.head+":"+path]).trim()}))};
  });
  return {schema:"opensha-hero-matrix-snapshot/1",roster:ledger("roster"),handoff:ledger("handoff"),sources};
}
export function main(args){
  const {values:v}=parseArgs({args,options:{snapshot:{type:"string"},manifest:{type:"string"},root:{type:"string"},gate:{type:"string"},"gate-sha":{type:"string"},"gate-candidate":{type:"string"},help:{type:"boolean"}},strict:true});
  if(v.help){console.log("node tools/hero-matrix/index.mjs --snapshot PINNED.json OR --manifest PR_REFS.json --root GIT_CHECKOUT [--gate QA_REPORT.json --gate-sha SHA256 --gate-candidate SHA]");return;}
  need(!!v.snapshot!==!!v.manifest,"choose snapshot or manifest");if(v.manifest)need(text(v.root),"need local git checkout");
  need(Boolean(v.gate)===Boolean(v["gate-sha"])&&Boolean(v.gate)===Boolean(v["gate-candidate"]),"gate report requires separate digest and candidate");
  const json=p=>JSON.parse(readFileSync(p,"utf8"));
  const snapshot=v.snapshot?json(v.snapshot):fromGit(v.root,json(v.manifest));
  const report=matrix(snapshot,{gateReport:v.gate?readFileSync(v.gate,"utf8"):null,gateDigest:v["gate-sha"],gateCandidate:v["gate-candidate"]});
  console.log(JSON.stringify(report,null,2));
}
if(import.meta.main){try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}}
