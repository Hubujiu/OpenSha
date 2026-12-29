import assert from 'node:assert/strict';
import {fingerprint,unavailable} from './evidence.mjs';

// This index preserves the *identity* of each assignment in the earlier
// roster. None of the voice work, notes or other source content is copied.
export function legacyAssignments(generals,roster,readBatch){
  const byPage=new Map(generals.map(g=>[g.source.pageId,g]));
  const versions=[],exclusions=[],files=[],jobs=new Map();
  const counts={included:0,reference:0,excluded:0};
  const header='批次,武将,版本,事件,技能,负责人,进度,交付链接,授权依据,验收,工单键,图鉴字段,触发与限制,来源页,版本键,录音目录';
  for(const batch of [...new Set(roster.map(r=>r[0]))].sort()){
    assert.match(batch,/^[A-Z][0-9]{2}$/);
    const content=readBatch(batch);
    const lines=content.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
    assert.equal(lines.shift(),header);
    files.push([batch,fingerprint(content)]);
    for(const line of lines){
      assert(!line.includes('"'),'Unexpected quoted batch field');
      const fields=line.split(',');
      assert.equal(fields.length,16);
      assert.equal(fields[0],batch);
      const key=fields[14];
      if(!jobs.has(key))jobs.set(key,[]);
      jobs.get(key).push(fields);
    }
  }
  let assignments=0,excludedAssignments=0;
  for(const row of roster){
    const key=row[5],page=Number(/^msgs-(\d+)-/.exec(key)?.[1]),owner=byPage.get(page);
    assert(owner&&Object.hasOwn(counts,owner.inclusion),'Unknown historical owner');
    assert.equal(owner.name,row[1]);
    assert.equal(owner.source.revisionId,Number(row[7]));
    const entries=jobs.get(key);
    assert.equal(entries?.length,Number(row[9]));
    jobs.delete(key);
    const expected=[],labels=[];
    for(const task of entries){
      assert.equal(task[0],row[0]);assert.equal(task[1],owner.name);assert.equal(task[2],row[2]);
      const event=task[3],name=task[4];
      if(!name){
        assert(['出场','阵亡','胜利'].includes(event));
        continue;
      }
      const id=Number(/-sk-(\d+)$/.exec(task[10])?.[1]);
      assert(Number.isSafeInteger(id)&&id>0&&task[10]===key+'-sk-'+id);
      assert(['技能','衍生技','技能待核'].includes(event));
      labels.push(name+(event==='衍生技'?'（衍生）':event==='技能待核'?'（类型待核）':''));
      expected.push([id,name,event]);
    }
    assert.equal(labels.join('、')||'待核',row[8]);
    counts[owner.inclusion]++;
    if(owner.inclusion==='excluded'){
      excludedAssignments+=expected.length;
      exclusions.push([key,owner.source.revisionId,row[2],expected.map(([id])=>id)]);
    }else{
      assignments+=expected.length;
      versions.push([key,owner.source.revisionId,row[2],expected]);
    }
  }
  assert.equal(jobs.size,0);
  const receipt={batches:files.length,batchesSha256:fingerprint(JSON.stringify(files)),counts,
    assignments,excludedAssignments,versionsSha256:fingerprint(JSON.stringify(versions)),
    exclusionsSha256:fingerprint(JSON.stringify(exclusions))};
  return {versions,exclusions,receipt};
}

const versionKey=(owner,mode,page)=>JSON.stringify([owner,mode,page]);
function legacyMode(skill){
  if(skill.version!=='巅峰1')return skill.version;
  assert(skill.source.pageId===2420&&skill.source.revisionId===43324&&skill.generalSource.pageId===2418&&
    skill.repair==='number-first-peak'&&skill.name==='尽瘁'&&skill.ruleFingerprint===
    'f56a3cb280f94966db21996e40352f960d13129e2fc3d455d0068fdff93df36a','Unverified numbered peak');
  return '巅峰';
}

// A voice assignment can name a recording rather than a rule, or explicitly
// say the version was not established. Keep these outcomes separate. Also
// count current wiki rules the older list never requested.
export function auditAssignments({generals,skills,manifest},versions,scope){
  const pin=scope.legacyAssignments;
  assert.equal(fingerprint(JSON.stringify(versions)),pin.versionsSha256,'Historical version index mismatch');
  const owners=new Map(generals.map(g=>[g.source.pageId,g]));
  const pending=new Set(manifest.inventories.find(i=>i.category==='分类:技能').pending.map(p=>p.pageId));
  assert(!skills.some(s=>pending.has(s.source.pageId)),'Pending page already supplied a rule');
  const current=new Map();
  for(const skill of skills.filter(s=>!s.historical&&s.ownerType!=='linked')){
    const id=versionKey(skill.generalSource.pageId,legacyMode(skill),skill.source.pageId);
    assert(!current.has(id),'Duplicate current rule');
    current.set(id,skill);
  }
  const voice=new Map(manifest.ancillaryPages.filter(p=>p.kind==='event-voice').map(p=>[p.source.pageId,p]));
  const seen=new Set(),modes=new Set();
  const counts={included:0,reference:0};
  const result={versions:versions.length,assignments:0,matched:0,pending:0,recordings:0,historyOnly:0,
    unresolvedVersions:[],unavailable:[],sourceOnly:[]};
  for(const [key,revision,mode,slots] of versions){
    const ownerId=Number(/^msgs-(\d+)-/.exec(key)?.[1]),owner=owners.get(ownerId);
    assert(owner&&owner.source.revisionId===revision&&Object.hasOwn(counts,owner.inclusion),'Version owner changed');
    const pair=versionKey(ownerId,mode,null);
    assert(!modes.has(pair),'Repeated owner + mode');
    modes.add(pair);seen.add(ownerId);counts[owner.inclusion]++;
    if(!slots.length)result.unresolvedVersions.push(key);
    for(const [page,name,type] of slots){
      result.assignments++;
      if(pending.has(page)){result.pending++;continue;}
      const event=voice.get(page);
      if(event){
        assert(event.generalId===owner.id&&event.version===mode&&event.source.title===name+'/'+owner.name,
          'Wrong event reference');
        voice.delete(page);result.recordings++;continue;
      }
      if(type==='技能待核'){
        const historical=skills.filter(s=>s.source.pageId===page);
        const [s]=historical;
        assert(historical.length===1&&page===2830&&s.source.revisionId===10946&&s.generalId===owner.id&&
          s.version===mode&&s.name===name&&s.historical==='测试服版本'&&s.ruleFingerprint===
          '1c208277793ed7c86afee6cbd60357bd9772a1a0a706bbefd759e29d13dd4a93','Unverified historical-only rule');
        result.historyOnly++;
        continue;
      }
      const id=versionKey(ownerId,mode,page),s=current.get(id);
      assert(s&&s.generalId===owner.id&&s.name===name&&s.derived===(type==='衍生技'),
        'Missing or changed assignment '+key+'-sk-'+page);
      current.delete(id);result.matched++;
      if(unavailable(s))result.unavailable.push(s.id);
    }
  }
  assert.equal(voice.size,0,'Unmatched event recordings');
  for(const g of generals)assert.equal(seen.has(g.source.pageId),g.inclusion!=='excluded','Historical owner omitted');
  assert.equal(counts.included,pin.counts.included);
  assert.equal(counts.reference,pin.counts.reference);
  assert.equal(versions.length+pin.counts.excluded,scope.legacyRoster.versions);
  assert.equal(result.assignments,pin.assignments);
  assert.equal(result.matched+result.pending+result.recordings+result.historyOnly,result.assignments);
  result.sourceOnly=[...current.values()].map(s=>s.id);
  return result;
}

// An installed key may be an old printed name or a page-qualified ID. Both
// forms must resolve inside the exact owner's current classic rules. This is
// a source audit only. It cannot justify the semantics of the installed DSL.
export function installedSources({generals,skills},catalog,retained){
  const owners=new Map(generals.map(g=>[g.source.pageId,g]));
  const pins=new Map(retained.map(([key,...meta])=>[key,meta]));
  assert.equal(owners.size,generals.length,'Ambiguous owner page');
  assert.equal(pins.size,retained.length,'Ambiguous retained skill');
  const used=new Set(),versions=new Set(),kinds={},bindings=[];
  for(const {versionKey,general} of catalog){
    const match=/^msgs-([1-9]\d*)-classic$/.exec(versionKey);
    assert(match&&!versions.has(versionKey),'Unknown or duplicate installed version '+versionKey);
    versions.add(versionKey);
    const owner=owners.get(Number(match[1]));
    assert(owner&&owner.name===general.name&&owner.inclusion==='included','Incorrect installed owner '+versionKey);
    for(const key of general.skills){
      const prefix=versionKey+'/sk-';
      const page=key.startsWith(prefix)?Number(key.slice(prefix.length)):null;
      if(key.includes('/'))assert(Number.isSafeInteger(page)&&page>0&&key===prefix+page,'Foreign installed key '+key);
      const found=skills.filter(row=>row.generalId===owner.id&&!row.historical&&row.version==='经典'&&
        (page===null?row.name===key:row.source.pageId===page));
      assert.equal(found.length,1,'Expected one current source for '+key);
      const row=found[0];
      assert(!used.has(row.id)&&!row.derived&&!row.ownerType&&!unavailable(row)&&row.generalName===owner.name&&
        row.types.length>0&&row.admission==='material-only','Unusable initial source '+key);
      assert.deepEqual(row.generalSource,owner.source,'Wrong owner revision for '+key);
      used.add(row.id);
      const fixed=row.types.filter(t=>t==='锁定技'||t==='觉醒技');
      assert(fixed.length<=1,'Conflicting retained kinds '+key);
      const {pageId,revisionId}=row.source;
      assert.deepEqual(pins.get(key),fixed.length?[pageId,revisionId,fixed[0]]:undefined,'Stale retained kind '+key);
      pins.delete(key);
      const kind=row.types.join('+');
      kinds[kind]=(kinds[kind]??0)+1;
      bindings.push({versionKey,key,material:row.id,pageId,revisionId,types:row.types,ruleFingerprint:row.ruleFingerprint});
    }
  }
  assert.equal(pins.size,0,'Unknown retained skill');
  return {versions:versions.size,skills:bindings.length,retained:retained.length,kinds,bindings};
}

// Account for all historical mode keys, even the excluded ones. Rows outside
// the older tables are retained separately. Never infer a missing mode from
// another mode of the same owner, or promote a historical row to a current one.
export function auditModes({generals,skills,unlinked,manifest},versions,exclusions,scope,assignments){
  const pin=scope.legacyAssignments;
  assert.equal(fingerprint(JSON.stringify(exclusions)),pin.exclusionsSha256,'Historical exclusion index mismatch');
  assert.equal(exclusions.length,pin.counts.excluded);
  const owners=new Map(generals.map(g=>[g.source.pageId,g]));
  const pending=new Set(manifest.inventories.find(i=>i.category==='分类:技能').pending.map(p=>p.pageId));
  const outside=new Map(manifest.excludedPages.map(p=>[p.source.pageId,p.generalIds]));
  for(const {pageId,generalIds} of manifest.mixedExclusions){
    assert(!outside.has(pageId),'Mixed page cannot be wholly excluded');
    outside.set(pageId,generalIds);
  }
  const discarded=new Set(),excludedOwners=new Set(),rows=[],keys=new Set(),byMode=new Map();
  let excludedMatched=0,excludedPending=0;
  for(const [key,revision,mode,ids] of exclusions){
    const owner=owners.get(Number(/^msgs-(\d+)-/.exec(key)?.[1]));
    assert(owner?.inclusion==='excluded'&&owner.source.revisionId===revision&&!keys.has(key),'Unknown excluded owner');
    keys.add(key);excludedOwners.add(owner.id);
    for(const page of ids){
      const identity=owner.id+'/'+page;
      assert(!discarded.has(identity),'Repeated excluded assignment');
      discarded.add(identity);
      if(pending.has(page)){excludedPending++;continue;}
      assert(outside.get(page)?.includes(owner.id),'Wrong excluded page owner '+page);
      excludedMatched++;
    }
    rows.push({key,revision,mode,inclusion:owner.inclusion,excludedPages:ids});
  }
  for(const g of generals)assert.equal(excludedOwners.has(g.id),g.inclusion==='excluded','Excluded owner omitted');
  for(const [page,ids] of outside)for(const owner of ids)
    assert(discarded.has(owner+'/'+page),'Unaccounted excluded page '+page);
  assert.equal(excludedMatched+excludedPending,pin.excludedAssignments);
  for(const [key,revision,mode,slots] of versions){
    const owner=owners.get(Number(/^msgs-(\d+)-/.exec(key)?.[1]));
    const id=versionKey(owner.source.pageId,mode,null);
    assert(!byMode.has(id)&&!keys.has(key),'Duplicate historical mode '+key);
    keys.add(key);
    const row={key,revision,mode,inclusion:owner.inclusion,assignments:slots.length,
      pending:slots.map(([p])=>p).filter(p=>pending.has(p)),current:[],historical:[]};
    rows.push(row);byMode.set(id,row);
  }
  assert.equal(keys.size,scope.legacyRoster.versions,'Historical mode set incomplete');
  const extraModes=new Map(),linked=[],derived=[],sourceOnly=new Set(assignments.sourceOnly);
  const independent=scope.ownerAudit.rules.flatMap(({page,revision,owner,variants})=>
    variants.map(id=>[page,revision,owner,id]));
  assert.deepEqual(unlinked.map(r=>[r.source.pageId,r.source.revisionId,r.declaredOwner,r.id]),
    independent,'Unlinked assignment differs from the supplemental source');
  const materials=new Set(),missing=[];
  for(const rule of [...skills,...unlinked]){
    assert(!materials.has(rule.id),'Duplicate mode material '+rule.id);
    materials.add(rule.id);
    if(unavailable(rule))missing.push(rule.id);
    if(rule.derived)derived.push(rule.id);
    if(rule.ownerType==='unlinked')continue;
    if(rule.ownerType==='linked'){linked.push(rule.id);continue;}
    const owner=rule.generalSource.pageId,mode=legacyMode(rule),id=versionKey(owner,mode,null);
    if(!byMode.has(id)&&!extraModes.has(id))extraModes.set(id,{owner,mode,current:[],historical:[]});
    const target=byMode.get(id)??extraModes.get(id);
    target[rule.historical?'historical':'current'].push(rule.id);
  }
  const modes=[...byMode.values()],all=[...modes,...extraModes.values()];
  const retained=all.flatMap(v=>[...v.current,...v.historical]);
  assert.equal(retained.length+linked.length+unlinked.length,materials.size);
  assert.equal(materials.size,manifest.counts.totalVariants);
  assert.equal(all.flatMap(r=>r.current).length,assignments.matched+sourceOnly.size);
  assert.equal(modes.flatMap(r=>r.pending).length,assignments.pending);
  for(const id of sourceOnly)assert(materials.has(id),'Missing supplementary rule');
  const empty=modes.filter(r=>!r.current.length&&!r.pending.length);
  const details={rows,extraModes:[...extraModes.values()],derived,linked,unlinked:unlinked.map(r=>r.id)};
  return {total:keys.size,excluded:exclusions.length,excludedMatched,excludedPending,
    mixedExclusionPages:manifest.mixedExclusions.length,retained:modes.length,
    withCurrent:modes.filter(r=>r.current.length).length,
    withoutCurrent:empty.map(r=>r.key),historicalOnly:empty.filter(r=>r.historical.length).map(r=>r.key),
    extraModes:extraModes.size,derived:derived.length,unlistedDerived:derived.filter(id=>sourceOnly.has(id)).length,
    linked:linked.length,unlinked:unlinked.length,unavailable:missing,details};
}
