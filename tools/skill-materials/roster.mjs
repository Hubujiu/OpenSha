import {heroCatalog} from '../../content/hero-catalog.ts';
import {retainedSkills} from '../../content/skill-kinds.ts';
import {legacyAssignments,auditAssignments,auditModes,installedSources} from './versions.mjs';
import {checkClarifications} from './clarifications.mjs';
import {checkCategoryScope,checkRuleContexts} from './category.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const json=name=>JSON.parse(readFileSync(resolve(root,'content/skill-materials',name+'.json'),'utf8'));
const digest=ids=>createHash('sha256').update([...ids].sort((a,b)=>a-b).join(',')).digest('hex');
const revision='edf693c9cc7ee519720523c818842034c5b2596a';
const path='docs/tasks/hero-voices/roster.csv';

// The preserved table is independent evidence of page identity. It contains
// neither a complete rule book nor an authorization to execute a skill.
function rosterSource(){
  const bytes=execFileSync('git',['show',revision+':'+path],{cwd:root});
  const rows=bytes.toString('utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
  assert.equal(rows.shift(),'批次,武将,版本,势力,武将包,版本键,图鉴页,修订号,技能及衍生,工单数,提醒');
  return {bytes,rows:rows.map(row=>{
    assert(!row.includes('"'),'Unexpected quoted field in pinned table');
    const fields=row.split(',');
    assert.equal(fields.length,11);
    return fields;
  })};
}

export function assignmentsFromHistory(generals){
  const {rows}=rosterSource();
  return legacyAssignments(generals,rows,batch=>execFileSync('git',
    ['show',revision+':docs/tasks/hero-voices/batches/'+batch+'.csv'],{cwd:root,encoding:'utf8'}));
}

export function historyReceipt(){
  const {bytes,rows}=rosterSource();
  const versions=new Set(),pages=new Set(),supplement=[];
  for(const fields of rows){
    const key=fields[5],page=Number(/^msgs-(\d+)-/.exec(key)?.[1]);
    assert(Number.isSafeInteger(page)&&page>0&&!versions.has(key));
    versions.add(key);
    pages.add(page);
    if(fields[10]==='分类增补，图鉴列表尚未列出')supplement.push({page,title:fields[1],revision:Number(fields[7])});
  }
  return {revision,path,fileSha256:createHash('sha256').update(bytes).digest('hex'),versions:versions.size,
    pages:pages.size,sortedPageIdsSha256:digest(pages),supplement};
}

export function checkRoster(generals,scope){
  const receipt=scope.legacyRoster;
  const ids=new Set(generals.map(g=>g.source.pageId));
  assert.equal(ids.size,generals.length);
  assert.equal(receipt.pages,ids.size);
  assert.equal(receipt.sortedPageIdsSha256,digest(ids),'Acquired and preserved page sets differ');
  assert.equal(scope.observedPageCounters.generalPages+receipt.supplement.length,ids.size);
  for(const s of receipt.supplement)assert(generals.some(g=>g.source.pageId===s.page&&
    g.source.title===s.title&&g.source.revisionId===s.revision&&g.inclusion==='included'));
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const scope=json('source-scope'),generals=json('generals'),versions=json('legacy-versions');
  const exclusions=json('legacy-exclusions');
  if(process.argv.includes('--history')){
    assert.deepEqual(historyReceipt(),scope.legacyRoster);
    assert.deepEqual(assignmentsFromHistory(generals),{versions,exclusions,receipt:scope.legacyAssignments});
  }
  checkRoster(generals,scope);
  const manifest=json('manifest');
  checkCategoryScope(manifest.inventories,scope);
  for(const [key,value] of Object.entries(scope.source))
    assert.equal(manifest.indexSource[key],key==='url'?new URL(value).href:value,'Unexpected index '+key);
  const snapshot={generals,skills:json('skills'),unlinked:json('unlinked'),manifest};
  checkRuleContexts(snapshot.skills,scope);
  const result=auditAssignments(snapshot,versions,scope);
  result.clarifications=checkClarifications(generals,json('program-reviews').reviewed);
  const {details,...modes}=auditModes(snapshot,versions,exclusions,scope,result);
  result.modes=process.argv.includes('--details')?{...modes,details}:modes;
  const {bindings,...installed}=installedSources(snapshot,heroCatalog,retainedSkills);
  result.installed=process.argv.includes('--details')?{...installed,bindings}:installed;
  if(process.argv.includes('--details'))console.log(JSON.stringify(result,null,2));
  else console.log(JSON.stringify({...result,sourceOnly:result.sourceOnly.length}));
  if(!process.argv.includes('--details'))console.log('Matched the complete set of '+scope.legacyRoster.pages+' general page IDs in the preserved roster.');
}
