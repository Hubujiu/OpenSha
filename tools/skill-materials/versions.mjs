import assert from 'node:assert/strict';
import {fingerprint,unavailable} from './evidence.mjs';

// This index preserves the *identity* of each assignment in the earlier
// roster. None of the voice work, notes or other source content is copied.
export function legacyAssignments(generals,roster,readBatch){
  const byPage=new Map(generals.map(g=>[g.source.pageId,g]));
  const versions=[],files=[],jobs=new Map();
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
    if(owner.inclusion==='excluded')excludedAssignments+=expected.length;
    else{
      assignments+=expected.length;
      versions.push([key,owner.source.revisionId,row[2],expected]);
    }
  }
  assert.equal(jobs.size,0);
  const receipt={batches:files.length,batchesSha256:fingerprint(JSON.stringify(files)),counts,
    assignments,excludedAssignments,versionsSha256:fingerprint(JSON.stringify(versions))};
  return {versions,receipt};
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
