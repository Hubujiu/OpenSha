import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join,dirname} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {parseRoster} from "../hero-acceptance/index.mjs";
import {handoffRows} from "../hero-matrix/index.mjs";
export const pins={coord:"09523af7da093e94d98c7906faf096faf236aa09",handoff:"4d5a7f8818a6e0cbc9510f2f4c5373bc1a039a8f",gate:"cf89f7466c3b8e28fa99640d2edabdfc5f427911",dispatcher:"a75f45a15aa17ef1f2d25caf551b1ffe9936a247",rework:"db19e60af40047411d97326def23c0fc7cbc59af"};
const digest=x=>createHash("sha256").update(x).digest("hex");
const readGit=(root,ref,path)=>execFileSync("git",["-C",root,"show",ref+":"+path],{maxBuffer:64*1024*1024});
const rosterPath="docs/tasks/hero-bundles/roster.csv",handoffPath="docs/tasks/hero-portraits/handoff/pending-656.csv";
const occupancyName="tools/hero-dispatch/occupancy-20261227-2311.json";
function args(root,occupancy,simulate=false,options={}){
 const o={root,"coord-ref":pins.coord,"handoff-ref":pins.handoff,"gate-ref":pins.gate,"gate-root":root,occupancy,...options};
 return [...Object.entries(o).flatMap(([k,v])=>["--"+k,String(v)]),"--replay-snapshot",...(simulate?["--simulate"]:[])];
}
function noSend(plan){
 assert.equal(plan.schema,"opensha.dispatch-plan/1");assert.equal(plan.kind,"proposed-only-no-writes-no-sends");assert.equal(plan.occupancy.actualSendAllowed,false);assert.equal(plan.counts.dispatchable,0);assert.equal(plan.counts.formalAcceptance,0);
 assert.ok(plan.selected.every(p=>p.dispatchable===false&&p.formalAcceptance===false&&p.atomic.state==="proposal-only"));
 assert.ok(plan.existingWork.every(p=>p.newClaim===false&&p.send===false));
 assert.ok(plan.integrationReview.every(p=>p.newClaim===false&&p.send===false));
}
function verifyGroup(plan,roster,handoff,snapshot){
 const rmap=new Map(roster.map(r=>[r.version_key,r])),hmap=handoff,groups=new Map();
 for(const r of roster){if(!groups.has(r.unit_key))groups.set(r.unit_key,[]);groups.get(r.unit_key).push(r.version_key);}
 assert.equal(new Set(plan.selected.map(g=>g.unitKey)).size,plan.selected.length);
 const occupied=new Set(snapshot.jobs.flatMap(j=>j.unitKeys)),holds=new Set(snapshot.holds.map(h=>h.versionKey)),candidateKeys=new Set(plan.candidates.map(p=>p.unitKey));
 for(const g of plan.selected){
  assert.ok(candidateKeys.has(g.unitKey)&&!occupied.has(g.unitKey),"selected occupied or unqualified group");
  assert.deepEqual(g.atomic.versionKeys.slice().sort(),groups.get(g.unitKey).slice().sort());
  assert.deepEqual(g.versions.map(v=>v.versionKey).sort(),g.atomic.versionKeys.slice().sort());
  assert.equal(g.versions.filter(v=>v.mode==="identity").length,1);
  assert.ok(g.versions.every(v=>!holds.has(v.versionKey)&&v.formalAcceptance===false&&v.ranked==="unknown-not-authorized"));
  assert.equal(g.changes.length,g.versions.length);
  assert.equal(g.atomic.expectedRosterBlob,plan.refs.roster.blob);assert.equal(g.atomic.expectedHandoffBlob,plan.refs.handoff.blob);
  for(const ch of g.changes){const r=rmap.get(ch.versionKey),h=hmap.get(ch.versionKey),v=g.versions.find(v=>v.versionKey===ch.versionKey);
   assert.deepEqual(ch.roster.expected,r);assert.deepEqual(ch.handoff.expected,h);
   assert.equal(r.claim_state,"transfer-pending");assert.equal(h.claim_state,"transfer-pending");assert.equal(h.release,"待协调复核，未释放");assert.equal(h.portrait_work,"未开画");
   const expectedState=v.mode==="identity"?snapshot.lanes[g.lane].claimState:"claimed-deferred-mode";assert.equal(ch.roster.next.claim_state,expectedState);assert.equal(ch.handoff.next.claim_state,expectedState);
  }
 }
 for(const [lane,cap] of Object.entries(snapshot.lanes)){const chosen=plan.selected.filter(g=>g.lane===lane);assert.ok(chosen.length<=cap.maxGroups);assert.ok(chosen.reduce((n,g)=>n+g.versions.length,0)<=cap.maxVersions);}
}
export function dispatchSmoke(root,temp,invoke){
 const rosterBytes=readGit(root,pins.coord,rosterPath),handoffBytes=readGit(root,pins.handoff,handoffPath),roster=parseRoster(rosterBytes.toString()),handoff=handoffRows(handoffBytes.toString());
 const path=join(root,occupancyName),raw=readFileSync(path),snapshot=JSON.parse(raw);assert.ok(raw.equals(readGit(root,pins.dispatcher,occupancyName)));assert.equal(snapshot.admission,"blocked");assert.ok(snapshot.jobs.some(j=>j.id==="P0-last"&&j.state==="failed"&&j.canSend===false));
 const live=invoke("tools/hero-dispatch/index.mjs",args(root,path),0).json,sim=invoke("tools/hero-dispatch/index.mjs",args(root,path,true),0).json;
 for(const output of [live,sim]){noSend(output);verifyGroup(output,roster,handoff,snapshot);
  assert.equal(output.refs.replaySnapshot,true);assert.equal(output.refs.occupancy.sha256,digest(raw));assert.equal(output.refs.queues.length,3);assert.equal(output.refs.roster.sha256,digest(rosterBytes));assert.equal(output.refs.handoff.sha256,digest(handoffBytes));
  for(const q of output.refs.queues){assert.equal(q.ref,pins.coord);assert.equal(q.sha256,digest(readGit(root,q.ref,q.path)));}
  for(const [k,v] of Object.entries({listed:60,candidates:47,rejected:13,selected:9,selectedVersions:15}))assert.equal(output.counts[k],v);
  assert.equal(output.selected.flatMap(p=>p.versions).filter(v=>v.mode==="deferred").length,6);assert.ok(output.rejected.some(r=>r.unitKey==="msgs-1070"&&r.reasons.includes("independent-source-conflict")));
  assert.ok(output.selected.every(p=>p.lane!=="H4"));
 }
 assert.equal(live.occupancy.simulation,false);assert.equal(sim.occupancy.simulation,true);
 assert.ok(live.selected.every(p=>p.admission==="blocked"));assert.ok(sim.selected.every(p=>p.admission==="simulated-available"));
 assert.deepEqual(live.selected.map(x=>x.claimId),sim.selected.map(x=>x.claimId));
 const negatives=[];
 function modify(name,mutate,expected,simulate=true){const value=structuredClone(snapshot);mutate(value);const p=join(temp,name+".json");writeFileSync(p,JSON.stringify(value));const r=invoke("tools/hero-dispatch/index.mjs",args(root,p,simulate),expected?2:0);if(expected){assert.match(r.stderr,expected);negatives.push({name,status:2});return;}noSend(r.json);negatives.push({name,status:0,result:"no-send"});return r.json;}
 modify("incomplete-occupancy",o=>{o.complete=false},/missing or stale occupancy snapshot/);
 modify("stale-ledger-binding",o=>{o.refs.roster=pins.gate},/missing or stale occupancy snapshot/);
 modify("duplicate-session-id",o=>o.jobs.push(o.jobs[0]),/invalid occupancy job/);
 modify("invalid-permission-field",o=>{o.jobs[0].canSend="true"},/invalid occupancy job/);
 const resumed=modify("interrupted-lane",o=>{const j=o.jobs.find(j=>j.lane==="H1");j.state="blocked";j.canSend=false});assert.ok(resumed.selected.every(p=>p.lane!=="H1"));assert.ok(resumed.existingWork.some(p=>p.lane==="H1"&&p.action==="resolve-existing-blocker-before-resume"));
 const first=sim.selected[0],occupied=modify("already-occupied-proposal",o=>{o.jobs.find(j=>j.lane===first.lane).unitKeys.push(first.unitKey)});assert.ok(!occupied.selected.some(g=>g.unitKey===first.unitKey));assert.ok(occupied.rejected.some(g=>g.unitKey===first.unitKey&&g.reasons.includes("existing-work-or-delivery-path")));
 const forged=modify("simulated-service-available-does-not-send",o=>{o.admission="available";for(const j of o.jobs)j.canSend=true},undefined,false);assert.equal(forged.occupancy.simulation,false);assert.equal(forged.counts.dispatchable,0);
 const badGate=join(temp,"gate");for(const file of ["tools/hero-acceptance/index.mjs","tools/hero-matrix/index.mjs"]){const dst=join(badGate,file);mkdirSync(dirname(dst),{recursive:true});const bytes=readFileSync(join(root,file));writeFileSync(dst,file.includes("hero-acceptance")?Buffer.concat([bytes,Buffer.from("\n")]):bytes);}
 const changed=invoke("tools/hero-dispatch/index.mjs",args(root,path,true,{"gate-root":badGate}),2);assert.match(changed.stderr,/gate parser differs from pinned git/);negatives.push({name:"changed-gate-source",status:2});
 const malformed=invoke("tools/hero-dispatch/index.mjs",args(root,path,true,{"coord-ref":"main"}),2);assert.match(malformed.stderr,/full pinned Git ref required/);negatives.push({name:"nonpinned-coordination-ref",status:2});
 assert.ok(rosterBytes.equals(readGit(root,pins.coord,rosterPath)));assert.ok(handoffBytes.equals(readGit(root,pins.handoff,handoffPath)));
 return {summary:{blockedAdmission:live.counts,simulatedAdmission:sim.counts,actualServiceAdmission:"not-called",actualDispatch:0,claimsWritten:0,queues:live.refs.queues.map(q=>({path:q.path,sha256:q.sha256,blob:q.blob})),sourceRefs:pins},selected:sim.selected,existingWork:sim.existingWork,rejected:sim.rejected,negatives};
}
