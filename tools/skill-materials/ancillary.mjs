import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {sourceFor,templates,wikiText} from './parse.mjs';

// These are documented recordings for game events, with no skill rule.
// Use exact source revisions and shapes. A new or edited page must receive
// its own review, even if the title is the same.
const reviewed=new Map([
  [17323,[43263,'击杀/君刘备']],[17336,[43268,'击杀/君曹操']],
  [17345,[43265,'击杀/君孙权']],[17388,[43270,'击杀/君袁绍']],
  [17511,[43267,'击杀/君曹丕']],[17514,[43264,'击杀/君刘禅']],
  [17517,[43269,'击杀/君董卓']],[17526,[43266,'击杀/君孙策']],
  [17328,[40609,'亮将/君曹操']],[17361,[40610,'亮将/君刘备']],
  [17375,[40611,'亮将/君孙权']],[17387,[40612,'亮将/君袁绍']],
  [17499,[40613,'亮将/君曹丕']],[17504,[40614,'亮将/君刘禅']],
  [17505,[40615,'亮将/君孙策']],[17508,[40618,'亮将/君董卓']],
  [1279,[28490,'技能图鉴']],
]);
function reviewedKind(source){
  const row=reviewed.get(source.pageId);
  if(!row||row[0]!==source.revisionId||row[1]!==source.title)return;
  return source.pageId===1279?'index':'event-voice';
}
export function ancillaryPage(page,byName){
  const source=sourceFor(page),kind=reviewedKind(source);
  if(!kind)return;
  const raw=wikiText(page);
  if(kind==='index'){
    if(raw.includes('{{技能/武将')||!raw.includes('{{#ask:[[分类:技能]]')||
      createHash('sha256').update(raw).digest('hex')!=='b0c43cfd187cd91ee221c7b032e64ef53d695416db88921be5f761b9dbd9a89e')
      throw Error('Changed skill index');
    return {kind,source};
  }
  const entries=templates(raw).filter(x=>x.name==='技能/武将');
  const [name,owner]=source.title.split('/'),g=byName.get(owner),a=entries[0]?.args;
  if(entries.length!==1||!g||g.inclusion!=='included'||g.name!==owner||a['技能名']!==name||
    a['所属武将']!==owner||a['技能版本']!=='国'||!a['国战技能台词']?.trim()||
    a['技能序号']!==(name==='击杀'?'5':'1')||a['是衍生技']||
    Object.keys(a).some(k=>!['技能序号','技能名','所属武将','是衍生技','技能版本','国战技能台词'].includes(k)))
    throw Error('Changed event voice reference: '+source.title);
  return {kind,source,generalId:g.id,version:'国战'};
}
export function assertSource(source){
  if (!source||typeof source.title!=='string'||!source.title.trim()||!Number.isInteger(source.pageId)||source.pageId<1||
      !Number.isInteger(source.revisionId)||source.revisionId<1||!Number.isFinite(Date.parse(source.revisionTimestamp)))
    throw Error('Missing page revision');
  const expected=sourceFor({pageid:source.pageId,title:source.title,revisions:[{revid:source.revisionId,timestamp:source.revisionTimestamp}]});
  if (Object.keys(source).length!==Object.keys(expected).length||Object.keys(expected).some(k=>source[k]!==expected[k]))
    throw Error('Inconsistent source links');
}
export function validatePages(manifest,skills,generals,unlinkedPages=new Set()){
  const revisions=new Map();
  for(const {source} of skills){
    assertSource(source);
    const prior=revisions.get(source.pageId);
    if(prior&&Object.keys(source).some(k=>prior[k]!==source[k]))throw Error('Mixed skill revisions');
    revisions.set(source.pageId,source);
  }
  // One page can have an excluded current owner and independent retained
  // historical owners. Such a page contributes only once to the inventory.
  const mixed=revisions.get(5229);
  const expected=mixed?[{pageId:5229,revisionId:32252,generalIds:['biligame-msgs:general:15317'],
    sourceSha256:'75b5e8c292312e715574266c49c083e319cc33877827d618f88c6a7eeebc6e54'}]:[];
  if(!isDeepStrictEqual(manifest.mixedExclusions,expected))throw Error('Unverified mixed exclusion');
  if(mixed){
    const excluded=generals.get(expected[0].generalIds[0]);
    const kept=skills.filter(s=>s.source.pageId===5229);
    if(mixed.revisionId!==32252||mixed.title!=='荡魔'||excluded?.inclusion!=='excluded'||
       excluded.source.revisionId!==32244||excluded.name!=='神太史慈（荡魔）'||
       !isDeepStrictEqual(kept.map(s=>s.historical).sort(),['III版','II版','I版'])||
       kept.some(s=>s.generalSource.pageId!==1651||s.generalSource.revisionId!==39823||
        s.version!=='经典'||s.name!=='荡魔'||s.ruleFingerprint!==
        '3b06214c445c2ae82c2bbccd131275c5e148ca1ee90f19af9857f495d752d854'))
      throw Error('Unverified retained history on a mixed exclusion page');
  }
  const ids=new Set(revisions.keys());
  for(const id of unlinkedPages){
    if(ids.has(id))throw Error('Unlinked page has another owner');
    ids.add(id);
  }
  const pages=manifest.ancillaryPages??[];
  if(!Array.isArray(pages)||pages.length!==(manifest.counts.ancillaryPages??0))
    throw Error('Invalid ancillary page count');
  for(const row of pages){
    const {source,kind}=row;
    if(!source||!kind||kind!==reviewedKind(source)||ids.has(source.pageId))throw Error('Unreviewed ancillary page');
    assertSource(source);
    ids.add(source.pageId);
    const keys=Object.keys(row).sort().join(' ');
    if(kind==='index'?keys!=='kind source':keys!=='generalId kind source version'||row.version!=='国战'||
      generals.get(row.generalId)?.inclusion!=='included'||generals.get(row.generalId).name!==source.title.split('/')[1])
      throw Error('Invalid ancillary source');
  }
  const {ruleBearingPages,excludedSkillPages,skillPagesParsed,skillPagesFetched}=manifest.counts;
  if(!Array.isArray(manifest.excludedPages)||manifest.excludedPages.length!==excludedSkillPages||
    ruleBearingPages!==revisions.size)throw Error('Source count mismatch for skill pages');
  for(const {source,generalIds} of manifest.excludedPages){
    assertSource(source);
    if(ids.has(source.pageId)||!Array.isArray(generalIds)||!generalIds.length||
       generalIds.length!==new Set(generalIds).size||generalIds.some(id=>generals.get(id)?.inclusion!=='excluded'))
      throw Error('Invalid excluded page');
    ids.add(source.pageId);
  }
  if(ids.size!==skillPagesParsed)throw Error('Invalid number of parsed skill pages');
  for(const gap of manifest.issues.filter(row=>row.stage==='skill-parse')){
    if(!Number.isInteger(gap.pageId)||gap.pageId<1||ids.has(gap.pageId))throw Error('Invalid skill page gap');
    ids.add(gap.pageId);
  }
  if(ids.size!==skillPagesFetched)throw Error('Source count mismatch for skill pages');
}
