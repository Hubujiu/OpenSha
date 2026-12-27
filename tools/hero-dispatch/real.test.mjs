// Explicit fixed-snapshot smoke test; fails, rather than skips, on missing Git objects/parser files.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'../..');
const occupancy=resolve(here,'occupancy-20261227-2311.json');
const f=JSON.parse(readFileSync(occupancy));
const gateRoot=process.env.OPENSHA_DISPATCH_GATE_ROOT??resolve(root,'.nsh/dispatch-gate');
const cmd=[resolve(here,'index.mjs'),'--root',root,'--coord-ref',f.refs.roster,'--handoff-ref',f.refs.handoff,'--gate-ref',f.refs.gate,'--gate-root',gateRoot,'--occupancy',occupancy,'--replay-snapshot'];
const run=(...args)=>execFileSync(process.execPath,[...cmd,...args],{cwd:root,maxBuffer:12*1024*1024});
const status=()=>execFileSync('git',['-C',root,'status','--porcelain=v1']);
test('real 3 preflight batches + pinned occupancy, actual blocked and simulated recovery: exact safe proposal groups',()=>{
  const before=status(),raw=run(),b=run();assert.ok(raw.equals(b));const p=JSON.parse(raw),s=JSON.parse(run('--simulate'));
  assert.deepEqual(p.counts,{listed:60,candidates:47,selected:9,selectedVersions:15,dispatchable:0,deferred:38,rejected:13,formalAcceptance:0});
  assert.deepEqual(s.counts,p.counts);assert.equal(p.occupancy.admission,'blocked');assert.equal(s.occupancy.admission,'blocked');assert.equal(p.occupancy.simulation,false);assert.equal(s.occupancy.simulation,true);
  const expected=['msgs-3397','msgs-2890','msgs-2584','msgs-236','msgs-1753','msgs-1462','msgs-2224','msgs-1983','msgs-2217'];
  assert.deepEqual(p.selected.map(g=>g.unitKey),expected);assert.deepEqual(s.selected.map(g=>g.unitKey),expected);
  for(const g of p.selected){assert.deepEqual(g.atomic.versionKeys,g.changes.map(c=>c.versionKey));assert.ok(g.changes.every(c=>c.roster.expected.claim_state==='transfer-pending'&&c.handoff.expected.release==='待协调复核，未释放'));assert.equal(g.dispatchable,false);assert.equal(g.admission,'blocked');}
  assert.ok(s.selected.every(g=>!g.dispatchable&&g.admission==='simulated-available'));assert.equal(p.selected.flatMap(g=>g.versions).filter(v=>v.mode==='deferred').length,6);
  assert.ok(p.rejected.find(g=>g.unitKey==='msgs-1070').reasons.includes('independent-source-conflict'));
  assert.ok(p.existingWork.find(j=>j.id==='P0-last').state==='failed'&&!p.existingWork.find(j=>j.id==='P0-last').canSend);
  assert.ok(p.deferred.some(g=>g.lane==='H4'&&g.reason==='existing-active-work-first'));assert.ok(p.integrationReview.length>0&&p.integrationReview.every(x=>!x.newClaim&&!x.send));
  assert.ok(status().equals(before),'planner mutated checkout');
  console.log('fixed actual plan SHA256',createHash('sha256').update(raw).digest('hex'),'simulation SHA256',createHash('sha256').update(run('--simulate')).digest('hex'));
});
