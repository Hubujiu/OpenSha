import {isDeepStrictEqual} from 'node:util';

// These skill templates put the name of a marker in the owner field.
// Only associate one with an included general after independently
// parsing the exact primary skill that names it. Each marker keeps
// its original declared owner, template history and separate identity.
const reviewed=[
  {page:12384,revision:20348,title:'六经',label:'“六经”',reference:[12385,20349],
    owner:'马日磾',general:[4402,38213],parent:[4403,20346,'承业',
      '76f1c757491721ee10b257d667d69ff384e25306e213b16452cd57e59e458f08'],
    variants:[['','4204f313f5f57ed35b09733679bd0c0cbad9d563a7f04f34e9988494ca10bb0c']]},
  {page:4846,revision:43298,title:'命运签',label:'“命运签”',reference:[4847,10927],
    owner:'周群',general:[3899,41762],parent:[3902,43304,'天算',
      '8f8a41d80d6c3fc22eff84e24d2b238020188bf22bb7e866add4b9d0dc1509c2'],
    variants:[['','bc33932aef539586f6d3954db03d53d76a788132ab0a0f27424d775d8d03fc09']]},
  {page:13464,revision:25661,title:'“五灵”标记',label:'“五灵”标记',reference:[13464,25661],
    owner:'神华佗',general:[13459,37636],parent:[13463,40282,'五灵',
      '0562b63e6ecd9069bdef799dfe347f87c685c6868fb190d067721343e5dd8422'],
    variants:[['','cc87877b5f7eef40873fba9dea9ae219a40ce782bd134e6451518459f4d6ea15'],['测试服原版','2c458a002ba8860a567fc5155d6c3035da73a57478e138cc0fa98e580aacde44'],['测试服2版','2026bcf83e118df4a5c4016f175439e85f28b6dbbdc7869f08bd987b5469d484']]},
];

export const linkedPage=id=>reviewed.some(row=>row.page===id);

export function ownerLink(source,label,skills){
  const a=reviewed.find(row=>row.page===source.pageId);
  if(!a)return;
  if(source.revisionId!==a.revision||source.title!==a.title||label!==a.label)
    throw Error('Unreviewed linked rule revision or label');
  const [page,revision,name,digest]=a.parent;
  const primary=skills.find(s=>s.source.pageId===page&&s.version==='经典'&&!s.historical);
  if(!primary||primary.source.revisionId!==revision||primary.name!==name||
    primary.ruleFingerprint!==digest||primary.ownerType!==undefined||primary.generalName!==a.owner||
    primary.generalSource.pageId!==a.general[0]||primary.generalSource.revisionId!==a.general[1])
    throw Error('Missing verified primary skill for '+label);
  const [pageId,revisionId]=a.reference;
  const evidence={declaredOwner:label,primarySkill:primary.id,reference:{pageId,revisionId,title:label,
    revisionUrl:'https://wiki.biligame.com/msgs/index.php?oldid='+revisionId}};
  return {name:a.owner,id:primary.generalId,evidence};
}

export function checkLinkedRules(skills,universe=skills){
  const slots=new Map();
  let count=0;
  for(const s of skills){
    const row=reviewed.find(r=>r.page===s.source.pageId);
    if(!row){
      if(s.ownerType==='linked'||s.ownerLink!==undefined)throw Error('Unexpected linked rule');
      continue;
    }
    const expected=ownerLink(s.source,s.ownerLink?.declaredOwner,universe);
    const key=s.historical??'';
    const labels=slots.get(row)??new Set();
    if(s.ownerType!=='linked'||s.name!==row.title||s.version!=='经典'||s.ordinal!=='1'||s.derived!==false||
       s.generalId!==expected.id||s.generalName!==expected.name||!isDeepStrictEqual(s.ownerLink,expected.evidence)||
       !row.variants.some(([v,digest])=>v===key&&digest===s.ruleFingerprint)||labels.has(key))
      throw Error('Incorrect linked rule evidence');
    labels.add(key);slots.set(row,labels);count++;
  }
  for(const [row,labels] of slots)if(labels.size!==row.variants.length)throw Error('Incomplete linked histories');
  return count;
}
