import './programs.spec.mjs';
import {candidates as materialTerms} from "./evidence.mjs";
import {ownerLink,checkLinkedRules} from "./links.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {skillIdentity, verifyHistorySlots, parseGeneral, parseSkills, uniqueRecords, templates, mechanismRequirements} from './parse.mjs';
import {WikiClient} from './client.mjs';
import {buildSnapshot, collect, saveSnapshot} from './import.mjs';
import {verifySnapshot} from './verify.mjs';

import {verifyDefaults,verifyTemplate,template} from './modes.mjs';
import {ancillaryPage,validatePages} from './ancillary.mjs';

function page(pageid, title, text) {
  const category=text.startsWith('{{武将')?'分类:武将':'分类:技能';
  return {pageid, title, ns:0, categories:[{title:category}], revisions: [{revid: pageid + 1000, timestamp: '2026-12-28T00:00:00Z', slots: {main: {'*': text}}}]};
}

const general = page(1, '测试武将', '{{武将|武将名=测试武将|武将包=标准包|势力=魏}}');
const skill = page(2, '测试技能', '{{技能/武将|技能名=测试技能|所属武将=测试武将|技能序号=1|技能版本=经典,国战|经典技能描述=你可以摸两张牌。|国战技能描述=你可以摸一张牌。|经典技能类型=一般技}}');
const member = ({pageid,title}) => ({pageid,title,ns:0,type:'page'});
const categoriesFor=(generals,skills)=>[generals,skills].map((pages,i)=>({
  category:i?'分类:技能':'分类:武将',categoryPageId:994+i,expected:pages.length,enumerated:pages.length,
  complete:true,members:pages.map(member),
}));
const inventories=categoriesFor([general],[skill]);

test('nested markup and link pipes remain inside the correct field', () => {
  const parsed = templates('{{武将|武将名=[[测试|测试武将]]|武将包={{color|red|标准包}}|其他={{提示|x|a=b}}}}').find(item => item.name === '武将');
  assert.equal(parsed.args['武将包'], '{{color|red|标准包}}');
  assert.equal(parsed.args['其他'], '{{提示|x|a=b}}');
  assert.equal(parseGeneral(page(1, '测试武将', '{{武将|武将名=[[测试|测试武将]]|武将包={{color|red|标准包}}}}')).name, '测试武将');
  assert.throws(() => templates('{{武将|武将名=甲|武将名=乙}}'), /Duplicate/);
  assert.throws(() => templates('{{武将|武将名=甲'), /Unclosed/);
});

test('NPC package exclusion does not discard a similarly named playable package', () => {
  const npc = parseGeneral(page(10, '甲', '{{武将|武将名=甲|武将包=缘包}}'));
  const playable = parseGeneral(page(11, '乙', '{{武将|武将名=乙|武将包=限时武将-缘包}}'));
  const retired = parseGeneral(page(12, '丙', '{{武将|武将名=丙|武将包=废案武将}}'));
  const unknown = parseGeneral(page(13, '丁', '{{武将|武将名=丁}}'));
  assert.equal(npc.inclusion, 'excluded');
  assert.equal(playable.inclusion, 'included');
  assert.equal(retired.inclusion, 'excluded');
  assert.equal(unknown.inclusion, 'unresolved');
});

test('identically named skill variants retain owner and version identity', () => {
  const generals = new Map([['测试武将', parseGeneral(general)]]);
  const variants = parseSkills(skill, generals);
  assert.equal(variants.length, 2);
  assert.notEqual(variants[0].id, variants[1].id);
  assert.notEqual(variants[0].ruleFingerprint, variants[1].ruleFingerprint);
  assert.ok(variants.every(item => item.admission === 'material-only'));
  assert.ok(variants.every(item => !Object.hasOwn(item, 'description')));
  assert.deepEqual(variants[0].requirements.capabilityTags, ['card.draw', 'choice.request']);
  assert.equal(uniqueRecords([...variants, variants[0]]).length, 2);
  assert.throws(() => uniqueRecords([variants[0], {...variants[0], version: 'new'}]), /Conflicting/);
});

test('a missing declared version or unresolved owner fails closed', () => {
  const generals = new Map([['测试武将', parseGeneral(general)]]);
  assert.throws(() => parseSkills(page(3, '坏技能', '{{技能/武将|技能名=坏技能|所属武将=测试武将|技能版本=经典,国战|经典技能描述=摸一张牌}}'), generals), /Missing 国战/);
  assert.throws(() => parseSkills(skill, new Map()), /Unknown skill owner/);
});

test('tag extraction reports requirements rather than executable commands', () => {
  const requirements = mechanismRequirements('本回合已受伤的角色手中非基本牌只能当作杀使用。', ['锁定技']);
  assert.ok(requirements.capabilityTags.includes('card.viewAs'));
  assert.equal(requirements.reviewStatus, 'unreviewed');
  assert.equal(requirements.detection, 'lexical-candidates-v1');
});

test('category pagination follows continuation and checks deduplicated count', async () => {
  const calls = [];
  const responses = [
    {continue: {cmcontinue: 'next', continue: '-||'}, query: {pages: {9: {pageid:9,title:'分类:武将',categoryinfo: {pages: 2}}}, categorymembers: [member({pageid:1,title:'甲'})]}},
    {query: {pages: {9: {pageid:9,title:'分类:武将',categoryinfo: {pages: 2}}}, categorymembers: [member({pageid:1,title:'甲'}), member({pageid:2,title:'乙'})]}},
  ];
  const client = new WikiClient({intervalMs: 0, fetcher: async url => { calls.push(String(url)); return Response.json(responses.shift()); }});
  const category = await client.category('分类:武将');
  assert.equal(category.enumerated, 2);
  assert.equal(category.complete, true);
  assert.match(calls[1], /cmcontinue=next/);
});

test('access protection responses stop immediately without retries', async () => {
  let attempts = 0;
  const client = new WikiClient({intervalMs: 0, fetcher: async () => { attempts++; return new Response('', {status: 567}); }});
  const collection = await collect(client);
  assert.equal(attempts, 1);
  assert.equal(collection.failures[0].kind, 'access-blocked');
  assert.equal(buildSnapshot(collection).manifest.status, 'incomplete');
});

test('coverage counts cannot be satisfied by a sample or a missing skill', () => {
  const complete = buildSnapshot({generalPages: [general], skillPages: [skill], inventories});
  assert.equal(complete.manifest.status, 'complete');
  assert.equal(complete.manifest.semanticStatus, 'unreviewed');
  const missing = buildSnapshot({generalPages: [general], skillPages: [], inventories});
  assert.equal(missing.manifest.status, 'incomplete');
  assert.ok(missing.manifest.issues.some(item => item.stage === 'general-coverage'));
  const empty=buildSnapshot({generalPages:[],skillPages:[],inventories:categoriesFor([],[])});
  assert.equal(empty.manifest.status,'incomplete');
  const missingInventory = buildSnapshot({generalPages: [general], skillPages: [skill], inventories: []});
  assert.equal(missingInventory.manifest.status, 'incomplete');
});

test('a failed acquisition never overwrites a previous complete snapshot', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'opensha-materials-'));
  try {
    const complete = buildSnapshot({generalPages: [general], skillPages: [skill], inventories});
    await saveSnapshot(directory, complete);
    const before = await readFile(join(directory, 'manifest.json'), 'utf8');
    const receipt = await saveSnapshot(directory, buildSnapshot({generalPages: [], skillPages: [], inventories: []}));
    assert.equal(receipt.published, false);
    assert.equal(await readFile(join(directory, 'manifest.json'), 'utf8'), before);
    assert.equal(JSON.parse(await readFile(join(directory, 'last-attempt.json'), 'utf8')).status, 'incomplete');
  } finally { await rm(directory, {recursive: true, force: true}); }
});

test('artifact hashes detect data changes before a material snapshot is accepted', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'opensha-materials-'));
  try {
    await saveSnapshot(directory, buildSnapshot({generalPages: [general], skillPages: [skill], inventories}));
    assert.equal((await verifySnapshot(directory, {requireComplete: true})).status, 'complete');
    await writeFile(join(directory, 'skills.json'), '[]\n');
    await assert.rejects(verifySnapshot(directory), /artifact mismatch/);
  } finally { await rm(directory, {recursive: true, force: true}); }
});

test('a manifest cannot relabel a one-page sample as a fully acquired larger category', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'opensha-materials-'));
  try {
    await saveSnapshot(directory, buildSnapshot({generalPages: [general], skillPages: [skill], inventories}));
    const path = join(directory, 'manifest.json');
    const manifest = JSON.parse(await readFile(path, 'utf8'));
    manifest.inventories[0].expected = 770;
    manifest.inventories[0].enumerated = 770;
    await writeFile(path, JSON.stringify(manifest));
    await assert.rejects(verifySnapshot(directory), /Source count/);
  } finally { await rm(directory, {recursive: true, force: true}); }
});

test('reviewed markup repairs apply only to the exact field boundaries and revision',()=>{
  const a=page(3086,'刘谌','{{武将\n|武将名=刘谌\n|武将包=一将成名-2015\n}}\n}}');
  assert.throws(()=>parseGeneral(a),/Unbalanced/);
  a.revisions[0].revid=41491;
  assert.equal(parseGeneral(a).repair,'extra-terminal-close');
  assert.equal(parseGeneral(a).inclusion,'included');
  a.revisions[0].slots.main['*']+='\n}}';
  assert.throws(()=>parseGeneral(a),/Unbalanced/);
  const b=page(16701,'神司马懿（应天）','{{武将\n|武将名=神司马懿（应天）\n|别称=甲\n|别称=\n|武将包=废案武将\n}}');
  assert.throws(()=>parseGeneral(b),/Duplicate/);
  b.revisions[0].revid=37480;
  assert.equal(parseGeneral(b).repair,'duplicate-empty-alias');
  assert.equal(parseGeneral(b).inclusion,'excluded');
  b.revisions[0].slots.main['*']=b.revisions[0].slots.main['*'].replace('|别称=\n','|别称=乙\n');
  assert.throws(()=>parseGeneral(b),/Duplicate/);
});

test('solo-only playable entry and non-character faction storage pages keep distinct source evidence',async()=>{
  const a=page(2862,'牛金','{{武将|武将名=牛金|出现模式=1V1|1V1获取方式=测试}}');
  assert.equal(parseGeneral(a).inclusion,'unresolved');
  a.revisions[0].revid=34824;
  assert.equal(parseGeneral(a).inclusion,'included');
  const name='群势力武将';
  const b=page(17368,name,'{{武将|武将名=群势力武将|出现模式=国战|国战获取方式=不是武将，只是一个存放的页面}}');
  assert.equal(parseGeneral(b).inclusion,'unresolved');
  b.revisions[0].revid=40553;
  assert.equal(parseGeneral(b).inclusion,'reference');
  const c=page(201,'合并技能','{{技能/武将|技能名=测试|所属武将=牛金,群势力武将|技能版本=1V1|1V1技能描述=摸牌。}}');
  const source={generalPages:[a,b],skillPages:[c],inventories:categoriesFor([a,b],[c])};
  const snapshot=buildSnapshot(source);
  assert.equal(snapshot.manifest.status,'complete');
  const {counts}=snapshot.manifest;
  assert.deepEqual([counts.includedGenerals,counts.generalsWithSkills,counts.referencePages,counts.referencesWithSkills,
    counts.referenceVariants,counts.skillVariants],[1,1,1,1,1,2]);
  assert.equal(snapshot.skills.find(x=>x.generalName===name).ownerType,'reference');
  const dir=await mkdtemp(join(tmpdir(),'material-reference-'));
  try {
    await saveSnapshot(dir,snapshot);
    assert.equal((await verifySnapshot(dir,{requireComplete:true})).counts.generalsParsed,2);
    snapshot.generals.find(g=>g.name===name).source.revisionId++;
    await saveSnapshot(dir,snapshot);
    await assert.rejects(verifySnapshot(dir),/Unreviewed reference/);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('parallel historical templates retain their provenance and mode labels', () => {
  const generals = new Map([['测试武将', parseGeneral(general)]]);
  const head = '{{技能/武将|技能名=例|所属武将=测试武将|技能版本=经典,国|经典技能描述=摸一张牌|国战技能描述=摸两张牌';
  const variants = parseSkills(page(3, '例', head + '}}' + head + '|历史版本=测试一}}' + head + '|历史版本=测试二}}'), generals);
  assert.equal(uniqueRecords(variants).length, 6);
  assert.deepEqual(variants.slice(-2).map(r => [r.version, r.historical]), [['经典','测试二'], ['国战','测试二']]);
  assert.equal(variants[0].ruleFingerprint, variants[2].ruleFingerprint);
  assert.notEqual(variants[0].id, variants[2].id);
  const changed=head.replace('一张', '三张') + '}}';
  const duplicate=parseSkills(page(3, '例', changed),generals);
  assert.throws(() => uniqueRecords([...variants,...duplicate]), /Conflicting/);
  assert.throws(() => parseSkills(page(3, '例', head + '}}' + changed),generals), /Conflicting/);
});

test('ally-counted skill edits and prediction modifiers have separate material requirements', () => {
  const tags = description => mechanismRequirements(description, ['锁定技']).capabilityTags;
  const a = tags('若甲在场且与你阵营一致，你执行“乙”可预测的牌数+1。');
  assert.ok(['skill.modify','relation.ally','choice.predict'].every(k => a.includes(k)));
  const b = tags('你令本局“丙”添加X个花色，X为全场友势力武将数。');
  assert.ok(b.includes('relation.ally') && b.includes('skill.modify') && !b.includes('choice.predict'));
  assert.ok(!tags('游戏开始时，你可以选择一名角色。').includes('skill.modify'));
});

test('diff markup excludes removed rules and keeps the displayed value with its mode', () => {
  const cases = [
    ['将牌交给其他角色。{{版本对比|重做}}', '将牌交给其他角色。'],
    ['{{版本对比|增改|移动}}{{版本对比|划去|并展示之}}', '移动'],
    ['{{color|red|{{注音|四|军争}}}}/{{blue|red|{{注音|两|团战/斗地主}}}}次', '四（军争）/两（团战/斗地主）次'],
    ['{{悬浮框|造成火焰伤害的牌|【火杀】/【火攻】}}', '造成火焰伤害的牌（【火杀】/【火攻】）'],
    ['{{势力技|魏}}出牌阶段', '魏势力技，出牌阶段'],
  ];
  const generals = new Map([['测试武将',parseGeneral(general)]]);
  const parse = (desc,out) => parseSkills(page(99,'示例','{{技能/武将|技能名=示例|所属武将=测试武将|经典技能描述='+desc+'}}'),
    generals,(_,text)=>out.push(text));
  for(const [raw,expected] of cases){
    const out=[],[item]=parse(raw,out);
    assert.deepEqual(out,[expected]);
    assert.ok(!item.requirements.capabilityTags.includes('card.reveal'));
  }
  assert.throws(()=>parse('{{版本对比|划去|展示}}',[]),/Empty 经典/);
});

test('a malformed final history delimiter is corrected only for the reviewed page revision',()=>{
  const make = name => '{{技能/武将\n|技能名=凤魄\n|所属武将=测试武将\n|经典技能描述=摸一张牌。\n|历史版本='+name+'\n}}';
  const raw=['','旧版甲','旧版乙','2026年9月修改版'].map(make).join('\n').slice(0,-2)+'|}';
  const generals=new Map([['测试武将',parseGeneral(general)]]);
  const p=page(3223,'凤魄',raw);p.revisions[0].revid=43260;
  const rows=parseSkills(p,generals);
  assert.equal(rows.length,4);
  assert.ok(rows.every(x=>x.repair==='terminal-table-close'));
  p.revisions[0].revid++;
  assert.throws(()=>parseSkills(p,generals),/Unclosed/);
  p.revisions[0].revid--; p.title='新页面';
  assert.throws(()=>parseSkills(p,generals),/Unclosed/);
});

test('conditional ownership, suit and face replacement preserve the referenced skill',()=>{
  const generals=new Map([['测试武将',parseGeneral(general)]]);
  const out=[];
  const [row]=parseSkills(page(77,'引用','{{技能/武将|技能名=引用|所属武将=测试武将|国战技能描述=视为拥有技能“{{技能/引用|别名/人物|国战}}”。}}'),
    generals,(_,text)=>out.push(text));
  assert.deepEqual(out,['视为拥有技能“别名/人物”。']);
  assert(row.requirements.capabilityTags.includes('skill.virtual'));
  for(const [description,tag] of [['坐骑牌移出游戏','card.remove'],['你的牌视为♥牌','card.relabel'],
    ['【酒】均视为【杀】','card.relabel'],['手牌上限+2','query.handLimit'],['角色视为已受伤','query.wounded']])
    assert(mechanismRequirements(description).capabilityTags.includes(tag));
});

test('reviewed peak fields keep numbered variants and reject the next revision',()=>{
  const generals=new Map([['测试武将',parseGeneral(general)]]);
  const raw='{{技能/武将\n|技能名=测试\n|所属武将=测试武将\n|技能版本=经典,巅峰1,巅峰2\n|经典技能描述=甲\n|巅峰技能描述=乙\n|巅峰技能类型=限定技\n|巅峰2技能描述=丙\n}}';
  const p=page(2420,'尽瘁',raw);p.revisions[0].revid=43324;
  const result=parseSkills(p,generals);
  assert.deepEqual(result.map(r=>r.version),['经典','巅峰1','巅峰2']);
  assert.deepEqual(result[1].types,['限定技']);
  assert(result.every(r=>r.repair==='number-first-peak'));
  p.revisions[0].revid++;
  assert.throws(()=>parseSkills(p,generals),/Missing 巅峰1/);
  const s=page(14901,'净土',"{{技能/武将|技能名=测试|所属武将=测试武将|巅峰3技能描述=“[[背水]]”'''}}<br>后续}}");
  s.revisions[0].revid=43562;
  const descriptions=[];
  assert.equal(parseSkills(s,generals,(_,text)=>descriptions.push(text))[0].repair,'surplus-color-close');
  assert.deepEqual(descriptions,['“背水” 后续']);
  s.revisions[0].revid++;
  assert.throws(()=>parseSkills(s,generals),/Unbalanced/);
});

test('misplaced owner and history labels retain their original value with the explicit source description',()=>{
  const records=[
    [2508,38073,'绝响','嵇康','嵇康',[]],
    [13480,25890,'集智/谋黄月英','谋黄月英','测试服原版',['测试服原版/精英测试I版','精英测试II版']],
  ];
  for(const [id,rev,title,owner,label,history] of records){
    const generals=new Map([[owner,{...parseGeneral(general),name:owner}]]);
    const source=page(id,title,['',...history].map(key=>
      '{{技能/武将\n|技能名=例\n|所属武将='+owner+'\n|'+(key?'历史版本='+key:'技能版本='+label)+'\n|经典技能描述=摸一张牌。\n}}').join('\n'));
    source.revisions[0].revid=rev;
    const variants=parseSkills(source,generals);
    assert.equal(variants.length,history.length+1);
    assert.equal(variants[0].declaredVersion,label);
    assert.equal(variants[0].version,'经典');
    assert.deepEqual(variants.slice(1).map(v=>v.historical),history);
    source.revisions[0].revid++;
    assert.throws(()=>parseSkills(source,generals),/Missing/);
  }
});

test('template mode tokens inherit only missing sibling fields in the same revision',()=>{
  const owners=new Map([['测试武将',parseGeneral(general)]]);
  const sample='{{技能/武将|技能名=例|所属武将=测试武将|技能版本=经典,国,1V1|经典技能描述=摸一张牌|经典技能类型=锁定技|国战技能描述=弃一张牌|1V1技能类型=限定技}}';
  const [classic,national,solo]=parseSkills(page(12,'例',sample),owners);
  assert.equal(national.version,'国战');
  assert.notEqual(national.ruleFingerprint,classic.ruleFingerprint);
  assert.deepEqual(national.types,classic.types);
  assert.equal(national.modeDefaults.description,false);
  assert.equal(national.modeDefaults.types,true);
  assert.equal(solo.version,'1V1');
  assert.deepEqual(solo.types,['限定技']);
  assert.equal(solo.ruleFingerprint,classic.ruleFingerprint);
  assert.equal(solo.modeDefaults.revisionId,template.revisionId);
  const check=(row,c=classic)=>verifyDefaults(row,new Map([[c.id,c]]),classic.id);
  check(solo); check(national);
  for(const changed of [{version:'国战'},{name:'别名'},{generalId:'x'},{historical:'I版'},{ordinal:'9'},
    {ruleFingerprint:'fake'},{source:{...solo.source,revisionId:19}},
    {modeDefaults:{...solo.modeDefaults,revisionId:40442}}])
    assert.throws(()=>check({...solo,...changed}),/inheritance/);
  assert.throws(()=>check({...national,types:['其他']}),/inheritance/);
  assert.throws(()=>verifyTemplate(''),/template/);
  const early='{{技能/武将|技能名=例|所属武将=测试武将|技能版本=国|历史版本=I版}}';
  assert.throws(()=>parseSkills(page(12,'例',sample+early),owners),/Missing 国战/);
});

test('event recordings require a reviewed revision, owner and a dialogue-only template',()=>{
  const text='{{技能/武将|技能序号=5|技能名=击杀|所属武将=君刘备|技能版本=国|国战技能台词=样本}}';
  const p=page(17323,'击杀/君刘备',text);
  const g=page(122,'君刘备','{{武将|武将名=君刘备|武将包=标准包}}');
  const owner=parseGeneral(g),byName=new Map([[owner.name,owner]]);
  assert.equal(ancillaryPage(p,byName),undefined);
  p.revisions[0].revid=43263;
  assert.equal(ancillaryPage({...p,pageid:17321},byName),undefined);
  assert.equal(ancillaryPage(p,byName).kind,'event-voice');
  assert.throws(()=>ancillaryPage(p,new Map()),/event voice/);
  const {manifest,skills}=buildSnapshot({generalPages:[g],skillPages:[p],inventories:categoriesFor([g],[p])});
  assert.equal(skills.length,0);
  assert.equal(manifest.status,'incomplete');
  assert.equal(manifest.counts.ancillaryPages,1);
  const verify=()=>validatePages(manifest,skills,new Map([[owner.id,owner]]));
  verify();
  manifest.ancillaryPages[0].source.revisionId++;
  assert.throws(verify,/Unreviewed/);
  p.revisions[0].slots.main['*']=text.replace('样本','样本|国战技能描述=摸牌');
  assert.throws(()=>ancillaryPage(p,byName),/event voice/);
});

test('excluded pages and parse gaps must stay disjoint from each other and included rules',()=>{
  const npc=page(23,'甲','{{武将|武将名=甲|武将包=缘包}}');
  const ignored=page(24,'旧技','{{技能/武将|技能名=旧技|所属武将=甲|技能版本=经典|经典技能描述=摸牌}}');
  const skillPages=[skill,ignored,page(25,'缺','')];
  const {manifest,generals,skills}=buildSnapshot({generalPages:[general,npc],skillPages,inventories:categoriesFor([general,npc],skillPages)});
  const check=()=>validatePages(manifest,skills,new Map(generals.map(g=>[g.id,g])));
  check();
  assert.equal(manifest.counts.excludedSkillPages,1);
  const gap=manifest.issues.find(x=>x.stage==='skill-parse');
  gap.pageId=24;
  assert.throws(check,/gap/);
  gap.pageId=25;
  manifest.excludedPages[0].generalIds=[parseGeneral(general).id];
  assert.throws(check,/excluded/);
});

test('the two reviewed history labels on 妙语 keep separate identities',()=>{
  const entry=(name,v)=>'{{技能/武将|技能名='+name+'|所属武将=高望|技能版本='+(v||'经典')+'\n'+(v?'|历史版本='+v:'')+'|经典技能描述=摸牌}}';
  const p=page(13012,'妙语',entry('妙语')+entry('安弱','爆料版')+entry('安弱','I版'));
  const owners=new Map([['高望',parseGeneral(page(11,'高望','{{武将|武将名=高望|武将包=标准包}}'))]]);
  assert.throws(()=>parseSkills(p,owners),/Missing/);
  p.revisions[0].revid=38827;
  const rows=parseSkills(p,owners);
  assert.equal(new Set(rows.map(x=>x.id)).size,3);
  assert.deepEqual(rows.map(x=>x.declaredVersion),[undefined,'爆料版','I版']);
  assert.deepEqual(rows.map(x=>x.version),['经典','经典','经典']);
});

test('a pinned lowercase mode requires both explicit descriptions and preserves the original token',()=>{
  const raw='{{技能/武将|技能名=奇谋|所属武将=界魏延|技能版本=经典,1v1\n|经典技能描述=摸牌|1V1技能描述=弃牌}}';
  const p=page(1895,'奇谋',raw);
  const owners=new Map([['界魏延',parseGeneral(page(12,'界魏延','{{武将|武将名=界魏延|武将包=标准包}}'))]]);
  assert.throws(()=>parseSkills(p,owners),/Missing 1v1/);
  p.revisions[0].revid=38820;
  const [a,b]=parseSkills(p,owners);
  assert.equal(b.version,'1V1');
  assert.equal(b.declaredVersion,'1v1');
  assert.notEqual(a.ruleFingerprint,b.ruleFingerprint);
  p.revisions[0].slots.main['*']=raw.replace('|1V1技能描述=弃牌','');
  assert.throws(()=>parseSkills(p,owners),/Unverified solo/);
});

test('a redirect resolves exactly two dated histories without renaming the current template',async()=>{
  const hero=page(3591,'谋杨婉','{{武将|武将名=谋杨婉|武将包=标准包|势力=蜀}}');
  hero.revisions[0].revid=41388;
  const make=(i)=>'{{技能/武将|技能名=暝眩|所属武将='+(i?'杨婉|历史版本=2026年12月测试服修改版'+i:'谋杨婉')+
    '|经典技能描述=摸'+(i+1)+'张牌。}}';
  const source=page(3595,'暝眩',[0,1,2].map(make).join('\n'));
  source.revisions[0].revid=41390;
  const byName=new Map([['谋杨婉',parseGeneral(hero)]]);
  const rows=parseSkills(source,byName);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(r=>r.ownerRedirect?.revisionId),[undefined,8210,8210]);
  assert(rows.every(r=>r.generalSource.pageId===3591&&r.generalName==='谋杨婉'));
  assert.equal(new Set(rows.map(r=>r.id)).size,3);
  assert.throws(()=>parseSkills(source,new Map([...byName,['杨婉',parseGeneral(hero)]])),/Unverified historical/);
  const changed=structuredClone(hero);changed.revisions[0].revid++;
  assert.throws(()=>parseSkills(source,new Map([['谋杨婉',parseGeneral(changed)]])),/Unreviewed historical/);
  source.revisions[0].revid++;
  assert.throws(()=>parseSkills(source,byName),/Unknown skill owner/);
});

test('separate multi-option phase overlap, consecutive targets and response bans from ordinary choices',()=>{
  const need=text=>mechanismRequirements(text,[]).capabilityTags;
  const tags=['choice.optionSubset','target.excludePrevious','response.forbid','phase.skipOverlap'];
  const rows=['选择任意个选项','不可连续指定相同的目标','杀不可响应','若跳过的阶段有所重复，你翻面'];
  for(const [i,text] of rows.entries())assert.deepEqual(tags.filter(tag=>need(text).includes(tag)),[tags[i]]);
  assert(!tags.some(tag=>need('你可选择一名角色。若其响应此牌，重复此流程。').includes(tag)));
});

test('equal labels require two different verified fingerprints at their exact template positions',()=>{
  const rows=['0a285ca717180af1cf4f7a47690aafb632cd7ca25a8b1cc12c18972cb32164ca',
    '6441e5025ae3f950de376250778fd09a6c24b9bb6f9d59e3d326cfd679fee6f2'].map((ruleFingerprint,i)=>({
      ruleFingerprint,templateIndex:i+2,source:{pageId:1074,revisionId:33210,title:'淑慎'},
      generalSource:{pageId:1070},generalName:'甘夫人',name:'淑慎',ordinal:'2',
      version:'国战',historical:'2019年新国标版',id:skillIdentity(1074,1070,'国战','2019年新国标版',i+2)
    }));
  verifyHistorySlots(rows);
  assert.equal(uniqueRecords(rows).length,2);
  assert.throws(()=>uniqueRecords([rows[0],{...rows[1],id:rows[0].id}]),/Conflicting duplicate/);
  assert.throws(()=>verifyHistorySlots([rows[0]]),/Missing history slot/);
  for(const patch of [{templateIndex:3},{templateIndex:undefined},{ordinal:'1'},{ruleFingerprint:rows[1].ruleFingerprint},
    {source:{...rows[0].source,revisionId:33211}},{generalName:'other'},{historical:'旧版'},{version:'经典'}]){
    assert.throws(()=>verifyHistorySlots([{...rows[0],...patch},rows[1]]),/history slot/);
  }
});

test('a category of damage cards is distinct from actually dealing damage',()=>{
  const categories=mechanismRequirements('甲-伤害类锦囊牌 乙-基本牌 丙-装备牌').capabilityTags;
  assert(categories.includes('card.classify'));
  assert(!categories.includes('health.damage'));
  const deal=mechanismRequirements('使用伤害类锦囊牌造成伤害后').capabilityTags;
  assert(deal.includes('card.classify')&&deal.includes('health.damage'));
});
test('linked marker material requires its declared label, primary skill and independent revisions',()=>{
  const parent={source:{pageId:4403,revisionId:20346},version:'经典',name:'承业',generalName:'马日磾',
    generalSource:{pageId:4402,revisionId:38213},id:'primary',generalId:'owner',
    ruleFingerprint:'76f1c757491721ee10b257d667d69ff384e25306e213b16452cd57e59e458f08'};
  const source={pageId:12384,title:'六经',revisionId:20348};
  const label='“六经”',link=ownerLink(source,label,[parent]);
  const row={source,version:'经典',ownerLink:link.evidence,ownerType:'linked',generalId:link.id,generalName:link.name,
    name:source.title,ordinal:'1',derived:false,
    ruleFingerprint:'4204f313f5f57ed35b09733679bd0c0cbad9d563a7f04f34e9988494ca10bb0c'};
  assert.equal(checkLinkedRules([row,parent]),1);
  assert.throws(()=>ownerLink(source,'六经',[parent]),/label/);
  assert.throws(()=>ownerLink(source,label,[]),/primary/);
  for(const edit of [{ownerType:'reference'},{name:'other'},{ruleFingerprint:''},{generalName:'another'},
    {source:{...source,revisionId:20349}},{historical:'test'}]){
    assert.throws(()=>checkLinkedRules([{...row,...edit},parent]),/linked rule/);
  }
  for(const edit of [{version:'国战'},{generalId:'other'},{historical:'draft'},{ownerType:'linked'},
    {source:{...parent.source,revisionId:20347}},{ruleFingerprint:row.ruleFingerprint}]){
    assert.throws(()=>checkLinkedRules([row,{...parent,...edit}]),/primary|linked rule/);
  }
  const clone=structuredClone(row);
  clone.ownerLink.reference.revisionId++;
  assert.throws(()=>checkLinkedRules([clone,parent]),/evidence/);
  assert.throws(()=>checkLinkedRules([row,row,parent]),/evidence/);
});

test('a directly cited marker keeps every historical slot and cannot duplicate the current slot',async()=>{
  const skills=JSON.parse(await readFile(new URL('../../content/skill-materials/skills.json',import.meta.url),'utf8'));
  const rows=skills.filter(s=>s.source.pageId===13464),primary=skills.find(s=>s.source.pageId===13463&&s.version==='经典'&&!s.historical);
  assert.equal(rows.length,3);
  assert.equal(checkLinkedRules(rows,[primary]),3);
  assert.deepEqual(rows.map(r=>r.historical??'').sort(),['','测试服2版','测试服原版']);
  assert.equal(rows.every(r=>r.ownerLink.reference.pageId===r.source.pageId&&r.ownerLink.reference.revisionId===25661),true);
  for(const row of rows){
    const others=rows.filter(s=>s!==row);
    assert.throws(()=>checkLinkedRules(others,[primary]),/Incomplete linked histories/);
    assert.throws(()=>checkLinkedRules([...others,others[0]],[primary]),/Incorrect linked rule/);
    assert.throws(()=>checkLinkedRules([...others,{...row,ruleFingerprint:others[0].ruleFingerprint}],[primary]),/Incorrect linked rule/);
  }
});

test('discarding a zone, blocking hand cards and lifting both limits require different mechanisms',()=>{
  const tags=d=>mechanismRequirements(d,[]).capabilityTags;
  const cost=tags('废除你的判定区和装备区，选择其他角色。');
  assert(cost.includes('zone.disableJudgement')&&cost.includes('zone.disableEquipment'));
  assert(!cost.includes('judgement.resolve'));
  const locks=tags('你对其使用牌无距离与次数限制，其不能使用或打出手牌。');
  assert(locks.includes('rule.unlimitedTarget')&&locks.includes('card.blockHand'));
  for(const x of ['对其使用牌无距离限制','本阶段可以使用或打出手牌','你不能弃置手牌']){
    assert(!tags(x).includes('card.blockHand')&&!tags(x).includes('rule.unlimitedTarget'));
  }
  assert(!tags('判定阶段开始时，移动判定区内的牌').includes('judgement.resolve'));
  assert(tags('若判定区为空，你进行一次判定。').includes('judgement.resolve'));
  assert(!tags('封印装备栏，若你的判定区为空则摸一张牌').includes('zone.disableJudgement'));
});

test('identity label retains a single explicit classic field on the reviewed revision only',()=>{
  const generals=new Map([['马腾',{...parseGeneral(general),name:'马腾'}]]);
  const make=(revision,add='')=>{
    const s=page(14804,'雄争','{{技能/武将\n|技能序号=2\n|技能名=雄争\n|所属武将=马腾\n|技能版本=身份\n|经典技能描述=摸一张牌。\n'+add+'}}');
    s.revisions[0].revid=revision;
    return s;
  };
  const rows=parseSkills(make(38528),generals);
  assert.equal(rows.length,1);
  assert.equal(rows[0].version,'经典');
  assert.equal(rows[0].declaredVersion,'身份');
  assert.throws(()=>parseSkills(make(38529),generals),/Missing 身份/);
  assert.throws(()=>parseSkills(make(38528,'|身份技能描述=摸两张牌。\n'),generals),/Unreviewed/);
});

test('an attack bonus distinguishes extra uses, distance relief and armor bypass from payments',()=>{
  const tags=text=>mechanismRequirements(text).capabilityTags;
  const bonuses=tags('使用【杀】的次数上限+1、使用【杀】无距离限制且无视防具牌。');
  assert(bonuses.includes('rule.ignoreArmor')&&bonuses.includes('rule.unlimitedDistance')&&bonuses.includes('usage.increase'));
  assert(!tags('使用一张防具牌').includes('rule.ignoreArmor'));
  assert(!tags('无视其防具，距离减一').includes('rule.unlimitedDistance'));
  assert(!tags('次数上限-1').includes('usage.increase'));
  const mark='你可以摸两张牌且本阶段获得“威”标记，然后此技能失效。';
  assert(!tags(mark).includes('skill.acquire'));
  assert(tags(mark).includes('skill.disable')&&tags(mark).includes('mark.write'));
  assert(tags('获得“甲”技能').includes('skill.acquire'));
  assert(!materialTerms(mark,[]).terms.some(x=>x.scope==='cost'&&x.key==='card'));
  assert(materialTerms('以一张手牌为代价。',[]).terms.some(x=>x.scope==='cost'&&x.key==='card'));
});

test('payment, retained cards and post-damage recovery retain distinct source references',()=>{
  const cases=[
    ['获得造成此伤害的牌','card.gainDamage'],['获得每名其他角色区域里的一张牌','card.takeEach'],
    ['你每回合使用的第一张牌不可被响应','usage.firstCard'],['弃置与此牌花色相同的所有牌','card.discardSuit'],
    ['手牌摸至X张','card.drawTo'],['弃置至少X+1张手牌','card.discardMinimum'],
    ['置于其他角色的武将牌上，称为“甲”','card.attachNamed'],['摸等量的牌','card.drawEqual'],
    ['选择一张手牌和一张装备区里的牌，然后弃置其余的牌','card.keepAndDiscard'],
  ];
  for(const [text,tag] of cases){
    assert(mechanismRequirements(text).capabilityTags.includes(tag),tag);
    assert(!mechanismRequirements('获得一张手牌后，可以使用一张牌。').capabilityTags.includes(tag),tag);
  }
});

test('gold and animal rules keep their own primary skills, references and distinct historical effects',async()=>{
  const skills=JSON.parse(await readFile(new URL('../../content/skill-materials/skills.json',import.meta.url),'utf8'));
  const parents=[],variants=[];
  for(const [page,owner,parent,ref] of [[5368,'曹嵩',5369,5367],[13600,'木鹿大王',13602,13600]]){
    const rows=skills.filter(s=>s.source.pageId===page);
    const primary=skills.find(s=>s.source.pageId===parent&&s.version==='经典'&&!s.historical);
    assert.equal(primary.generalName,owner);
    assert.deepEqual(rows.map(r=>r.historical??'').sort(),['','测试服原版']);
    assert(rows.every(r=>r.generalName===owner&&r.ownerLink.reference.pageId===ref));
    assert.equal(checkLinkedRules(rows,[primary]),2);
    assert.throws(()=>checkLinkedRules(rows.slice(1),[primary]),/Incomplete/);
    parents.push(primary);
    variants.push(rows);
  }
  assert.throws(()=>checkLinkedRules(variants[1],[parents[0]]),/primary/);
  assert.throws(()=>checkLinkedRules(variants[0],[parents[1]]),/primary/);
});

test('unlinked rules retain their histories and warnings without claiming a general identity', async () => {
  const {checkUnlinked,unlinkedPage}=await import('./unlinked.mjs');
  const {verifyReport}=await import('./report.mjs');
  const load=async name=>JSON.parse(await readFile(new URL('../../content/skill-materials/'+name+'.json',import.meta.url),'utf8'));
  const [manifest,unlinked,skills,generals,evidence]=await Promise.all(
    ['manifest','unlinked','skills','generals','evidence'].map(load));
  assert.deepEqual([...checkUnlinked(manifest,unlinked,skills,generals)].sort(),
    [13943,13944,13945,13946,15529,15530]);
  assert.equal(unlinked.length,8);
  assert(unlinked.every(r=>r.ownerType==='unlinked'&&!('generalId' in r)&&!('generalSource' in r)));
  assert.equal(unlinked.filter(r=>r.declaredOwner==='极略神司马').length,6);
  assert.equal(unlinked.filter(r=>r.declaredOwner==='起许劭').length,2);
  for(const name of ['拜印','极略']){
    const [current,old]=unlinked.filter(r=>r.name===name);
    assert.equal(current.historical,undefined);
    assert.equal(old.historical,'测试服原版');
    assert.notEqual(current.id,old.id);
    assert.equal(current.ruleFingerprint===old.ruleFingerprint,name==='拜印');
  }
  const snapshot={manifest,skills,unlinked};
  assert.deepEqual(verifyReport(snapshot,evidence).unlinked,{total:8,analyzed:8,missing:0,unmapped:0});
  const reduced={...evidence,analyzed:evidence.analyzed.filter(x=>x.id!==unlinked[0].id)};
  assert.throws(()=>verifyReport(snapshot,reduced),/accounting/);
  for(const changes of [{generalId:generals[0].id},{ownerType:'linked'},{declaredOwner:'神司马懿'},
    {ruleFingerprint:'a'.repeat(64)},{source:{...unlinked[0].source,revisionId:1}},{admission:'approved'}]){
    const rows=[{...unlinked[0],...changes},...unlinked.slice(1)];
    assert.throws(()=>checkUnlinked(manifest,rows,skills,generals),/Unverified unlinked/);
  }
  const dropped={...manifest,counts:{...manifest.counts,unlinkedVariants:7,totalVariants:manifest.counts.totalVariants-1}};
  assert.throws(()=>checkUnlinked(dropped,unlinked.slice(1),skills,generals),/missing variant/);
  const muted={...manifest,issues:manifest.issues.filter(x=>x.stage!=='owner-unlinked')};
  assert.throws(()=>checkUnlinked(muted,unlinked,skills,generals),/count mismatch/);
  assert.throws(()=>checkUnlinked(manifest,unlinked,skills,[...generals,{...generals[0],name:'起许劭'}]),/owner/);
  const changed=page(13943,'拜印/极略神司马','{{技能/武将|技能名=甲|经典技能描述=摸一张牌}}');
  changed.revisions[0].revid=28109;
  let observed=0;
  assert.throws(()=>unlinkedPage(changed,new Set(),()=>observed++),/Changed unlinked source/);
  assert.equal(observed,0);
  const unknown=page(25001,'异名','{{技能/武将|技能名=异名|所属武将=起许劭|经典技能描述=摸一张牌}}');
  assert.equal(unlinkedPage(unknown,new Set(),()=>observed++),undefined);
  assert.throws(()=>parseSkills(unknown,new Map()),/Unknown skill owner/);
});

test('visitor replenishment and borrowing skills have distinct sources and witnesses',()=>{
  const source='从剩余武将牌堆中随机获得两张武将牌。再从剩余武将牌堆将“访客”补至三张。'+
    '于“访客”技能的发动时机可发动该技能。移去该“访客”。';
  const {terms}=materialTerms(source,['一般技']);
  const at=code=>terms.find(x=>x.scope+'.'+x.key===code)?.witnesses;
  assert.deepEqual(at('atom.character.drawReserve'),[1]);
  assert.deepEqual(at('atom.character.replenishReserve'),[2]);
  assert.deepEqual(at('atom.skill.invokeBorrowed'),[3]);
  assert.deepEqual(at('atom.character.removeVisitor'),[4]);
  assert.deepEqual(at('state.reserve'),[1,2]);
  assert.deepEqual(at('state.visitors'),[2,3,4]);
  assert.deepEqual(at('trigger.borrowedSkill'),[3]);
  const tags=mechanismRequirements('根据势力获得一个技能（你已有的技能除外）。').capabilityTags;
  assert(tags.includes('skill.acquireByFaction')&&tags.includes('skill.acquireMissing'));
});

test('the recipient listed under 无 remains material but cannot satisfy a playable general',async()=>{
  const text='{{武将|武将名=其他角色|武将包=无|出现模式=身份,欢乐|经典获取方式=不是真的武将，只是一个工具页面}}';
  const p=page(16985,'其他角色',text);
  assert.equal(parseGeneral(p).inclusion,'unresolved');
  p.revisions[0].revid=41474;
  assert.equal(parseGeneral(p).inclusion,'reference');
  for(const changed of [text.replace('欢乐','国战'),text.replace('无','标准包'),text.replace('工具页面','样本')]){
    const edited=page(16985,'其他角色',changed);
    edited.revisions[0].revid=41474;
    assert.equal(parseGeneral(edited).inclusion,'unresolved');
  }
  const attached=page(4,'共享技能','{{技能/武将|技能名=共享|所属武将=其他角色|经典技能描述=摸一张牌。}}');
  const snapshot=buildSnapshot({generalPages:[general,p],skillPages:[attached],
    inventories:categoriesFor([general,p],[attached])});
  const {counts}=snapshot.manifest;
  assert.equal(counts.generalsParsed,2);
  assert.equal(counts.includedGenerals,1);
  assert.equal(counts.generalsWithSkills,0);
  assert.equal(counts.referencePages,1);
  assert.equal(counts.referenceVariants,1);
  assert.equal(snapshot.skills[0].ownerType,'reference');
  assert.equal(snapshot.manifest.status,'incomplete');
  const dir=await mkdtemp(join(tmpdir(),'material-recipient-'));
  try {
    await saveSnapshot(dir,snapshot);
    assert.equal((await verifySnapshot(dir)).counts.referenceVariants,1);
    snapshot.generals.find(g=>g.source.pageId===16985).inclusion='included';
    await saveSnapshot(dir,snapshot);
    await assert.rejects(verifySnapshot(dir),/Reference page counted/);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('source inventories match identities, namespaces and titles, including unacquired members',async()=>{
  const {verifyInventories,checkCategoryScope}=await import('./category.mjs');
  const other=page(3,'另一技能','{{技能/武将|技能名=例|所属武将=测试武将|经典技能描述=摸一张牌}}');
  const categories=categoriesFor([general],[skill,other]);
  const build=pages=>buildSnapshot({generalPages:[general],skillPages:pages,inventories:categories});
  const partial=build([skill]),all=build([other,skill]);
  assert.equal(partial.manifest.status,'incomplete');
  assert.equal(all.manifest.status,'complete');
  verifyInventories(partial.manifest,partial);
  verifyInventories(all.manifest,all);
  const before=partial.manifest.inventories[1],after=all.manifest.inventories[1];
  assert.deepEqual(before.pending,[{pageId:3,title:'另一技能'}]);
  assert.deepEqual(after.pending,[]);
  assert.equal(before.memberSetSha256,after.memberSetSha256);
  const scope={categoryReceipts:all.manifest.inventories.map(({complete,pending,...receipt})=>receipt)};
  checkCategoryScope(partial.manifest.inventories,scope);
  assert.throws(()=>build([skill,skill]),/does not match/);
  assert.throws(()=>build([{...skill,pageid:8}]),/does not match/);
  assert.throws(()=>build([{...skill,title:'错误名称'}]),/does not match/);
  assert.throws(()=>build([{...skill,ns:10}]),/does not match/);
  assert.throws(()=>build([{...skill,categories:[]}]),/does not match/);
  for(const edit of [
    r=>r.pending[0].pageId=2,r=>r.pending[0].title='改名',r=>r.memberSetSha256='a'.repeat(64),
    r=>r.pending=[],r=>r.pending[0].unexpected=true,r=>r.namespace=10,
  ]){
    const altered=structuredClone(partial.manifest);
    edit(altered.inventories[1]);
    assert.throws(()=>verifyInventories(altered,partial));
  }
  before.expected=3;
  assert.throws(()=>checkCategoryScope(partial.manifest.inventories,scope),/scope changed/);
  assert.throws(()=>verifyInventories(partial.manifest,partial),/completeness/);
  const first=categories[1].members[0];
  for(const changes of [{ns:10},{type:'file'},{pageid:0},{title:''}]){
    categories[1].members[0]={...first,...changes};
    assert.throws(()=>build([skill]),/Invalid main-namespace/);
  }
  categories[1].members=[];
  assert.throws(()=>build([skill]),/Missing category member/);
});

test('page and category cursors reject cross-batch substitutions and changing category counts',async()=>{
  const client=new WikiClient({intervalMs:0});
  client.request=async()=>({query:{pages:{2:skill}}});
  await assert.rejects(client.pages([1]),/Unrequested page/);
  await assert.rejects(client.pages([1,1]),/Invalid page ID/);
  let calls=0;
  client.request=async()=>({
    query:{pages:{9:{pageid:9,title:'分类:技能',categoryinfo:{pages:++calls}}},
      categorymembers:[member(skill)]},
    ...(calls===1?{continue:{cmcontinue:'next',continue:'-||'}}:{}),
  });
  await assert.rejects(client.category('分类:技能'),/count changed/);
});

test('a self-consistently rehashed artifact cannot change owner, package, scope or capability evidence',async()=>{
  const base=buildSnapshot({generalPages:[general],skillPages:[skill],inventories});
  const dir=await mkdtemp(join(tmpdir(),'material-provenance-'));
  try{
    for(const [change,pattern] of [
      [s=>s.generals[0].source.url='https://example.org/',/source links/],
      [s=>s.generals[0].id='other',/general identity/],
      [s=>s.generals[0].exclusionReasons.push('废将'),/classification evidence/],
      [s=>s.skills[0].nationalPacks=['虚构包'],/owner evidence/],
      [s=>s.skills[0].requirements.capabilityTags=[],/requirement tag/],
      [s=>s.manifest.capabilityCounts['card.draw']++,/Capability count/],
      [s=>s.manifest.scope.excludedPacks.push('标准包'),/material scope/],
      [s=>s.manifest.issues.push({stage:'general-coverage',generalId:base.generals[0].id}),/coverage warnings/],
    ]){
      const changed=structuredClone(base);
      change(changed);
      await saveSnapshot(dir,changed);
      await assert.rejects(verifySnapshot(dir),pattern);
    }
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('historical assignments reconcile by owner, mode and exact page without promoting placeholders',async()=>{
  const {auditAssignments}=await import('./versions.mjs');
  const load=async name=>JSON.parse(await readFile(new URL('../../content/skill-materials/'+name+'.json',import.meta.url),'utf8'));
  const [generals,skills,manifest,versions,scope]=await Promise.all(
    ['generals','skills','manifest','legacy-versions','source-scope'].map(load));
  const audit=rows=>auditAssignments({generals,skills:rows,manifest},versions,scope);
  const report=audit(skills);
  assert.equal(report.versions,942);
  assert.equal(report.assignments,1967);
  assert.equal(report.matched+report.pending,1950);
  assert.equal(report.recordings,16);
  assert.equal(report.historyOnly,1);
  assert.equal(report.unresolvedVersions.length,7);
  assert.equal(report.unavailable.length,1);
  assert(report.unavailable[0].includes(':16786:16782:'));
  assert.equal(report.sourceOnly.length+report.matched,
    skills.filter(s=>!s.historical&&s.ownerType!=='linked').length);
  const change=(page,fields)=>skills.map(s=>s.source.pageId===page?{...s,...fields}:s);
  assert.throws(()=>audit(change(2830,{historical:undefined})),/historical-only/);
  assert.throws(()=>audit(change(2420,{ruleFingerprint:'0'.repeat(64)})),/numbered peak/);
  assert.throws(()=>audit(change(16786,{ruleFingerprint:'1'.repeat(64)})),/unavailable rule/);
  assert.throws(()=>audit(change(16786,{index:{count:2,labels:{'atom.card.draw':[1]}}})),/unavailable rule/);
  assert.throws(()=>audit(change(459,{name:'同名替代'})),/changed assignment/);
  assert.throws(()=>audit(skills.filter(s=>s.source.pageId!==459)),/Missing or changed/);
  const edited=structuredClone(versions);
  edited[0][3][0][0]++;
  assert.throws(()=>auditAssignments({generals,skills,manifest},edited,scope),/version index mismatch/);
});

test('identical source occurrences retain positions while distinct history labels keep their own versions',async()=>{
  const {versionCoverage}=await import('./parse.mjs');
  const rows=JSON.parse(await readFile(new URL('../../content/skill-materials/skills.json',import.meta.url),'utf8'))
    .filter(r=>r.source.pageId===636);
  assert.equal(rows.length,4);
  assert.equal(new Set(rows.map(r=>r.id)).size,4);
  assert.equal(new Set(rows.map(r=>r.ruleFingerprint)).size,1);
  verifyHistorySlots(rows);
  assert.deepEqual(versionCoverage(rows),{current:1,historical:3,repeatedEntries:1,sourceEntries:5,
    byMode:{经典:{current:1,historical:3}}});
  const repeated=rows.find(r=>r.historical==='正式服原版');
  assert.deepEqual(repeated.sourceSlots,[2,3]);
  assert.throws(()=>verifyHistorySlots(rows.filter(r=>r!==repeated)),/Missing repeated/);
  repeated.sourceSlots.reverse();
  assert.throws(()=>verifyHistorySlots(rows),/Unverified repeated/);
  const text='{{技能/武将|技能名=例|所属武将=测试武将|经典技能描述=摸一张牌}}';
  let observed=0;
  assert.throws(()=>parseSkills(page(777,'例',text+text),new Map([['测试武将',parseGeneral(general)]]),
    ()=>observed++),/duplicate skill template/);
  assert.equal(observed,0);
});

test('each installed initial skill resolves once to its owner, current mode and printed kind',async()=>{
  const {installedSources}=await import('./versions.mjs');
  const {heroCatalog}=await import('../../content/hero-catalog.ts');
  const {retainedSkills}=await import('../../content/skill-kinds.ts');
  const load=async name=>JSON.parse(await readFile(new URL('../../content/skill-materials/'+name+'.json',import.meta.url),'utf8'));
  const [generals,skills]=await Promise.all(['generals','skills'].map(load));
  const check=(rows=skills,catalog=heroCatalog,pins=retainedSkills)=>
    installedSources({generals,skills:rows},catalog,pins);
  const report=check();
  assert.equal(report.skills,heroCatalog.flatMap(h=>h.general.skills).length);
  assert.equal(report.retained,retainedSkills.length);
  assert.deepEqual(report.bindings.filter(b=>[265,2772,17498,4835,4744,2971].includes(b.pageId))
    .map(b=>[b.pageId,b.revisionId,...b.types]).sort((a,b)=>a[0]-b[0]),[
    [265,23274,'觉醒技'],[2772,21577,'一般技'],[2971,38852,'一般技'],
    [4744,10569,'一般技'],[4835,38853,'一般技'],[17498,40677,'一般技']]);
  const sample=skills.find(r=>r.source.pageId===265);
  const patch=change=>skills.map(r=>r===sample?{...r,...change}:r);
  for(const edited of [{historical:'正式服旧版'},{version:'国战'},{generalId:'biligame-msgs:general:999'}])
    assert.throws(()=>check(patch(edited)),/one current source/);
  assert.throws(()=>check([...skills,sample]),/one current source/);
  assert.throws(()=>check(patch({derived:true})),/Unusable/);
  assert.throws(()=>check(patch({types:['一般技']})),/Stale retained/);
  assert.throws(()=>check(patch({source:{...sample.source,revisionId:1}})),/Stale retained/);
  assert.throws(()=>check(skills,heroCatalog,retainedSkills.filter(r=>r[1]!==265)),/Stale retained/);
  const swapped=heroCatalog.map(h=>h.versionKey!=='msgs-2973-classic'?h:
    {...h,general:{...h.general,skills:['msgs-2938-classic/sk-2971']}});
  assert.throws(()=>check(skills,swapped),/Foreign installed/);
});

test('mechanism candidates require current installed operations or an explicit lowering path',async()=>{
  const {auditCapabilityLinks,readCapabilityInputs}=await import('./capabilities.mjs');
  const {vocabulary}=await import('./evidence.mjs');
  const input=readCapabilityInputs(),result=auditCapabilityLinks(input);
  const {labels,mechanisms,versions}=result;
  assert.equal(result.admission,'material-only');
  assert.equal(result.reviewStatus,'unreviewed');
  assert.equal(labels.total,vocabulary.atom.length);
  assert.equal(labels.installedCandidate+labels.loweringOnly+labels.withoutWitness,labels.total);
  assert.equal(versions.total,versions.analyzed+versions.missing);
  const byTag=tag=>mechanisms.find(m=>m.tag===tag);
  assert.equal(byTag('card.draw').witnesses[0].atoms[0].operation,'draw');
  assert.equal(byTag('card.draw').counts.selected,input.evidence.coverage.atoms['card.draw'].selected);
  assert.equal(byTag('turn.extra').witnesses[0].kind,'extraTurn');
  assert.equal(byTag('turn.extra').witnesses[0].rule,undefined);
  assert.equal(byTag('resource.overflow').status,'gap');
  assert.equal(byTag('query.population').witnesses[0].atoms[0].operation,'arrangeTop');
  assert.equal(byTag('character.removeDeputy').witnesses,undefined);
  const reject=(change,problem)=>{
    const rows=structuredClone(input.rows);
    change(rows,rows[0],rows[0].witnesses[0]);
    assert.throws(()=>auditCapabilityLinks({...input,rows}),problem);
  };
  reject(rows=>rows.pop(),/Missing or additional/);
  reject(rows=>rows.find(r=>r.tag==='query.population').witnesses=
    rows.find(r=>r.tag==='card.deckOrder').witnesses,/population observation/);
  reject(rows=>rows[1]=rows[0],/duplicate mechanism/);
  reject((_,row)=>row.status='admitted',/bounded candidate/);
  reject((_,row)=>row.remaining='',/review boundary/);
  reject((_,row)=>row.admission='runtime',/candidate fields/);
  reject((_,row)=>row.witnesses=[],/bounded candidate/);
  reject((_,row,w)=>row.witnesses.push(w),/Repeated runtime witness/);
  reject((_,row,w)=>w.skill='unrelated',/installed rule/);
  reject((_,row,w)=>w.point='play',/installed rule/);
  reject((_,row,w)=>w.capabilities=['health.recover'],/installed rule/);
  reject((_,row,w)=>w.capabilities=['card.draw','card.draw'],/duplicate rule operation/);
  reject((_,row,w)=>w.capabilities=['made.up'],/Unknown runtime/);
  reject((_,row)=>row.witnesses=[{backend:'card.draw'}],/lowering-only/);
  reject((rows,row)=>rows.find(r=>r.status==='gap').witnesses=row.witnesses,/candidate fields/);
});

test('material candidates reject missing dispatcher, registry, source and selection evidence',async()=>{
  const {auditCapabilityLinks,readCapabilityInputs}=await import('./capabilities.mjs');
  const input=readCapabilityInputs();
  const {inventory,evidence}=input;
  const changed=(object,key,value,problem)=>{
    const old=object[key];
    try{
      object[key]=value;
      assert.throws(()=>auditCapabilityLinks(input),problem);
    }finally{object[key]=old;}
  };
  const draw=inventory.atomicCapabilities.find(c=>c.id==='card.draw');
  changed(draw,'operation','otherOperation',/Registry and inventory/);
  changed(draw,'contracts',[],/Registry and inventory/);
  const w=input.rows.find(r=>r.tag==='card.draw').witnesses[0];
  const mapping=inventory.skillMappings.find(s=>s.key===w.skill);
  const rule=mapping.executableRules.find(r=>r.id===w.rule);
  const skill=inventory.products.flatMap(p=>p.skills).find(s=>s.mappingKey===w.skill);
  changed(skill,'implementation','native',/installed rule/);
  changed(skill,'dslRuleIds',[],/installed rule/);
  changed(rule,'operations',[],/installed rule/);
  changed(rule.dispatcher,'function','unrelatedDispatcher',/runtime dispatcher/);
  changed(rule.dispatcher,'line',0,/source location/);
  changed(inventory.sourceHashes,rule.origin,'0'.repeat(64),/Stale capability source/);
  const effect=inventory.effects.find(e=>e.kind==='extraTurn');
  changed(effect,'producers',[],/lowering or dispatch/);
  changed(effect,'runtimeDispatch',[],/lowering or dispatch/);
  changed(evidence,'admission','runtime',/material analysis scope/);
  changed(evidence.coverage.atoms['card.draw'],'selected',0,/mechanism totals/);
});

test('the lowering-only extra turn candidate respects the existing host limit',async()=>{
  const {lowerOperation}=await import('../../engine/atomic/lower.ts');
  const seat={alive:true,hp:4,cap:4,hand:0,general:'',equipment:[],linked:false,faceDown:false};
  const view={people:[seat],anchor:0,turn:1,extra:false,marks:[],stopped:false,stock:0,processing:[],extras:[]};
  const event={point:'end',actor:0,target:null,name:'',family:'',amount:0,card:null};
  const lower=v=>lowerOperation(v,event,{owner:0,id:1},{extraTurn:{who:'owner'}},'');
  assert.deepEqual(lower(view),{kind:'effects',steps:[{kind:'extraTurn',target:0}]});
  assert.deepEqual(lower({...view,extra:true}),{kind:'effects',steps:[]});
  assert.deepEqual(lower({...view,people:[{...seat,alive:false}]}),{kind:'effects',steps:[]});
});

test('the full historical mode list retains mixed ownership, empty modes and unlisted source rules',async()=>{
  const {auditModes,auditAssignments}=await import('./versions.mjs');
  const load=async name=>JSON.parse(await readFile(new URL('../../content/skill-materials/'+name+'.json',import.meta.url),'utf8'));
  const [generals,skills,manifest,unlinked,versions,exclusions,scope]=await Promise.all(
    ['generals','skills','manifest','unlinked','legacy-versions','legacy-exclusions','source-scope'].map(load));
  const snapshot={generals,skills,manifest,unlinked};
  const assignments=auditAssignments(snapshot,versions,scope);
  const audit=(data=snapshot,excluded=exclusions)=>auditModes(data,versions,excluded,scope,assignments);
  const report=audit();
  assert.equal(report.total,1010);
  assert.equal(report.details.rows.length,1010);
  assert.equal(report.excluded,68);
  assert.equal(report.excludedMatched+report.excludedPending,170);
  assert.deepEqual(report.historicalOnly,['msgs-208-peak','msgs-3928-peak']);
  assert.deepEqual(report.withoutCurrent,assignments.unresolvedVersions);
  const extra=report.details.extraModes.flatMap(r=>r.current);
  assert(extra.includes(skills.find(r=>r.source.pageId===2370&&r.generalSource.pageId===16985&&
    r.derived&&!r.historical&&r.version==='国战').id));
  assert.equal(report.unlinked,8);
  assert.equal(report.linked,9);
  assert.deepEqual(report.unavailable,assignments.unavailable);
  assert.throws(()=>audit(snapshot,exclusions.slice(1)),/exclusion index/);
  assert.throws(()=>audit({...snapshot,unlinked:unlinked.slice(1)}),/Unlinked assignment/);
  assert.throws(()=>audit({...snapshot,unlinked:unlinked.map((r,i)=>i?r:{...r,declaredOwner:'神司马懿'})}),
    /Unlinked assignment/);
  const owners=new Map(generals.map(g=>[g.id,g]));
  const mixed=manifest.mixedExclusions[0];
  assert.equal(mixed.pageId,5229);
  const changed={...manifest,mixedExclusions:[]};
  assert.throws(()=>audit({...snapshot,manifest:changed}),/Wrong excluded page owner/);
  assert.throws(()=>validatePages(changed,skills,owners),/mixed exclusion/);
  const [one]=skills.filter(s=>s.source.pageId===5229);
  assert.throws(()=>validatePages(manifest,skills.filter(s=>s!==one),owners),/retained history/);
  assert.throws(()=>validatePages({...manifest,mixedExclusions:[{...mixed,sourceSha256:'0'.repeat(64)}]},
    skills,owners),/mixed exclusion/);
});

test('complete main-page coverage preserves independent acquisition and analysis failures',async()=>{
  const directory=new URL('../../content/skill-materials/',import.meta.url);
  const manifest=JSON.parse(await readFile(new URL('manifest.json',directory),'utf8'));
  const skills=manifest.inventories.find(i=>i.category==='分类:技能');
  assert.equal(skills.enumerated,1769);
  assert.equal(skills.expected,1771);
  assert.deepEqual(skills.pending,[]);
  const {fileURLToPath}=await import('node:url');
  const path=fileURLToPath(directory);
  await assert.rejects(verifySnapshot(path,{requireComplete:true}),
    /分类:技能 ns=0 enumerated=1769 expected=1771.*13943.*极略神司马.*15530.*起许劭/);
  await assert.rejects(verifySnapshot(path,{requireAnalysis:true}),
    /missing=1.*source-unavailable biligame-msgs:skill:16786:16782/);
});

test('the category counter supplement accounts for two template pages without adjusting the denominator',async()=>{
  const {checkCategoryScope}=await import('./category.mjs');
  const load=async name=>JSON.parse(await readFile(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
  const scope=await load('source-scope'),{inventories}=await load('manifest');
  const skills=inventories.find(i=>i.category==='分类:技能');
  checkCategoryScope(inventories,scope);
  assert.equal(skills.complete,false);
  assert.equal(skills.expected-skills.enumerated,2);
  assert.deepEqual(scope.categorySupplement.members.map(m=>[m.pageid,m.ns]),[[187,10],[13968,10]]);
  for(const change of [
    s=>delete s.categorySupplement,s=>s.categorySupplement.members.pop(),
    s=>s.categorySupplement.members[1].ns=0,s=>s.categorySupplement.members[1].pageid=187,
    s=>s.categorySupplement.missingTitles.pop(),s=>s.categorySupplement.unavailable.parentId=1,
    s=>delete s.namespaceAudit,s=>s.namespaceAudit.namespaces.pop(),
    s=>s.namespaceAudit.publicLog.pop(),s=>s.namespaceAudit.searchHits.pop(),
    s=>s.namespaceAudit.pages.find(p=>p.id===13968).revision++,
    s=>s.namespaceAudit.pages.find(p=>p.id===16786).parent=1,
    s=>delete s.ownerAudit,s=>s.ownerAudit.publicLog.pop(),s=>s.ownerAudit.missingTitles.pop(),
    s=>s.ownerAudit.probes.find(p=>p.id===1279).mentionsName=true,
    s=>s.ownerAudit.rules[0].variants.pop(),s=>s.ownerAudit.rules.at(-1).revision++,
    s=>delete s.ruleAudit,s=>s.ruleAudit.contexts.find(c=>c.id===4835).roles.pop(),
    s=>s.ruleAudit.contexts.find(c=>c.id===3504).roles.push('evade-use'),
    s=>s.ruleAudit.references.at(-1).mentions.push(16782),s=>s.ruleAudit.searchHits.pop(),
  ]){
    const copy=structuredClone(scope);
    change(copy);
    assert.throws(()=>checkCategoryScope(inventories,copy),/Supplemental/);
  }
});

test('independent response references preserve printed verbs, owners and exact classic revisions',async()=>{
  const {checkRuleContexts}=await import('./category.mjs');
  const load=async name=>JSON.parse(await readFile(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
  const scope=await load('source-scope'),skills=await load('skills');
  const {contexts}=scope.ruleAudit;
  assert.equal(contexts.filter(c=>c.kind==='skill').length,9);
  assert.deepEqual(contexts.filter(c=>c.kind==='card').map(c=>c.id),[3881]);
  checkRuleContexts(skills,scope);
  const original=skills.find(s=>s.source.pageId===3504&&!s.historical&&s.version==='经典');
  const other=skills.find(s=>s.source.pageId===3505&&!s.historical&&s.version==='经典');
  assert.equal(original.ruleFingerprint,other.ruleFingerprint);
  const rest=skills.filter(s=>s!==original);
  for(const changes of [
    [],[original,original],[other],[{...original,generalName:other.generalName}],
    [{...original,source:{...original.source,revisionId:other.source.revisionId}}],
    [{...original,version:'国战'}],[{...original,historical:'历史'}],[{...original,ruleFingerprint:'0'.repeat(64)}],
  ])assert.throws(()=>checkRuleContexts([...rest,...changes],scope),/Supplemental rule/);
});

test('general questions retain every revision, slot and provenance without creating skill rows',async()=>{
  const {checkClarifications,clarificationReceipt,questions}=await import('./clarifications.mjs');
  const load=async name=>JSON.parse(await readFile(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
  const [generals,{reviewed},receipt]=await Promise.all(['generals','program-reviews','clarifications'].map(load));
  const check=(r=receipt,profiles=reviewed,g=generals)=>checkClarifications(g,profiles,r);
  assert.deepEqual(check(),{profiles:771,observed:54,template:228,editor:3,plain:1,placeholders:1});
  for(const change of [
    r=>r.rows.find(row=>row.id===3439).pairs.reverse(),
    r=>r.rows.find(row=>row.id===15398).kind='template',
    r=>r.rows.find(row=>row.id===1103).pairs.push(r.rows[0].pairs[0]),
    r=>r.rows.pop(),r=>r.inputs='0'.repeat(64),r=>r.rows[0].revision++,
  ]){
    const other=structuredClone(receipt);
    change(other);
    assert.throws(()=>check(other));
  }
  const pin=reviewed.find(r=>r.owner===1932);
  assert.throws(()=>check(receipt,[{...pin,revision:pin.revision-1}]),/question revision/);
  assert.throws(()=>check(receipt,[{...pin,profileSha256:'a'.repeat(64)}]),/question page/);
  assert.throws(()=>check(receipt,reviewed,generals.slice(1)),/question scope/);
  assert.throws(()=>clarificationReceipt([general,general]),/Duplicate general/);
  const example='{{faq|甲|[[乙|丙]]}}{{faq|丁|下行\n{{技能/引用|示例}}}}';
  const two=questions({pageId:1},example);
  assert.equal(two.pairs.length,2);
  assert.notEqual(two.pairs[0],two.pairs[1]);
  for(const bad of ['{{faq|甲|}}','{{faq|甲|乙|丙}}','{{faq|甲|乙}}丙','{{{规则集问答|}}}','Q：甲\nA：乙'])
    assert.throws(()=>questions({pageId:1},bad));
});
