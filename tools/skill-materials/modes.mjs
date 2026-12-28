import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Reviewed template and exact array tokens, pinned independently of the
// skill source. A full mode name is not an alias for the short wiki token.
export const template=Object.freeze({pageId:187,revisionId:40441,
  url:'https://wiki.biligame.com/msgs/index.php?oldid=40441',
  sha256:'6a44e508e91086b8462a7556bb7b8f034e6fbfff732ce613a78b37d69bb7b388'});
const tokens=new Map([['国战','国'],['1V1','1V1']]);
export function verifyTemplate(source){
  if(createHash('sha256').update(source).digest('hex')!==template.sha256)throw Error('Unexpected mode template');
  const compact=source.replace(/\s/g,'');
  for(const [mode,token] of tokens){
    const membership='#arraysearch:技能版本|'+token;
    if(!compact.includes('有'+mode+'版本|{{'+membership+'}}'))throw Error('Undeclared variant '+mode);
    for(const attr of ['类型','描述']){
      const mark='|'+mode+'技能'+attr+'=';
      const rule=compact.split(mark)[1]?.split('|'+mode+'技能'+(attr==='类型'?'描述':'台词')+'=')[0];
      if(!rule?.includes('#if:{{{'+mode+'技能'+attr+'|}}}')||
        !rule.includes('#if:{{#var:有'+mode+'版本}}|'+(attr==='类型'?'{{{经典技能类型|}}}':'{{#var:经典技能描述}}')))
        throw Error('Missing mode inheritance '+mode+attr);
    }
  }
  return true;
}

export function resolveMode(args,declared,version){
  const token=tokens.get(version);
  const description=args[version+'技能描述'],types=args[version+'技能类型'];
  const fromClassic=token&&declared.includes(token)&&args['经典技能描述']?.trim();
  const useText=!!fromClassic&&!description?.trim();
  const useTypes=!!fromClassic&&!types?.trim()&&!!args['经典技能类型']?.trim();
  const defaults=useText||useTypes?
    {pageId:template.pageId,revisionId:template.revisionId,token,from:'经典',description:useText,types:useTypes}:undefined;
  return {description:useText?args['经典技能描述']:description,types:useTypes?args['经典技能类型']:types,defaults};
}

export function verifyDefaults(row,byId,classicId){
  const ref=row.modeDefaults;
  if(ref===undefined)return;
  const source=byId.get(classicId);
  if(!ref||Object.keys(ref).sort().join(' ')!=='description from pageId revisionId token types'||
    ref.pageId!==template.pageId||ref.revisionId!==template.revisionId||ref.from!=='经典'||
    !tokens.has(row.version)||tokens.get(row.version)!==ref.token||typeof ref.description!=='boolean'||
    typeof ref.types!=='boolean'||!ref.description&&!ref.types||source?.version!=='经典'||
    source.name!==row.name||source.ordinal!==row.ordinal||source.derived!==row.derived||
    source.source.revisionId!==row.source.revisionId||source.source.pageId!==row.source.pageId||
    source.generalId!==row.generalId||source.historical!==row.historical||
    ref.description&&source.ruleFingerprint!==row.ruleFingerprint||
    ref.types&&(!source.types.length||JSON.stringify(source.types)!==JSON.stringify(row.types)))
    throw Error('Unverified mode inheritance: '+row.id);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  verifyTemplate(readFileSync(process.argv[2],'utf8'));
  console.log('Verified the skill template, revision '+template.revisionId+'.');
}
