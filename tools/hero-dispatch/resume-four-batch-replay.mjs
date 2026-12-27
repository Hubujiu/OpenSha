// Fixed, read-only four-batch capacity replay. Never live occupancy, admission or claim authority.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {plan} from "./index.mjs";
const root=resolve(process.argv[2]??"."),gateRoot=resolve(process.argv[3]??".nsh/dispatch-gate");
const coord="3f729c23e81e06716ccfa142d0d8fa322b1cf6e1",handoffRef="4d5a7f8818a6e0cbc9510f2f4c5373bc1a039a8f",gateRef="cf89f7466c3b8e28fa99640d2edabdfc5f427911",smoke="caa530cc4bb87a7e5f921ea129097419ac19a85e";
const plannerPath="tools/hero-dispatch/index.mjs",plannerBlob="a95799ab4a89d6e467a594de97e7806b1e3521a3";
const sha=x=>createHash("sha256").update(x).digest("hex");
const git=args=>execFileSync("git",["-C",root,...args],{maxBuffer:12*1024*1024});
function get(ref,path,expected){
 const blob=git(["rev-parse",ref+":"+path]).toString().trim();assert.equal(blob,expected,"exact input blob "+path);
 const bytes=git(["show",ref+":"+path]);return {ref,path,blob,sha256:sha(bytes),bytes};
}
const locator=({bytes,...rest})=>rest;
const json=x=>JSON.parse(x.bytes.toString("utf8"));
const planner=get(smoke,plannerPath,plannerBlob);
assert.ok(readFileSync(resolve(root,plannerPath)).equals(planner.bytes),"strict planner unchanged");
const coordPins=[["docs/tasks/hero-bundles/roster.csv","a4ed38cce30468e971990109c4ba77edb560b1a2"],["docs/tasks/hero-bundles/next-resume/20261228-preflight.json","e05d7d331e4264cb077402bae2913d2016728a22"],["docs/tasks/hero-bundles/next-resume/20261228-preflight-batch02.json","fa6ee66d6c82efbd4811c060d026e6e9a78d64f4"],["docs/tasks/hero-bundles/next-resume/20261228-preflight-batch03.json","3732906a31ae04df8b4970133115d08e2a34ccc1"],["docs/tasks/hero-bundles/next-resume/20261228-preflight-batch04.json","c64e788ef05933a412ce6b00a454a071cf7424b2"]],gatePins=[["tools/hero-qualification/snapshots/20261227-2130/index.json","4ff2ba07e8beef0db9df8ec566ef76cf4e5b9a09"],["tools/hero-qualification/snapshots/20261227-2130/manifest.json","049844cc0ae91b70b09d4cd5a0097f299d5be00e"],["tools/hero-matrix/snapshots/20261227-2035/integration-candidates.json","ee87fc03f1ccd98c9c41fada817f2bcaa8fece6f"],["tools/hero-acceptance/index.mjs","7c49a88fbb61bf0803e60c790b7c38036cc5f22d"],["tools/hero-matrix/index.mjs","74d3063214f389f30b3f731a280343b077418acf"],["tools/hero-qualification/snapshots/20261227-2130/queue-1.json","33123cbfb6bcd73f74194b407aed827359e5def6"],["tools/hero-qualification/snapshots/20261227-2130/queue-2.json","9c5071e2f44596d87210fd7195c080a9b8659d6f"],["tools/hero-qualification/snapshots/20261227-2130/queue-3.json","a72cb3c72a78e2c8887598c39175cf97351fa7fd"],["tools/hero-qualification/snapshots/20261227-2130/queue-4.json","2f19d175b76c12becf04f3f402f3a5a1f8ca26f9"]];
const [roster,...queues]=coordPins.map(([path,blob])=>get(coord,path,blob));
const handoff=get(handoffRef,"docs/tasks/hero-portraits/handoff/pending-656.csv","efee95baf2c6762cab574b629df7f722dd55c620");
const gs=gatePins.map(([path,blob])=>get(gateRef,path,blob));
const [gate,manifest,matrix,acceptanceParser,matrixParser,...qualificationFiles]=gs;
for(const f of [acceptanceParser,matrixParser])assert.ok(readFileSync(resolve(gateRoot,f.path)).equals(f.bytes),"exact parser bytes "+f.path);
const {parseRoster}=await import(pathToFileURL(resolve(gateRoot,acceptanceParser.path)).href);
const {handoffRows}=await import(pathToFileURL(resolve(gateRoot,matrixParser.path)).href);
const rows=parseRoster(roster.bytes.toString("utf8")),hs=handoffRows(handoff.bytes.toString("utf8"));
const q=new Map(),gi=json(gate);
assert.deepEqual(qualificationFiles.map(f=>f.path.split("/").at(-1)),gi.queueFiles);
for(const item of [...(gi.reviewed??[]),...qualificationFiles.flatMap(json)]){
 if(q.has(item.versionKey))assert.deepEqual(q.get(item.versionKey),item,"conflicting qualification rows");
 q.set(item.versionKey,item);
}
const historical=get(smoke,"tools/hero-dispatch/occupancy-20261227-2311.json","43e4e23860046d3a50c6c153a6ec95b0a36f9f86"),snapshot=json(historical);
// The prior occupancy record is NOT live. Only replay it against unchanged exact roster/handoff
// bytes and an expanded pinned queue list, with blocked admission and synthetic capacity configs.
assert.equal(snapshot.admission,"blocked");
assert.equal(snapshot.refs.handoff,handoffRef);assert.equal(snapshot.refs.gate,gateRef);
assert.equal(git(["rev-parse",snapshot.refs.roster+":"+roster.path]).toString().trim(),roster.blob);
const queuesData=queues.map(f=>({path:f.path,data:json(f)}));
const groups=new Map();for(const r of rows){if(!groups.has(r.unit_key))groups.set(r.unit_key,[]);groups.get(r.unit_key).push(r.version_key);}
const pages=queuesData.flatMap(({data,path},batch)=>Object.entries(data.lanes).flatMap(([lane,items])=>items.map(v=>({batch:batch+1,path,lane,id:v[0].unitKey,versions:v}))));
assert.equal(pages.length,84);assert.equal(new Set(pages.map(p=>p.id)).size,84,"no group overlap");
assert.equal(new Set(pages.flatMap(p=>p.versions.map(v=>v.versionKey))).size,pages.reduce((n,p)=>n+p.versions.length,0),"no exact version overlap");
for(const p of pages)assert.deepEqual(p.versions.map(v=>v.versionKey).sort(),groups.get(p.id).slice().sort(),"full page group "+p.id);
const ready=pages.filter(p=>p.versions.some(v=>v.targetModeStatus==="identity-source-verified-recheck-ledger-before-claim"));
assert.equal(ready.length,55);const held=pages.filter(p=>!ready.includes(p));assert.equal(held.length,29);
const refs={roster:locator(roster),handoff:locator(handoff),gate:locator(gate),manifest:locator(manifest),matrix:locator(matrix),qualificationRows:qualificationFiles.map(locator),queues:queues.map(locator),replaySnapshot:true};
function make(cap,simulate,customQueues=queuesData){
 const occupancy=structuredClone(snapshot);
 occupancy.kind="historical-capacity-replay-only-not-live";
 occupancy.refs={roster:coord,handoff:handoffRef,gate:gateRef};
 occupancy.note="Old occupancy bytes, no live recheck. Synthetic capacity. Actual current admission blocked; this record must NEVER be used to send or claim.";
 for(const l of ["H1","H2","H3","H4"]){occupancy.lanes[l].maxGroups=cap;occupancy.lanes[l].maxVersions=cap*2;}
 const input={rows,handoff:hs,queues:customQueues,qualification:[...q.values()],productionPaths:json(manifest).productionPaths,matrix:json(matrix),occupancy,refs:{...refs,occupancy:{sha256:sha(JSON.stringify(occupancy))}},simulate};
 return plan(input);
}
const compact=p=>({
 counts:p.counts,occupancy:p.occupancy,selected:p.selected.map(g=>({lane:g.lane,unitKey:g.unitKey,batch:g.batch,versions:g.versions.map(v=>({versionKey:v.versionKey,mode:v.mode,revision:v.revision})),dispatchable:g.dispatchable,blockers:g.blockers})),
 perLane:Object.fromEntries(["H1","H2","H3","H4"].map(l=>[l,{candidate:p.candidates.filter(c=>c.lane===l).length,selected:p.selected.filter(c=>c.lane===l).length,deferred:p.deferred.filter(c=>c.lane===l).length}])),
 selectedWithSourceRecheck:p.selected.every(g=>g.versions.filter(v=>v.mode==="identity").every(v=>v.sourceRecheckRequired===true)),
 candidates:p.candidates.map(g=>({lane:g.lane,batch:g.batch,unitKey:g.unitKey,versions:g.versions.map(v=>({versionKey:v.versionKey,mode:v.mode,revision:v.revision}))})),
 rejected:p.rejected.map(g=>({lane:g.lane,batch:g.batch,unitKey:g.unitKey,reasons:g.reasons})),deferred:p.deferred.map(g=>({lane:g.lane,batch:g.batch,unitKey:g.unitKey,reason:g.reason}))
});
const checked=[];
for(const cap of [4,3,2]){
 const p=make(cap,true),again=make(cap,true),blocked=make(cap,false);
 assert.deepEqual(p,again,"repeat deterministic");
 assert.equal(p.counts.listed,84);assert.equal(p.counts.candidates,55);assert.equal(p.counts.rejected,29);
 assert.deepEqual(new Set(p.rejected.map(g=>g.unitKey)),new Set(held.map(g=>g.id)),"all holds retained");
 assert.deepEqual(new Set(p.candidates.map(g=>g.unitKey)),new Set(ready.map(g=>g.id)),"no held claim, exact ready");
 assert.equal(p.counts.dispatchable,0);assert.equal(p.counts.formalAcceptance,0);assert.equal(p.occupancy.admission,"blocked");assert.equal(p.occupancy.actualSendAllowed,false);
 assert.equal(blocked.occupancy.admission,"blocked");assert.equal(blocked.occupancy.actualSendAllowed,false);assert.deepEqual(p.counts,blocked.counts);
 assert.deepEqual(p.selected.map(g=>g.unitKey),blocked.selected.map(g=>g.unitKey));
 assert.ok(p.selected.every(g=>!g.dispatchable&&g.formalAcceptance===false&&g.atomic.state==="proposal-only"&&g.atomic.expectedRosterBlob===roster.blob&&g.atomic.expectedHandoffBlob===handoff.blob));
 assert.ok(p.selected.every(g=>g.changes.every(c=>c.roster.expected.claim_state==="transfer-pending"&&c.handoff.expected.release==="待协调复核，未释放")));
 assert.ok(p.selected.every(g=>g.atomic.versionKeys.length===groups.get(g.unitKey).length));
 assert.ok(p.selected.every(g=>g.lane!=="H4")&&p.deferred.some(g=>g.lane==="H4"&&g.reason==="existing-active-work-first"));
 assert.ok(p.selected.length<=cap*3,"cannot fill nonexistent capacity");
 assert.ok(p.existingWork.every(j=>j.newClaim===false&&j.send===false)&&p.integrationReview.every(j=>j.newClaim===false&&j.send===false));
 checked.push({targetGroups:cap*3,...compact(p)});
}
// Real source-backed negative mutations are in-memory only. Must never weaken planner predicates.
const negative=[];
function mutate(label,fn,predicate){const copy=structuredClone(queuesData);fn(copy);const p=make(3,true,copy);assert.ok(predicate(p),label);assert.equal(p.counts.dispatchable,0);negative.push(label);}
mutate("duplicate complete page",q=>q[0].data.lanes.H1.push(structuredClone(q[0].data.lanes.H1[0])),p=>p.rejected.filter(g=>g.unitKey==="msgs-3397").length===2&&p.rejected.filter(g=>g.unitKey==="msgs-3397").every(g=>g.reasons.includes("duplicate-preflight-group")));
mutate("incomplete page loses companion",q=>q[0].data.lanes.H2[0].pop(),p=>p.rejected.some(g=>g.unitKey==="msgs-236"&&g.reasons.includes("incomplete-or-unknown-page-group")));
mutate("revision mismatch",q=>q[0].data.lanes.H1[0][0].wikiRevision="1",p=>p.rejected.some(g=>g.unitKey==="msgs-3397"&&g.reasons.includes("stale-or-mismatched-preflight")));
mutate("Gam forced positive still independently held",q=>{const v=q[1].data.lanes.H1.flat().find(v=>v.versionKey==="msgs-1070-classic");v.targetModeStatus="identity-source-verified-recheck-ledger-before-claim";v.identityModeEvidence="verified-public-page-classic-identity-and-footer-revision";},p=>p.rejected.some(g=>g.unitKey==="msgs-1070"&&g.reasons.includes("independent-source-conflict")));
// Report excludes actionable mutation payload and claim IDs; all actual operations are zero.
console.log(JSON.stringify({schema:"opensha-four-batch-capacity-replay/1",kind:"historical-replay-and-synthetic-capacity-only",actualAdmission:"blocked",actualSendCount:0,actualLedgerWrites:0,formalAcceptance:0,planner:locator(planner),refs,occupancyHistorical:locator(historical),actualLiveOccupancyVerified:false,batches:queues.map((f,i)=>({batch:i+1,path:f.path,blob:f.blob,listed:pages.filter(p=>p.batch===i+1).length,ready:ready.filter(p=>p.batch===i+1).length,held:held.filter(p=>p.batch===i+1).length})),negative,plans:checked,qualification:"Prewarm-source candidates only; historic jobs/holds replayed, no authority. Before any future actual claim obtain fresh source, latest roster/handoff/occupancy, actual task admission and explicit full-page release; then serialize fresh CAS through the durable global guard, with real receipts."},null,2));
