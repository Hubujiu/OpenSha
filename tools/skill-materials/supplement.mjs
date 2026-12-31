import {checkSupplement,checkRuleContexts} from './category.mjs';
import {WikiClient} from './client.mjs';
import {verifyTemplate} from './modes.mjs';
import {unlinkedPage} from './unlinked.mjs';
import {plain,templates,wikiText} from './parse.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const sha=value=>createHash('sha256').update(value).digest('hex');
const request={action:'query',titles:'分类:技能|极略神司马|起许劭|起·许劭|窥目',redirects:1,
  prop:'categoryinfo|revisions',rvprop:'ids|timestamp|sha1',
  list:'categorymembers',cmtitle:'分类:技能',cmnamespace:'1|2|3|4|5|7|8|9|10|11|12|13|15',
  cmtype:'page',cmprop:'ids|title|type',cmlimit:500,meta:'siteinfo',siprop:'namespaces',curtimestamp:1};

// Record a metadata-only observation, without copying page contents. This
// query is distinct from the original main-namespace enumerator and must not
// be used to rewrite its counters or set its completeness flag.
function supplementReceipt(response,url){
  const {query,curtimestamp}=response;
  assert(!response.continue&&!response.warnings&&!response.error&&response.batchcomplete===''&&
    !query.redirects&&!query.normalized,'Partial or redirected supplemental observation');
  assert.deepEqual(Object.keys(query.pages).sort(),['-1','-2','-3','16786','995']);
  const {995:category,16786:missingRule}=query.pages;
  const missingTitles=Object.values(query.pages).filter(p=>p.missing==='').map(p=>{
    assert.equal(p.ns,0);
    return p.title;
  }).sort();
  return {observedAt:curtimestamp,requestSha256:sha(url),responseSha256:sha(JSON.stringify(response)),
    category:{pageId:category.pageid,revisionId:category.revisions[0].revid,title:category.title,
      counts:category.categoryinfo},members:query.categorymembers,
    missingTitles,unavailable:{pageId:missingRule.pageid,title:missingRule.title,
      revisionId:missingRule.revisions[0].revid,parentId:missingRule.revisions[0].parentid}};
}

// categoryinfo separates files and subcategories. Ask for every other
// positive namespace advertised by siteinfo, including custom namespaces.
const titles=['分类:技能','模板:技能/武将','模板:技能/武将/文档','窥目','疑蒋干','窥目/疑蒋干','疑·蒋干','疑蒋干/窥目',
  '极略神司马','神司马懿（极略）','神司马懿','神司马懿（应天）','极略神司马懿',
  '起许劭','起·许劭','许劭（起）','许劭','许邵','起许邵','起·许邵'];

function authorityRequest(namespaces){
  return {action:'query',titles:titles.join('|'),redirects:1,prop:'categoryinfo|revisions|redirects',
    rvprop:'ids|timestamp|sha1|content',rvslots:'main',rdlimit:500,rdprop:'pageid|title',
    list:'categorymembers|search|logevents',cmtitle:'分类:技能',cmnamespace:namespaces.join('|'),
    cmtype:'page',cmprop:'ids|title|type',cmlimit:500,
    srsearch:'窥目',srwhat:'text',srnamespace:'0|10',srprop:'size|timestamp',srlimit:50,
    letitle:'起许劭',leprop:'title|type|timestamp',lelimit:50,curtimestamp:1};
}

const ownerTitles=['技能图鉴','台词查询工具','窥目','疑蒋干','极略神司马','起许劭','拜印/极略神司马',
  '忍戒/极略神司马','连破/极略神司马','极略/极略神司马','盈门','评鉴'];
const ownerRequest={action:'query',titles:ownerTitles.join('|'),redirects:1,prop:'revisions|redirects',
  rvprop:'ids|timestamp|sha1|content',rvslots:'main',rdlimit:500,rdprop:'pageid|title',
  list:'search|logevents',srsearch:'极略神司马',srwhat:'text',srnamespace:'0|10',srprop:'size|timestamp',
  srlimit:50,letitle:'极略神司马',leprop:'title|type|timestamp',lelimit:50,curtimestamp:1};

// Search includes template expansions. Verify each actual revision and
// independently parse the six pages with missing owners. No page text is
// written into the public observation.
function ownerReceipt(response,url,audit){
  const {query:q,curtimestamp}=response;
  assert(!response.continue&&!response.warnings&&!response.error&&response.batchcomplete===''&&
    !q.redirects&&!q.normalized,'Partial or redirected owner observation');
  const pages=Object.values(q.pages);
  assert.deepEqual(pages.map(p=>p.title).sort(),[...ownerTitles].sort());
  const missingTitles=pages.filter(p=>p.missing==='').map(p=>p.title).sort();
  assert.deepEqual(missingTitles,['极略神司马','起许劭']);
  const probes=audit.searchHits.map(([id,title])=>{
    const page=q.pages[id],r=page.revisions[0],raw=wikiText(page);
    assert.equal(page.title,title);
    const prior=audit.pages.find(p=>p.id===id);
    if(prior)assert.deepEqual([prior.revision,prior.sha256],[r.revid,sha(raw)]);
    return {id,title,revision:r.revid,sha256:sha(raw),mentionsName:raw.includes('窥目')};
  });
  const rules=[];
  for(const p of pages){
    if(p.missing===''||probes.some(probe=>probe.id===p.pageid))continue;
    const variants=unlinkedPage(p,new Set(),()=>{});
    assert(variants?.length&&missingTitles.includes(variants[0].declaredOwner));
    rules.push({page:p.pageid,revision:p.revisions[0].revid,owner:variants[0].declaredOwner,
      variants:variants.map(v=>v.id)});
  }
  assert.equal(q.searchinfo.totalhits,q.search.length);
  return {observedAt:curtimestamp,requestSha256:sha(url),responseSha256:sha(JSON.stringify(response)),
    missingTitles,probes,rules,publicLog:q.logevents,searchHits:q.search.map(p=>[p.pageid,p.title])};
}

// Compare response verbs within their own clauses. A substitute responder
// can provide a card on behalf of another seat without using it personally.
const ruleTitles=['武将修改相关记录页面','历史技能','战功*三分一统（极略）','神司马懿（应天）','连破/神司马懿（应天）',
  '连破','极略','武将图鉴','疑蒋干','起许劭','极略神司马','SP黄月英','手牌','使用','打出','规则集','三国杀规则集',
  '牌堆','装备牌','宝物','木牛流马（卡牌）','木牛流马（装备牌）','木牛流马（宝物）','木牛流马/装备牌','木牛流马/卡牌',
  '木牛流马/宝物','闪','闪/卡牌','闪（卡牌）','杀','护驾/界曹操','护驾/曹操','无双/吕布','忠勇/界周仓',
  '铁骑/马超','关键词','术语','响应','使用牌','打出牌','三国杀移动版规则集','规则术语','护驾','八卦阵',
  '手牌区','忠勇/周仓','慷忾'];
const ruleRequest={action:'query',titles:ruleTitles.join('|'),redirects:1,prop:'revisions|redirects',
  rvprop:'ids|timestamp|sha1|content',rvslots:'main',rdlimit:500,rdprop:'pageid|title',
  list:'search|logevents',srsearch:'起许劭',srwhat:'text',srnamespace:'0|10',srprop:'size|timestamp',
  srlimit:50,letitle:'疑蒋干',leprop:'title|type|timestamp',lelimit:50,curtimestamp:1};

function contextReceipt(id,page){
  const card=id===3881;
  const records=templates(wikiText(page)).filter(t=>t.name===(card?'卡牌':'技能/武将')&&!t.args['历史版本']);
  assert.equal(records.length,1);
  const {args}=records[0],text=plain(args[card?'描述':'经典技能描述']);
  assert(text);
  const roles=[];
  if(/使用(?:两张)?【闪】/.test(text))roles.push('evade-use');
  if(/打出两张【杀】/.test(text))roles.push('duel-play');
  if(/魏势力[^，。]+打出一张【闪】/.test(text))roles.push('ally-play');
  if(/视为你使用或打出一张【闪】/.test(text))roles.push('substitute-context');
  if(/不能使用本回合/.test(text))roles.push('ban-use');
  const source=card?{kind:'card'}:{kind:'skill',name:plain(args['技能名']),owner:plain(args['所属武将']),mode:'经典'};
  return {id,revision:page.revisions[0].revid,...source,ruleFingerprint:sha(text),roles};
}

function ruleReceipt(response,url,audit){
  const {query:q,curtimestamp}=response;
  assert(!response.continue&&!response.warnings&&!response.error&&response.batchcomplete===''&&
    !q.redirects&&!q.normalized,'Partial or redirected context observation');
  const observed=Object.values(q.pages);
  assert.deepEqual(observed.map(p=>p.title).sort(),[...ruleTitles].sort());
  assert(observed.every(p=>p.ns===0&&!p.redirects));
  const pages=observed.filter(p=>p.pageid).map(p=>{
    const raw=wikiText(p),revision=p.revisions[0].revid,sha256=sha(raw);
    const prior=audit.pages.find(r=>r.id===p.pageid);
    if(prior)assert.deepEqual([revision,sha256],[prior.revision,prior.sha256]);
    return {id:p.pageid,title:p.title,revision,sha256};
  });
  const missingTitles=observed.filter(p=>p.missing==='').map(p=>p.title).sort();
  const contexts=[652,653,2079,2971,3440,3491,3504,3505,3881,4835].map(id=>contextReceipt(id,q.pages[id]));
  const references=['极略神司马','起许劭','窥目'].map(name=>({name,mentions:pages
    .filter(p=>wikiText(q.pages[p.id]).includes(name)).map(p=>p.id)}));
  assert.equal(q.searchinfo.totalhits,q.search.length);
  return {observedAt:curtimestamp,requestSha256:sha(url),responseSha256:sha(JSON.stringify(response)),
    pages,missingTitles,contexts,references,publicLog:q.logevents,searchHits:q.search.map(p=>[p.pageid,p.title])};
}

export function readSupplement(directory){
  const client=new WikiClient();
  const read=url=>JSON.parse(readFileSync(resolve(directory,sha(url)+'.json'),'utf8'));
  const url=client.url(request).href,first=read(url);
  const receipt=supplementReceipt(first,url);
  const namespaces=Object.values(first.query.namespaces).map(n=>n.id)
    .filter(id=>id>0&&id!==6&&id!==14).sort((a,b)=>a-b);
  const follow=client.url(authorityRequest(namespaces)).href;
  const second=read(follow),{query:q}=second;
  assert(!second.continue&&!second.warnings&&!second.error&&second.batchcomplete===''&&
    !q.redirects&&!q.normalized,'Partial or redirected namespace observation');
  assert.deepEqual(q.categorymembers,receipt.members);
  assert.deepEqual(q.pages[995].categoryinfo,receipt.category.counts);
  const observed=Object.values(q.pages);
  assert.deepEqual(observed.map(p=>p.title).sort(),[...titles].sort());
  assert(observed.every(p=>!p.redirects));
  const pages=observed.filter(p=>p.pageid).map(p=>{
    const revision=p.revisions[0];
    return {id:p.pageid,title:p.title,namespace:p.ns,revision:revision.revid,
      parent:revision.parentid,sha256:sha(wikiText(p))};
  });
  verifyTemplate(wikiText(q.pages[187]));
  const rules=templates(wikiText(q.pages[16786])).filter(t=>t.name==='技能/武将');
  assert.equal(rules.length,1);
  assert.equal(rules[0].args['经典技能描述'].trim(),'未知');
  assert.equal(rules[0].args['所属武将'].trim(),'疑蒋干');
  assert(!wikiText(q.pages[16782]).includes('窥目'));
  assert.equal(q.searchinfo.totalhits,q.search.length);
  const namespaceAudit={observedAt:second.curtimestamp,requestSha256:sha(follow),
    responseSha256:sha(JSON.stringify(second)),namespaces,pages,
    missingTitles:observed.filter(p=>p.missing==='').map(p=>p.title).sort(),
    searchHits:q.search.map(p=>[p.pageid,p.title]),publicLog:q.logevents};
  const owners=client.url(ownerRequest).href;
  const ownerAudit=ownerReceipt(read(owners),owners,namespaceAudit);
  const ruleUrl=client.url(ruleRequest).href;
  const ruleAudit=ruleReceipt(read(ruleUrl),ruleUrl,namespaceAudit);
  return {categorySupplement:receipt,namespaceAudit,ownerAudit,ruleAudit};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [directory,...rest]=process.argv.slice(2);
  if(!directory||rest.length)throw Error('Usage: node supplement.mjs private-supplement-directory');
  const scope=JSON.parse(readFileSync(new URL('../../content/skill-materials/source-scope.json',import.meta.url)));
  const {categorySupplement,namespaceAudit,ownerAudit,ruleAudit}=readSupplement(directory);
  assert.deepEqual(categorySupplement,scope.categorySupplement);
  assert.deepEqual(namespaceAudit,scope.namespaceAudit);
  assert.deepEqual(ownerAudit,scope.ownerAudit);
  assert.deepEqual(ruleAudit,scope.ruleAudit);
  checkSupplement(scope.categoryReceipts.find(i=>i.category===request.cmtitle),
    categorySupplement,namespaceAudit,ownerAudit,ruleAudit);
  checkRuleContexts(JSON.parse(readFileSync(new URL('../../content/skill-materials/skills.json',import.meta.url))),scope);
  console.log(JSON.stringify({categorySupplement,namespaceAudit,ownerAudit,ruleAudit}));
}
