import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {parseArgs} from "node:util";
import {dirname,resolve} from "node:path";
import {parseRoster} from "../hero-acceptance/index.mjs";
import {handoffRows} from "../hero-matrix/index.mjs";

const NOTICE="https://www.sanguosha.cn/pc/news-detail-2438.html";
const IMAGE="https://www.sanguosha.cn/storage/uploads/images/aofdzET6sdBLNR4y2bC3sMQ3ful9w2Ij87qpe4sR.png";
const sha=s=>createHash("sha256").update(s).digest("hex");
const gitBlob=s=>{const b=Buffer.from(s);return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex")};
const full=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const hash=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const unit=s=>typeof s==="string"&&/^msgs-[1-9]\d*$/.test(s);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const exact=(a,b,keys)=>keys.every(k=>a[k]===b[k]);
const label=x=>typeof x==="string"&&x.trim().length>0;
export const normalizedName=s=>s.replace(/[\s·・]/gu,"");
export const nameHash=s=>sha(normalizedName(s));
function source(x,expectedPath){
  assert(full(x?.ref)&&full(x.blob)&&x.path===expectedPath&&typeof x.content==="string"&&gitBlob(x.content)===x.blob,"invalid pinned source "+expectedPath);
  return {ref:x.ref,path:x.path,blob:x.blob,sha256:sha(x.content)};
}
function officialIndex(data){
  assert(data?.schema==="opensha.official-s12-name-cells/1"&&data.notice===NOTICE&&data.image===IMAGE&&
    data.season==="2026 S12"&&data.sourceSection==="2v2排位赛将池"&&data.officialTotal===260&&hash(data.observedImageSha256)&&data.cells.length===260,"wrong official pool/source");
  const ids=new Set(),names=new Map();let unresolved=0;
  for(const cell of data.cells){
    const key=JSON.stringify([cell.group,cell.row,cell.col]);
    assert(typeof cell.group==="string"&&Number.isInteger(cell.row)&&cell.row>=1&&Number.isInteger(cell.col)&&cell.col>=1&&cell.col<=8&&!ids.has(key),"invalid/duplicate pool cell");
    ids.add(key);
    if(cell.nameSha256===null){unresolved++;continue}
    assert(hash(cell.nameSha256)&&!names.has(cell.nameSha256),"invalid or duplicate official name");
    names.set(cell.nameSha256,{group:cell.group,row:cell.row,col:cell.col});
  }
  return {names,unresolved};
}
function wikiState(row,observation){
  if(!observation)return {status:"unknown",reason:"no exact version observation"};
  const source={url:observation.referenceUrl,history:observation.historyUrl,revision:observation.latestRevision,revisionUrl:observation.revisionUrl,revisionBody:observation.revisionBody,
    currentDate:observation.currentDate,historyDate:observation.historyDate,observedAt:observation.observedAt};
  const exactRevision=observation.unitKey===row.unit_key&&observation.referenceUrl===row.reference_url&&
    observation.rosterRevision===row.wiki_revision&&observation.latestRevision===row.wiki_revision&&/^\d{4}-\d{2}-\d{2}$/.test(observation.currentDate)&&observation.currentDate===observation.historyDate&&
    observation.historyUrl==="https://wiki.biligame.com/msgs/index.php?action=history&title="+encodeURIComponent(row.hero)&&
    observation.revisionUrl==="https://wiki.biligame.com/msgs/index.php?oldid="+row.wiki_revision+"&title="+encodeURIComponent(row.hero);
  const section=observation.sections?.filter(s=>s.version===row.version)??[];
  if(!exactRevision)return {status:"unknown-stale-or-mismatched",source,reason:"current render, history and exact roster revision not all aligned"};
  if(section.length!==1)return {status:"unknown-version-section",source,reason:"no unique observed edition section"};
  const observed=section[0],labels=observation.labels??[];
  if(observed.access==="explicit-other-mode-only")return {status:"restricted-at-source",source,labels,edition:row.version,reason:observed.restriction??"explicit other-mode-only availability"};
  if(row.version!=="经典"||!row.version_key.endsWith("-classic"))return {status:"unknown-other-edition",source,labels,edition:row.version,reason:"page-level identity label cannot cross edition boundary"};
  if(!labels.includes("身份"))return {status:"unknown-no-identity-label",source,labels,edition:row.version};
  // A global mode label never proves the edition's full playable availability.
  if(observed.access==="non-mode-specific-acquisition")return {status:"source-indicated-classic",source,labels,edition:row.version,reason:"exact current revision + global identity label + classic section; explicit per-edition availability still unverified"};
  return {status:"unknown",source,labels,edition:row.version,reason:"edition availability unreviewed"};
}
function rankRecord(row,records,cell){
  const r=records.get(row.version_key);
  if(!r)return null;
  const d=r.data;
  if(d.versionKey!==row.version_key||d.name!==row.hero||d.version!==row.version||d.page!==row.reference_url||String(d.revision)!==row.wiki_revision||
     row.version!=="经典"||!row.version_key.endsWith("-classic"))return {status:"unknown-record-mismatch",record:r.source};
  const exactS12=(d.eligibility?.changes??[]).some(x=>x.season==="2026 S12"&&x.url===NOTICE&&typeof x.change==="string"&&x.change.startsWith("正式将池 ")&&normalizedName(x.change.slice(5))===normalizedName(row.hero));
  if(exactS12&&cell)return {status:"s12-official-name-and-pinned-local-classic-crosswalk",record:r.source,cell,review:"local explicit mapping; independent review and exact historical client skill revision remain unknown"};
  if(exactS12&&!cell)return {status:"unknown-s12-crosswalk-not-confirmed-in-image",record:r.source};
  return {status:"other-historical-record-only",record:r.source,cell:cell??null,review:"other season cannot imply S12; exact S12 crosswalk not recorded"};
}
function qualifyRank(row,index,records){
  const cell=index.names.get(nameHash(row.hero));
  const prior=rankRecord(row,records,cell);
  if(prior?.status==="s12-official-name-and-pinned-local-classic-crosswalk")return prior;
  if(prior?.status==="unknown-record-mismatch"||prior?.status==="unknown-s12-crosswalk-not-confirmed-in-image")return prior;
  if(row.version!=="经典"||!row.version_key.endsWith("-classic"))return {status:cell?"same-name-other-edition-unverified":"unknown-other-edition",cell:cell??null,record:prior?.record??null};
  if(cell)return {status:"s12-name-candidate-only",cell,record:prior?.record??null,reason:"official image has no version ID/revision; exact version crosswalk required"};
  return {status:"unknown-not-seen",record:prior?.record??null,reason:"no name match in manual transcription; never an exclusion"};
}
const rosterPath="docs/tasks/hero-bundles/roster.csv",handoffPath="docs/tasks/hero-portraits/handoff/pending-656.csv";
export function qualification(snapshot){
  const rosterSource=source(snapshot.roster,rosterPath),handoffSource=source(snapshot.handoff,handoffPath);
  const rows=parseRoster(snapshot.roster.content),handoff=handoffRows(snapshot.handoff.content),byUnit=new Map(),byKey=new Map();
  for(const r of rows){
    assert(unit(r.unit_key)&&r.version_key.startsWith(r.unit_key+"-")&&label(r.version)&&r.claim_state&&r.proposed_lane&&/^\d+$/.test(r.wiki_revision),"invalid roster identity "+r.version_key);
    byKey.set(r.version_key,r);if(!byUnit.has(r.unit_key))byUnit.set(r.unit_key,[]);byUnit.get(r.unit_key).push(r);
  }
  const index=officialIndex(snapshot.official),observations=new Map(),records=new Map(),prod=new Set();
  for(const x of snapshot.wiki??[]){
    assert(unit(x.unitKey)&&byUnit.has(x.unitKey)&&!observations.has(x.unitKey)&&Array.isArray(x.sections)&&Array.isArray(x.labels),"invalid/duplicate page observation");
    observations.set(x.unitKey,x);
  }
  for(const r of snapshot.ranked??[]){
    let d=JSON.parse(r.content);const p="docs/tasks/hero-bundles/ranked/"+d.versionKey+".json";
    const s=source(r,p);
    assert(byKey.has(d.versionKey)&&!records.has(d.versionKey),"unknown/duplicate ranked record");
    records.set(d.versionKey,{data:d,source:s});
  }
  for(const p of snapshot.productionPaths??[]){
    assert(Number.isInteger(p.pr)&&full(p.head)&&full(p.after)&&Array.isArray(p.files),"invalid production path evidence");
    // A path from a moving PR is still enough to avoid recommending the unit; never give it positive eligibility.
    for(const f of p.files){const m=f.match(/^docs\/tasks\/hero-bundles\/deliveries\/(msgs-[1-9]\d*)\.json$/);assert(m,"invalid delivery path");prod.add(m[1])}
  }
  const queueGroups=[],omitted={},omit=k=>omitted[k]=(omitted[k]??0)+1;
  for(const [id,vs] of byUnit){
    if(vs.some(r=>r.claim_state.startsWith("reserved-")||["LEGACY","P0"].includes(r.proposed_lane))){omit("protected-group");continue}
    if(vs.some(r=>r.claim_state!=="transfer-pending")){omit("claimed-or-mixed");continue}
    if(new Set(vs.map(r=>r.proposed_lane)).size!==1){omit("cross-lane");continue}
    if(vs.some(r=>r.special_review!=="normal")){omit("special-review");continue}
    if(prod.has(id)){omit("existing-delivery-path");continue}
    if(vs.some(r=>{const h=handoff.get(r.version_key);return !h||h.claim_state!=="transfer-pending"||h.reference_state!=="文件已核"||h.portrait_work!=="未开画"||!hash(h.source_sha256)||!exact(h,r,["unit_key","version_key","hero","version","original_batch","proposed_lane","reference_url","wiki_revision"])})){omit("handoff-not-confirmed");continue}
    queueGroups.push({unitKey:id,lane:vs[0].proposed_lane,versionKeys:vs.map(r=>r.version_key),action:"review-source-mode-before-claim"});
  }
  const queueKeys=new Set(queueGroups.flatMap(g=>g.versionKeys));
  const results=rows.map(r=>({unitKey:r.unit_key,versionKey:r.version_key,name:r.hero,edition:r.version,lane:r.proposed_lane,claimState:r.claim_state,
    source:{url:r.reference_url,revision:r.wiki_revision},queue:queueKeys.has(r.version_key),identity:wikiState(r,observations.get(r.unit_key)),rankS12:qualifyRank(r,index,records),currentRank:"unknown-not-evaluated",formalAcceptance:false}));
  const count=(rs,k)=>Object.fromEntries([...new Set(rs.map(r=>r[k].status))].sort().map(s=>[s,rs.filter(r=>r[k].status===s).length]));
  const queue=results.filter(r=>r.queue);
  return {schema:"opensha.hero-qualification/1",sources:{roster:rosterSource,handoff:handoffSource,official:{notice:NOTICE,image:IMAGE,season:"2026 S12",observedImageSha256:snapshot.official.observedImageSha256,knownCells:index.names.size,unresolvedCells:index.unresolved},rankedRecords:[...records.values()].map(r=>r.source),productionPaths:snapshot.productionPaths??[]},
    summary:{totalVersions:rows.length,totalPages:byUnit.size,queuePages:queueGroups.length,queueVersions:queue.length,omitted,allIdentity:count(results,"identity"),allS12:count(results,"rankS12"),queueIdentity:count(queue,"identity"),queueS12:count(queue,"rankS12"),formalAcceptance:0},queueGroups,queue,reviewed:results.filter(r=>observations.has(r.unitKey)||records.has(r.versionKey)),rows:results};
}
function fromGit(root,manifest,base){
  const file=x=>{assert(full(x.ref)&&full(x.blob)&&/^docs\/tasks\/(hero-bundles|hero-portraits)\//.test(x.path)&&!x.path.includes(".."),"invalid source locator");return {...x,content:execFileSync("git",["-C",root,"show",x.ref+":"+x.path],{encoding:"utf8",maxBuffer:8*1024*1024})}};
  const json=x=>{assert(typeof x?.path==="string"&&/^[a-z0-9-]+\.json$/.test(x.path)&&hash(x.sha256),"invalid evidence file locator");const bytes=readFileSync(resolve(base,x.path));assert(sha(bytes)===x.sha256,"evidence file digest mismatch: "+x.path);return JSON.parse(bytes.toString("utf8"))};
  return {roster:file(manifest.roster),handoff:file(manifest.handoff),ranked:manifest.ranked.map(file),official:json(manifest.official),wiki:json(manifest.wiki),productionPaths:manifest.productionPaths};
}
function main(args){
  const {values:v}=parseArgs({args,options:{snapshot:{type:"string"},manifest:{type:"string"},root:{type:"string"},compact:{type:"boolean"}}});
  assert(Boolean(v.snapshot)!==Boolean(v.manifest),"choose --snapshot or --manifest");
  const m=v.snapshot??v.manifest,raw=JSON.parse(readFileSync(m,"utf8"));
  const snapshot=v.snapshot?raw:fromGit(v.root??".",raw,dirname(resolve(m)));
  const report=qualification(snapshot);
  if(v.compact)delete report.rows;
  console.log(JSON.stringify(report,null,2));
}
if(import.meta.main){try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=2}}
