import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Training evidence is independent of the installed version ledger. Pin the
// actual branch, including its enclosing handler, rather than a name match.
const files=new Map();
function site(file,handler,line,snippet,scope,kind){
  if(!files.has(file)){
    const source=readFileSync(new URL('../../'+file,import.meta.url),'utf8');
    files.set(file,source.split(/\r?\n/));
  }
  const lines=files.get(file);
  const declaration=lines.slice(0,line).findLast(s=>/^export (?:function |const )/.test(s));
  assert(lines[line-1]?.includes(snippet)&&
    new RegExp('^export (?:function |const )'+handler+'\\b').test(declaration),
    'Stale native reference '+file+':'+line+' '+handler);
  return Object.freeze({file,line,handler,scope:'训练模式参考。'+scope,...(kind?{kind}:{})});
}

const invasion='engine/abilities/invasion.ts';
const filters='engine/abilities/filters.ts';
const seizure='engine/abilities/seizure.ts';
const raid=[
  site(invasion,'openRaid',16,'kind:"invasionEnd"',
    '群体锦囊使用时记录首名存活的祸首持有者，不能由此确定国战多持有者顺序。','invasionEnd'),
  site(invasion,'blocksRaid',19,'has(p,"祸首")','与巨象共用免疫检查，仅跳过当前受影响角色。'),
  site(invasion,'dealer',24,'e.kind==="invasionEnd" && e.card===card',
    '按结算栈中相同实体牌读取伤害来源，无匹配时保留原使用者。','invasionEnd'),
];
const gender=[
  site(filters,'doubleDodge',80,'has(p,"肉林")','分别检查杀的使用者和目标持技时对侧的性别。'),
  site('engine/use.ts','applyCard',298,'g.scenario.training&&doubleDodge(p,t)',
    '仅在杀的响应计数中取较大值，仍可能叠加其他修正。','attack'),
];
const clan=[
  site(filters,'extendedLimit',69,'has(p,"血裔") && isCaptain(g,p)',
    '仅训练主公计入其他未死亡群角色，人数由 clanLimit 加倍，其他上限修正仍生效。'),
];
const armor=[
  site('engine/rules.ts','item',88,'g.scenario.training && has(p,"八阵")',
    '仅在防具效果未被抑制且栏内无牌时返回八卦阵名称，不产生实体装备。'),
];
function pressure(duel){
  return [
    site(seizure,'intimidates',40,'has(p,"止啼") && threatens',
      '只筛选攻击范围内受伤的其他存活者，手牌上限扣减由 extendedLimit 计算。'),
    site(seizure,'afterInjury',58,'kind:"seizure",window:{owner:target,target:source',
      '受伤时要求存在异于本人的来源且已有废除栏，处理选择时再检查资格。','seizure'),
    site(seizure,'wonClash',66,'cause:cards.length?"拼点":"决斗"',duel,'seizure'),
    site(seizure,'seizure',115,'p.disabled=p.disabled.filter',
      '只恢复仍被废除的选中栏，资格检查还要求初始牌面具有夺锐。','seizure'),
  ];
}

const references=new Map([
  ['bbea87118a2b199432c746cc03f7544a064f4a68ae3905c9d502def158086988',raid],
  ['23e36f524d52d8fcb9423d823d66a67059108fda85f2b5f3565e866a896cd510',gender],
  ['3c4be82e8d591659b83c7971040fde539d7ab4b6830741355102e42997abe7c4',clan],
  ['2355f38118659c5aae828a202cdf3320ad2611a2a9fd48a712a21b5e6ecce4cc',
    pressure('决斗按最后一次未响应开窗，未核实是否实际造成伤害。拼点仅接受胜方。')],
  ['a6aca81cd98b4881167785659cd59b427f6d30ac4cf04fe199f32c0c41abc7e9',
    pressure('拼点胜方与决斗最后一次未获响应的一方共用恢复窗口，仍须复验距离和受伤状态。')],
  ['15386c04ae2bbaa0d89fdecdc8fc761923220714af9c4d5b46cf153f584ecd42',armor],
  ['66c774b7b3e100640aebe3f3d51eb6e9592825544d06d515e6f584aa2b2eed68',armor],
]);

export function nativeReferences(v){
  return references.get(v.ruleFingerprint)?.slice()??[];
}
