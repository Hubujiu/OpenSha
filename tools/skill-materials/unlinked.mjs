import {isDeepStrictEqual} from 'node:util';
import {list,mechanismRequirements,plain,sourceFor,templates,wikiText} from './parse.mjs';
import {fingerprint} from './evidence.mjs';

// Skill templates name these owners, but neither a general page nor a
// redirect was found. Pin the whole source, then independently verify the
// public current and historical rule fingerprints. Never manufacture a
// general ID or apply this fallback to arbitrary unknown owners.
const reviewed = new Map([
  [13943, {revision:28109, timestamp:'2024-08-03T05:13:39Z', title:'拜印/极略神司马', owner:'极略神司马',
    name:'拜印', ordinal:'2', derived:false, type:'觉醒技',
    raw:'6e5c12880d9a5be7a000330b9bca25927dedb8c3156a17b3e18955628c1bbd0b',
    rules:['ae1c75a2a93cbab2541dd810b027f55df892df446862ece51d7389bf784a561c',
           'ae1c75a2a93cbab2541dd810b027f55df892df446862ece51d7389bf784a561c']}],
  [13944, {revision:27768, timestamp:'2024-07-17T10:22:55Z', title:'忍戒/极略神司马', owner:'极略神司马',
    name:'忍戒', ordinal:'1', derived:false, type:'一般技',
    raw:'c88eb39ca3116cf9fb792ed7c8cccb793a8d9f75249f96d6d23173871389188b',
    rules:['f9777f9eb2f71d8f76548277f09e62dcc431fc3c7c96f6a2bddb47a7420b2b0a']}],
  [13945, {revision:27772, timestamp:'2024-07-17T10:23:23Z', title:'连破/极略神司马', owner:'极略神司马',
    name:'连破', ordinal:'3', derived:false, type:'一般技',
    raw:'0231ffe10555c9024b2178769aea0c2ce1f26d2b7488d3339c3f2fa97f9cc37a',
    rules:['aade4f12f2a87d7ca42162cf769d48d9ecaf8328b1bacd942fcb91f76a17fb0f']}],
  [13946, {revision:28107, timestamp:'2024-08-03T05:12:00Z', title:'极略/极略神司马', owner:'极略神司马',
    name:'极略', ordinal:'4', derived:true, type:'一般技',
    raw:'eecda3df09e6c553e64512a9663915610e279451fddba8db5c166454ed06beb9',
    rules:['6057028a8287241dbc1f9d7317827d982ded5a21e79186415b8b26064f7cfde2',
           'd51a36141159cd61e18a1980a8b5f1bfa67bd29c1470ba66a4732414fbb2238c']}],
  [15529, {revision:33066, timestamp:'2025-09-02T07:31:52Z', title:'盈门', owner:'起许劭',
    name:'盈门', ordinal:'1', derived:false, type:'锁定技',
    raw:'d756c1df73e137ebc5e4e78899125eb5e7b86f52eb23794757e2ecc67b8ca17c',
    rules:['545de1f137bacc9ad0bce9e7f929981e2414d18be93c17a7ee676e455851703a']}],
  [15530, {revision:33067, timestamp:'2025-09-02T07:32:08Z', title:'评鉴', owner:'起许劭',
    name:'评鉴', ordinal:'2', derived:false, type:'一般技',
    raw:'b5b6b00efbc5abe6a36ae563de29e0b27d0ead33da4a69e95a42aff7bb40238f',
    rules:['1ec7696107fc6d185fc746679d30a8f0868cf313a4a46d119829edc57ecfcb60']}],
]);

export const allMaterials = snapshot => [...snapshot.skills,...(snapshot.unlinked ?? [])];

function identity(source,name,declaredOwner,ordinal,derived,types,historical,ruleFingerprint){
  const id='biligame-msgs:unlinked:'+source.pageId+':'+encodeURIComponent('经典')+
    (historical?':history:'+encodeURIComponent(historical):'');
  return {id,source,name,ownerType:'unlinked',declaredOwner,ordinal,derived,types,
    version:'经典',...(historical?{historical}:{}),ruleFingerprint,admission:'material-only'};
}

function checkPage(rows,owners){
  const {pageId}=rows[0].source;
  const entry=reviewed.get(pageId);
  if(!entry||rows.length!==entry.rules.length||owners.has(entry.owner))
    throw Error('Unverified unlinked owner or missing variant: '+pageId);
  const source=sourceFor({pageid:pageId,title:entry.title,revisions:[{revid:entry.revision,timestamp:entry.timestamp}]});
  rows.forEach(({index,requirements,...actual},i)=>{
    const expected=identity(source,entry.name,entry.owner,entry.ordinal,entry.derived,
      [entry.type],i===0?'':'测试服原版',entry.rules[i]);
    if(!isDeepStrictEqual(actual,expected))throw Error('Unverified unlinked variant: '+pageId);
  });
}

export function unlinkedPage(page,owners,observe){
  const entry=reviewed.get(page.pageid);
  if(!entry)return;
  const source=sourceFor(page),raw=wikiText(page);
  if(fingerprint(raw)!==entry.raw)throw Error('Changed unlinked source: '+source.title);
  const texts=[];
  const rows=templates(raw).filter(t=>t.name==='技能/武将').map(({args})=>{
    const text=plain(args['经典技能描述']),types=list(args['经典技能类型']);
    texts.push(text);
    return {...identity(source,plain(args['技能名']),plain(args['所属武将']),plain(args['技能序号']),
      args['是衍生技']==='是',types,plain(args['历史版本']),fingerprint(text)),
      requirements:mechanismRequirements(args['经典技能描述'],types)};
  });
  checkPage(rows,owners);
  rows.forEach((row,i)=>observe(row,texts[i]));
  return rows;
}

export function ownerGap(row){
  return {stage:'owner-unlinked',pageId:row.source.pageId,title:row.source.title,
    declaredOwner:row.declaredOwner,message:'No verified general page or redirect for declared owner'};
}

export function checkUnlinked(manifest,rows,skills,generals){
  const owners=new Set(generals.flatMap(g=>[g.name,g.source.title]));
  const pages=Map.groupBy(rows,r=>r.source.pageId);
  const gaps=manifest.issues.filter(x=>x.stage==='owner-unlinked');
  if(gaps.length!==pages.size||pages.size!==manifest.counts.unlinkedSkillPages||
     rows.length!==manifest.counts.unlinkedVariants||rows.length+skills.length!==manifest.counts.totalVariants)
    throw Error('Unlinked material count mismatch');
  if(skills.some(s=>reviewed.has(s.source.pageId)))
    throw Error('Unlinked source entered owned material');
  for(const variants of pages.values()){
    checkPage(variants,owners);
    if(!gaps.some(gap=>isDeepStrictEqual(gap,ownerGap(variants[0]))))
      throw Error('Missing unlinked owner warning');
  }
  return new Set(pages.keys());
}
