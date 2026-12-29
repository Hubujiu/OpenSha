import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

// categoryinfo counts every page namespace. The paginated query enumerates
// ns=0 only. Preserve both observations, even while the fetch is incomplete.
const categories = new Set(['分类:武将', '分类:技能']);
const positive = n => Number.isSafeInteger(n) && n > 0;
const counter = n => Number.isSafeInteger(n) && n >= 0;
const identity = ({pageId,title}) => [pageId,title];
const sorted = records => records.map(identity).sort(([a],[b])=>a-b);
const digest = records => createHash('sha256').update(JSON.stringify(sorted(records))).digest('hex');

export function checkMember(member) {
  if (!positive(member.pageid) || typeof member.title!=='string' || !member.title.trim() ||
      member.ns!==0 || member.type!=='page') throw Error('Invalid main-namespace category member');
}

function checkMembers(records) {
  const seen=new Map(),titles=new Set();
  for (const {pageId,title} of records) {
    if(!positive(pageId)||typeof title!=='string'||!title.trim()||seen.has(pageId)||titles.has(title))
      throw Error('Duplicate or invalid category member');
    seen.set(pageId,title);
    titles.add(title);
  }
  return seen;
}

function checkCounts({category,categoryPageId,expected,enumerated,complete,issue}) {
  if(!categories.has(category)||!positive(categoryPageId)||!counter(enumerated)||
      !(expected===null||counter(expected))||complete!==(expected===enumerated)||
      issue!==(complete?undefined:'category-count-mismatch-or-missing'))
    throw Error('Invalid category identity or completeness');
}

export function checkFetched(pages,members,category) {
  const ids=checkMembers(members.map(m=>({pageId:m.pageid,title:m.title})));
  for (const page of pages) {
    if(!ids.has(page.pageid)||ids.get(page.pageid)!==page.title||page.ns!==0||
       !page.categories?.some(c=>c.title===category))throw Error('Fetched page does not match category enumeration');
    ids.delete(page.pageid);
  }
  return ids;
}

export function inventoryReceipt(inventory,pages) {
  checkCounts(inventory);
  const {category,categoryPageId,expected,enumerated,complete,issue,members}=inventory;
  if(!Array.isArray(members)||members.length!==enumerated)throw Error('Missing category member list');
  members.forEach(checkMember);
  const pending=checkFetched(pages,members,category);
  return {category,categoryPageId,expected,enumerated,complete,...(issue?{issue}:{}),namespace:0,
    memberSetSha256:digest(members.map(m=>({pageId:m.pageid,title:m.title}))),
    pending:[...pending].map(([pageId,title])=>({pageId,title})).sort((a,b)=>a.pageId-b.pageId)};
}

function validateReceipt(receipt,records,fetched) {
  if(!receipt){
    if(fetched||records.length)throw Error('Missing category inventory');
    return;
  }
  checkCounts(receipt);
  const {pending,namespace,enumerated,memberSetSha256}=receipt;
  if(namespace!==0||!Array.isArray(pending)||fetched!==records.length||enumerated!==records.length+pending.length)
    throw Error('Source count does not match category enumeration');
  for (const [i,row] of pending.entries()) {
    if(Object.keys(row).sort().join(' ')!=='pageId title'||i&&pending[i-1].pageId>=row.pageId)
      throw Error('Invalid pending category page');
  }
  const all=[...records,...pending];
  checkMembers(all);
  if(digest(all)!==memberSetSha256)throw Error('Category member set mismatch');
}

export function verifyInventories(manifest,{generals,skills,unlinked}) {
  const byCategory=new Map(manifest.inventories.map(r=>[r.category,r]));
  if(byCategory.size!==manifest.inventories.length||[...byCategory.keys()].some(c=>!categories.has(c)))
    throw Error('Duplicate or unknown category inventory');
  const gaps=stage=>manifest.issues.filter(i=>i.stage===stage);
  const generalPages=[...generals.map(g=>g.source),...gaps('general-parse')];
  const rules=new Map([...skills,...unlinked].map(r=>[r.source.pageId,r.source]));
  const skillPages=[...rules.values(),...manifest.excludedPages.map(r=>r.source),
    ...manifest.ancillaryPages.map(r=>r.source),...gaps('skill-parse')];
  validateReceipt(byCategory.get('分类:武将'),generalPages,manifest.counts.generalPagesFetched);
  validateReceipt(byCategory.get('分类:技能'),skillPages,manifest.counts.skillPagesFetched);
}

export function checkSupplement(inventory,receipt,audit,owners){
  assert(receipt&&createHash('sha256').update(JSON.stringify(receipt)).digest('hex')==='1d71b4183a22d42df66c43c317144d941ed95f45ac84e09b241d2a714490c670',
    'Supplemental category or missing-page evidence changed');
  const {category,members}=receipt;
  assert.equal(category.pageId,inventory.categoryPageId);
  assert.equal(category.title,inventory.category);
  assert.equal(category.counts.pages,inventory.expected);
  assert.equal(category.counts.pages,inventory.enumerated+members.length);
  assert.equal(new Set(members.map(m=>m.pageid)).size,members.length);
  assert(members.every(m=>m.ns===10&&m.type==='page'&&m.title.startsWith('模板:')));
  assert(audit&&createHash('sha256').update(JSON.stringify(audit)).digest('hex')===
    'de9bac21b9477f37659116f16980775a7ee4881b72d87a0a794c3e1d161931e6',
    'Supplemental namespace, revision or public log evidence changed');
  assert(audit.namespaces.includes(10)&&audit.namespaces.every(n=>n>0&&n!==6&&n!==14));
  const templates=audit.pages.filter(p=>p.namespace===10);
  assert.deepEqual(templates.map(p=>[p.id,p.title]),members.map(m=>[m.pageid,m.title]));
  assert.equal(inventory.expected,inventory.enumerated+templates.length);
  const rule=audit.pages.find(p=>p.id===receipt.unavailable.pageId);
  assert.equal(rule.revision,receipt.unavailable.revisionId);
  assert.equal(rule.parent,0);
  assert(receipt.missingTitles.every(t=>audit.missingTitles.includes(t)));
  assert.deepEqual(audit.publicLog.map(l=>[l.title,l.action]),[['起许劭','delete'],['起许劭','create']]);
  assert(owners&&createHash('sha256').update(JSON.stringify(owners)).digest('hex')===
    'afcf5ad0859a72feaab702d45db13a81d227a6339a49b4409c806f33b5242ffe',
    'Supplemental owner, rule or search evidence changed');
  assert.deepEqual(owners.probes.map(p=>[p.id,p.title]),audit.searchHits);
  assert.deepEqual(owners.probes.filter(p=>p.mentionsName).map(p=>p.id),[rule.id]);
  assert.deepEqual(new Set(owners.rules.map(r=>r.owner)),new Set(owners.missingTitles));
  const deleted=[...audit.publicLog,...owners.publicLog].filter(l=>l.action==='delete');
  assert.deepEqual(new Set(deleted.map(l=>l.title)),new Set(owners.missingTitles));
}

// Reuse the same enumerated identities as collection advances. A different
// snapshot must be explicitly reviewed before changing this independent pin.
export function checkCategoryScope(inventories,scope) {
  const observed=inventories.map(({category,categoryPageId,expected,enumerated,namespace,memberSetSha256})=>
    ({category,categoryPageId,expected,enumerated,namespace,memberSetSha256}));
  if(!isDeepStrictEqual(observed,scope.categoryReceipts))throw Error('Observed category scope changed');
  const skill=observed.find(i=>i.category==='分类:技能');
  if(scope.categorySupplement||skill&&skill.expected!==skill.enumerated)
    checkSupplement(skill,scope.categorySupplement,scope.namespaceAudit,scope.ownerAudit);
}
