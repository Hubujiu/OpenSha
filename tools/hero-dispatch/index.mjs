// Offline, deterministic release/claim proposal. No ledger writes, API calls or task sends.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const full=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const unit=x=>typeof x==='string'&&/^msgs-[1-9]\d*$/.test(x);
const key=x=>typeof x==='string'&&/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(x);
const check=(ok,message)=>{if(!ok)throw Error(message)};
const digest=x=>createHash('sha256').update(x).digest('hex');
const stable=x=>JSON.stringify(x);
const unique=a=>new Set(a).size===a.length;
const same=(a,b)=>a.length===b.length&&unique(a)&&a.every(x=>b.includes(x));
const exact=(a,b,fields)=>fields.every(k=>a[k]===b[k]);
const modeEvidence='verified-public-page-classic-identity-and-footer-revision';
const targetStatus='identity-source-verified-recheck-ledger-before-claim';
const claimPending='transfer-pending',waiting='待协调复核，未释放';
const fields=['unit_key','version_key','hero','version','original_batch','proposed_lane','reference_url','wiki_revision'];
const pathRoster='docs/tasks/hero-bundles/roster.csv';
const pathHandoff='docs/tasks/hero-portraits/handoff/pending-656.csv';
const queuePrefix='docs/tasks/hero-bundles/next-resume/20261228-preflight';
const queuePaths=[queuePrefix+'.json',queuePrefix+'-batch02.json',queuePrefix+'-batch03.json'];
const gatePrefix='tools/hero-qualification/snapshots/20261227-2130/';
const matrixPath='tools/hero-matrix/snapshots/20261227-2035/integration-candidates.json';
const acceptance={
  source:'Exact version, current page and skill IDs/revisions; verify each branch, scope and historical eligibility separately. No current ranked eligibility inferred.',
  rules:['actual legal selection and complete target-mode terminal match','each skill and applicable branch: actual positive, negative, cancel, expired or forbidden action','private information, persistence/reopen, deterministic Lean replay and old-version regression'],
  portrait:['reference identity/edition, layered master and real card position visual comparison','documented modification/distribution rights; independently review actual candidate, not the source image'],
  voice:['original per-skill/branch and lifecycle script, subtitle and licensed recording','same candidate actual public trigger to player start/end, exact address and audio bytes, no hidden identity or replay leak','actual independent listening and silence controls; unavailable audio stays pending'],
  final:['independent reviewer approval tied to candidate, delivery, media and receipt digests','deferred mode is not passed; no representative sample or synthetic playback counts as completed'],
  gate:'tools/hero-acceptance/index.mjs',
};

// The shared gate branch supplies the CSV parser and lower-bound exclusions.
// Inputs are already parsed and pinned by the CLI; pure function enables synthetic counterexamples.
export function plan({rows,handoff,queues,qualification,productionPaths=[],matrix={},occupancy,refs,simulate=false}){
  check(occupancy?.schema==='opensha.dispatch-occupancy/1'&&occupancy.complete===true&&occupancy.refs?.roster===refs.roster.ref&&occupancy.refs?.handoff===refs.handoff.ref&&occupancy.refs?.gate===refs.gate.ref,'missing or stale occupancy snapshot');
  check(['blocked','available','unknown'].includes(occupancy.admission)&&typeof occupancy.capturedAt==='string'&&Number.isFinite(Date.parse(occupancy.capturedAt)),'invalid admission/occupancy timestamp');
  check(occupancy.lanes&&typeof occupancy.lanes==='object'&&Array.isArray(occupancy.jobs)&&Array.isArray(occupancy.holds),'invalid occupancy lanes/jobs/holds');
  const roster=new Map(),groups=new Map();
  for(const r of rows){
    check(unit(r.unit_key)&&key(r.version_key)&&r.version_key.startsWith(r.unit_key+'-')&&!roster.has(r.version_key)&&r.claim_state&&r.proposed_lane&&/^\d+$/.test(r.wiki_revision),'invalid/duplicate roster row: '+r.version_key);
    roster.set(r.version_key,r);if(!groups.has(r.unit_key))groups.set(r.unit_key,[]);groups.get(r.unit_key).push(r);
  }
  const laneConfigs=new Map();
  for(const [lane,cfg] of Object.entries(occupancy.lanes)){
    check(/^H[1-4]$/.test(lane)&&typeof cfg.owner==='string'&&/^[A-Za-z0-9_-]+$/.test(cfg.owner)&&/^claimed-batch-[0-9]{2}[a-z]?$/.test(cfg.claimState)&&Number.isInteger(cfg.maxGroups)&&cfg.maxGroups>=0&&Number.isInteger(cfg.maxVersions)&&cfg.maxVersions>=0,'invalid lane config '+lane);
    check(!rows.some(r=>r.proposed_lane===lane&&r.claim_state===cfg.claimState),'claim batch already exists: '+lane+' '+cfg.claimState);
    laneConfigs.set(lane,cfg);
  }
  const jobIds=new Set(),occupiedUnits=new Set(),busyLanes=new Set(),existing=[];
  for(const j of occupancy.jobs){
    check(typeof j.id==='string'&&!jobIds.has(j.id)&&typeof j.lane==='string'&&['running','paused','blocked','idle','completed','failed','review'].includes(j.state)&&Array.isArray(j.unitKeys)&&unique(j.unitKeys)&&j.unitKeys.every(u=>groups.has(u))&&Array.isArray(j.refs)&&j.refs.every(r=>Number.isInteger(r.pr)&&full(r.commit))&&typeof j.canSend==='boolean','invalid occupancy job: '+j.id);
    jobIds.add(j.id);for(const u of j.unitKeys)occupiedUnits.add(u);
    if(['running','paused','review','blocked'].includes(j.state)){busyLanes.add(j.blocksLane??j.lane);}
    existing.push({...j,action:['running','review'].includes(j.state)?'continue-or-review-existing':j.state==='idle'||j.state==='completed'?'retain-and-consume-existing-evidence':'resolve-existing-blocker-before-resume',newClaim:false,send:false});
  }
  const holds=new Map();
  for(const h of occupancy.holds){check(key(h.versionKey)&&roster.has(h.versionKey)&&!holds.has(h.versionKey)&&typeof h.reason==='string'&&h.reason.length>0&&typeof h.evidence==='string'&&h.evidence.length>0,'invalid independent hold');holds.set(h.versionKey,h)}
  // A production path blocks new work even when the snapshot is older, never proves completion.
  for(const p of productionPaths){check(Number.isInteger(p.pr)&&full(p.head)&&full(p.after)&&Array.isArray(p.files),'invalid gate production path');for(const path of p.files){const m=path.match(/^docs\/tasks\/hero-bundles\/deliveries\/(msgs-[1-9]\d*)\.json$/);check(m,'invalid delivery path');occupiedUnits.add(m[1]);}}
  const qby=new Map();
  for(const q of qualification){check(key(q.versionKey)&&!qby.has(q.versionKey),'duplicate qualification row');qby.set(q.versionKey,q)}
  const queueIds=new Map(),listed=[];
  for(const {path,data} of queues){
    check(data?.schema==='opensha-resume-queue/1'&&data.kind==='preflight-only-no-claims'&&data.lanes&&typeof data.lanes==='object','invalid preflight queue '+path);
    for(const lane of Object.keys(data.lanes).sort()){
      check(/^H[1-4]$/.test(lane)&&Array.isArray(data.lanes[lane]),'invalid preflight lane');
      for(const items of data.lanes[lane]){
        check(Array.isArray(items)&&items.length>0&&items.every(v=>unit(v.unitKey)&&key(v.versionKey)&&v.unitKey===items[0].unitKey),'invalid preflight page group');
        const id=items[0].unitKey;queueIds.set(id,(queueIds.get(id)??0)+1);listed.push({id,lane,items,path,batch:data.batch??1,ordinal:listed.length,sourceQualification:data.sourceQualification});
      }
    }
  }
  const candidates=[],rejected=[],selected=[],deferred=[],used=new Map(),acceptedUnits=new Set();
  const sorted=listed.sort((a,b)=>a.batch-b.batch||(a.lane<b.lane?-1:a.lane>b.lane?1:0)||a.ordinal-b.ordinal);
  for(const x of sorted){
    const {id,lane,items,path,batch}=x,vs=groups.get(id),reasons=new Set(),checks=[];
    const reject=(code,detail)=>{reasons.add(code);if(detail)checks.push({code,...detail})};
    if(queueIds.get(id)!==1)reject('duplicate-preflight-group');
    if(!vs||!same(items.map(v=>v.versionKey),vs.map(r=>r.version_key)))reject('incomplete-or-unknown-page-group');
    if(occupiedUnits.has(id))reject('existing-work-or-delivery-path');
    if(!vs){rejected.push({unitKey:id,lane,path,batch,reasons:[...reasons],checks});continue}
    if(vs.some(r=>r.proposed_lane!==lane))reject('lane-mismatch');
    if(vs.some(r=>r.claim_state!==claimPending))reject('already-claimed-or-protected');
    if(vs.some(r=>r.special_review!=='normal'))reject('special-review');
    const versions=[];
    for(const v of items){
      const r=roster.get(v.versionKey);if(!r){reject('unknown-version',{versionKey:v.versionKey});continue}
      const h=handoff.get(r.version_key),observed=qby.get(r.version_key),hold=holds.get(r.version_key);
      if(hold)reject('independent-source-conflict',{versionKey:r.version_key,reason:hold.reason,evidence:hold.evidence});
      if(r.unit_key!==id||v.name!==r.hero||v.version!==r.version||v.wikiRevision!==r.wiki_revision||(v.source!==undefined&&v.source!==r.reference_url)||(v.originalBatch!==undefined&&v.originalBatch!==r.original_batch)||v.claimState!==claimPending)reject('stale-or-mismatched-preflight',{versionKey:r.version_key});
      if(!h||!exact(h,r,fields)||h.claim_state!==claimPending||h.release!==waiting||h.portrait_work!=='未开画'||h.reference_state!=='文件已核'||!hash(h.source_sha256))reject('handoff-not-unstarted-unreleased-exact',{versionKey:r.version_key});
      const classic=r.version==='经典'&&r.version_key===id+'-classic';
      const mate=(r.version==='国战'&&r.version_key===id+'-guozhan')||(/^巅峰[23]?$/.test(r.version)&&r.version_key===id+'-peak'+r.version.slice(2));
      if(classic){
        if(v.targetModeStatus!==targetStatus||v.identityModeEvidence!==modeEvidence||v.source!==r.reference_url||!Array.isArray(v.skillIds)||v.skillIds.length===0||!unique(v.skillIds)||!v.skillIds.every(s=>/^sk-[1-9]\d*$/.test(s)))reject('unknown-or-restricted-target-mode',{versionKey:r.version_key});
        if(v.verifiedWikiRevision!==undefined&&v.verifiedWikiRevision!==r.wiki_revision)reject('observed-revision-conflict',{versionKey:r.version_key});
        // Batch02 explicitly attests footer checking but lacks per-row observed revision. It remains a prospect only.
        if(v.verifiedWikiRevision===undefined&&!(batch===2&&Number.isInteger(x.sourceQualification?.pageFooterRevisionChecked)&&x.sourceQualification.pageFooterRevisionChecked>0&&v.identityModeEvidence===modeEvidence))reject('missing-explicit-source-revision',{versionKey:r.version_key});
        if(observed&&observed.identity?.status!=='unknown'&&(observed.source?.url!==r.reference_url||observed.source?.revision!==r.wiki_revision))reject('qualification-source-mismatch',{versionKey:r.version_key});
        if(observed&&observed.source?.url===r.reference_url&&observed.source?.revision===r.wiki_revision&&['restricted-at-source','unknown-stale-or-mismatched'].includes(observed.identity?.status))reject('qualification-conflict',{versionKey:r.version_key,status:observed.identity.status});
        versions.push({versionKey:r.version_key,edition:r.version,revision:r.wiki_revision,source:r.reference_url,mode:'identity',eligibility:'source-indicated-classic-runtime-pending',ranked:'unknown-not-authorized',currentRank:'unknown',skillIds:v.skillIds??[],skillIdEvidence:v.skillIdEvidence??'unknown',observedRevision:v.verifiedWikiRevision??null,sourceRecheckRequired:true,formalAcceptance:false,notes:v.acceptanceNotes??v.notes??null,acceptance});
      }else if(mate&&v.targetModeStatus==='defer-current-mode-if-group-claimed'){
        versions.push({versionKey:r.version_key,edition:r.version,revision:r.wiki_revision,source:r.reference_url,mode:'deferred',eligibility:'non-target-companion-not-completed',ranked:'unknown-not-authorized',currentRank:'unknown',formalAcceptance:false,reason:'Keep complete page ownership; current target is classic identity/ranked only.'});
      }else reject('unsupported-or-undeclared-companion',{versionKey:r.version_key});
    }
    if(versions.filter(v=>v.mode==='identity').length!==1)reject('requires-exactly-one-target-classic');
    if(reasons.size){rejected.push({unitKey:id,lane,path,batch,reasons:[...reasons],checks});continue}
    const c={unitKey:id,lane,path,batch,versions,formalAcceptance:false};candidates.push(c);
    const cfg=laneConfigs.get(lane),count=used.get(lane)??{groups:0,versions:0};
    let reason;
    if(!cfg)reason='lane-not-configured';else if(busyLanes.has(lane))reason='existing-active-work-first';else if(count.groups>=cfg.maxGroups||count.versions+versions.length>cfg.maxVersions)reason='lane-capacity';
    if(reason){deferred.push({...c,reason});continue}
    check(!acceptedUnits.has(id),'duplicate selected group');acceptedUnits.add(id);used.set(lane,{groups:count.groups+1,versions:count.versions+versions.length});
    const claimId=digest(stable([refs.roster,refs.handoff,lane,cfg.claimState,id,versions.map(v=>[v.versionKey,v.revision])])).slice(0,24);
    selected.push({...c,claimId,owner:cfg.owner,atomic:{state:'proposal-only',versionKeys:versions.map(v=>v.versionKey),expectedRosterBlob:refs.roster.blob??null,expectedHandoffBlob:refs.handoff.blob??null},action:'propose-atomic-release-and-claim',dispatchable:false,admission:simulate?'simulated-available':occupancy.admission,
      blockers:['fresh source revision/mode check per target','fresh roster/handoff and occupancy compare-and-swap','coordinator confirms release and whole-page claim','actual normal task admission and verified owner'],
      changes:versions.map(v=>{const r=roster.get(v.versionKey),h=handoff.get(v.versionKey),next=v.mode==='deferred'?'claimed-deferred-mode':cfg.claimState;return {versionKey:v.versionKey,roster:{expected:r,next:{claim_state:next,proposed_lane:lane}},handoff:{expected:h,next:{claim_state:next,proposed_lane:lane,release:'协调确认后 '+cfg.owner+' / '+cfg.claimState+' 整页认领（计划 '+claimId+'）'}}}})});
  }
  // Existing integration signal is never a fresh task. A consumer must compare current I/I2 head before acting.
  const integrationReview=(matrix.IConsumption??[]).concat(matrix.I2Consumption??[]).map(x=>({versionKey:x.versionKey,source:x.source,action:'review-existing-delta-against-latest-shared-head',newClaim:false,send:false}));
  return {schema:'opensha.dispatch-plan/1',kind:'proposed-only-no-writes-no-sends',refs,occupancy:{capturedAt:occupancy.capturedAt,admission:occupancy.admission,simulation:simulate,actualSendAllowed:false},
    counts:{listed:listed.length,candidates:candidates.length,selected:selected.length,selectedVersions:selected.reduce((n,p)=>n+p.versions.length,0),dispatchable:0,deferred:deferred.length,rejected:rejected.length,formalAcceptance:0},
    existingWork:existing,integrationReview,reuseSignals:matrix.reuse??[],candidates,selected,deferred,rejected};
}

function git(root,args){return execFileSync('git',['-C',root,...args],{maxBuffer:12*1024*1024});}
function load(root,ref,path){check(full(ref),'full pinned Git ref required');const bytes=git(root,['show',ref+':'+path]);const blob=git(root,['rev-parse',ref+':'+path]).toString().trim();return {ref,path,blob,sha256:digest(bytes),bytes};}
function locator(x){const {bytes,...r}=x;return r;}
function json(x){return JSON.parse(x.bytes.toString('utf8'));}
async function parsers(root,gateRef,gateRoot){
  const files=['tools/hero-acceptance/index.mjs','tools/hero-matrix/index.mjs'];
  for(const path of files){const actual=readFileSync(resolve(gateRoot,path)),pinned=load(root,gateRef,path);check(actual.equals(pinned.bytes),'gate parser differs from pinned git: '+path);}
  const a=await import(pathToFileURL(resolve(gateRoot,files[0])).href),m=await import(pathToFileURL(resolve(gateRoot,files[1])).href);return {parseRoster:a.parseRoster,handoffRows:m.handoffRows};
}
async function main(args){
  const {values:v}=parseArgs({args,options:{root:{type:'string'},'coord-ref':{type:'string'},'handoff-ref':{type:'string'},'gate-ref':{type:'string'},'gate-root':{type:'string'},occupancy:{type:'string'},simulate:{type:'boolean'},'replay-snapshot':{type:'boolean'}}});
  const root=resolve(v.root??'.');check(v.occupancy&&v['gate-root'],'--occupancy and --gate-root required');
  if(!v['replay-snapshot'])for(const [arg,branch] of [['coord-ref','coord/hero-bundles'],['handoff-ref','codex/studio-handoff'],['gate-ref','codex/hero-acceptance-gate']]){
    const tip=git(root,['rev-parse','refs/remotes/origin/'+branch]).toString().trim();check(tip===v[arg],'stale '+arg+' relative to fetched origin lane; refresh or use --replay-snapshot for audit only');
  }
  const roster=load(root,v['coord-ref'],pathRoster),handoff=load(root,v['handoff-ref'],pathHandoff),gate=load(root,v['gate-ref'],gatePrefix+'index.json');
  const manifest=load(root,v['gate-ref'],gatePrefix+'manifest.json'),matrix=load(root,v['gate-ref'],matrixPath),queues=queuePaths.map(path=>load(root,v['coord-ref'],path));
  const gi=json(gate),qualification=new Map(),qualificationFiles=(gi.queueFiles??[]).map(p=>{check(/^queue-[1-4]\.json$/.test(p),'invalid qualification path');return load(root,v['gate-ref'],gatePrefix+p)});
  for(const q of [...(gi.reviewed??[]),...qualificationFiles.flatMap(json)]){
    if(qualification.has(q.versionKey))check(stable(qualification.get(q.versionKey))===stable(q),'conflicting pinned gate rows');qualification.set(q.versionKey,q);}
  const p=await parsers(root,v['gate-ref'],v['gate-root']);
  const raw=readFileSync(v.occupancy),occupancy=JSON.parse(raw);
  const refs={roster:locator(roster),handoff:locator(handoff),gate:locator(gate),manifest:locator(manifest),matrix:locator(matrix),qualificationRows:qualificationFiles.map(locator),queues:queues.map(locator),occupancy:{sha256:digest(raw)},replaySnapshot:v['replay-snapshot']===true};
  console.log(JSON.stringify(plan({rows:p.parseRoster(roster.bytes.toString('utf8')),handoff:p.handoffRows(handoff.bytes.toString('utf8')),queues:queues.map(x=>({path:x.path,data:json(x)})),qualification:[...qualification.values()],productionPaths:json(manifest).productionPaths,matrix:json(matrix),occupancy,refs,simulate:v.simulate===true}),null,2));
}
if(import.meta.main)try{await main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=2;}
