import {checkSupplement} from './category.mjs';
import {WikiClient} from './client.mjs';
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

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [directory,...rest]=process.argv.slice(2);
  if(!directory||rest.length)throw Error('Usage: node supplement.mjs private-supplement-directory');
  const url=new WikiClient().url(request).href;
  const data=JSON.parse(readFileSync(resolve(directory,sha(url)+'.json'),'utf8'));
  const scope=JSON.parse(readFileSync(new URL('../../content/skill-materials/source-scope.json',import.meta.url)));
  const receipt=supplementReceipt(data,url);
  assert.deepEqual(receipt,scope.categorySupplement);
  checkSupplement(scope.categoryReceipts.find(i=>i.category===request.cmtitle),receipt);
  console.log(JSON.stringify(receipt));
}
