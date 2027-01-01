import assert from 'node:assert/strict';
import {balance} from '../../engine/skill-dsl/reserve-book.ts';
import {replyUse} from '../../engine/reply-use.ts';
import {rule} from '../../engine/vm.ts';
import {exact,index,words} from './shared.mjs';

// Verify the installed rule and its execution sites together.
const point={
  scope:'回放凭据',effects:'eventChoice',
  current:'逐点询问时记下程序编号和剩余伤害点数，核对询问者及有效分支。',
  refs:'atomic/events#eventChoice atomic/point-check#pointWindow',
};
const cases=[
  {id:100016,key:'克己',scope:'阶段入口',effects:'phase skip',
    current:'本回合出牌阶段未使用或打出杀即可询问。即使手牌未超限也能选择跳过，为他人打出杀计入记录。',
    refs:'game#enter responses#answer atomic/phase-offer#recordPhase'},
  {id:300007,key:'遗计',scope:'事件程序',effects:'eventChoice distribute',
    current:'同时私看待分配的两张牌，自选交付次序。按点记录询问，放弃首点后仍会询问下一点。',
    refs:'atomic/events#eventChoice atomic/events#distribute atomic/point-check#pointWindow'},
  {id:300014,key:'msgs-2048-classic/sk-3572',...point},
  {id:300015,key:'msgs-2153-classic/sk-4660',...point},
  {id:300016,key:'msgs-3664-classic/sk-3667',scope:'事件程序',effects:'recordReply',
    current:'有合法目标时必须选择一人。排除伤害来源、自己及没有可取牌的角色。',
    refs:'atomic/records#offer atomic/records#recordedReply'},
  {id:700002,key:'msgs-2938-classic/sk-2971',scope:'最后一张闪',effects:'resolveReply replyAllocation',
    current:'目标本人最后一张闪可含视为材料。逐张核对手牌、装备或储存区到处理区的移动，随选择转交实体材料。',
    refs:'atomic/transfers#lastPhysicalReply atomic/transfer-check#transferMatches'},
  {id:700003,key:'msgs-2973-classic/sk-4835',scope:'代打与禁用',effects:'resolveReply finishCapture chooseAllocation',
    current:'友军代闪视为已有响应，不把代打牌当成本人的闪回收。本人使用闪时也检查本回合禁用。',
    refs:'responses#helped atomic/transfers#recordDefense reply-use#replyUse rules#responses'},
  {id:1300002,key:'msgs-3998-classic/sk-4000',scope:'补摸上限',effects:'reserve',
    current:'按双方手牌差额摸牌，单次至多五张。本人四张、伤害来源八张时补四张。',
    refs:'atomic/reserves#paymentPlan skill-dsl/reserve-book#balance'},
];

export function ruleCases(programs,skills,site){
  const actual=index(programs.rules,r=>r.id,'checked program');
  const byId=index(cases,r=>r.id,'rule check');
  const subject=programs.rules.filter(({family,rule:r})=>
    family==='eventPrograms'&&(r.repeat==='point'||r.record?.[1]==='actualDamage')||family==='compiledQueries'&&r.point==='skipPhase'||
    family==='transferPrograms'&&['lastReply','useEnd'].includes(r.trigger)||
    family==='reservePrograms'&&r.less?.[0]==='drawTo');
  exact(byId.keys(),subject.map(r=>r.id),'Checked rules');
  const entries=cases.map(({refs,effects,...r})=>{
    const p=actual.get(r.id),binding=skills.find(s=>s.key===r.key)?.executableRules.find(b=>b.id===r.id);
    assert(binding&&p?.rule.key===r.key,'Rule owner '+r.id);
    const kinds=words(effects);
    for(const k of kinds)assert(binding.context.includes(k),'Rule context '+r.id+' '+k);
    return {...r,effects:kinds,sites:words(refs).map(site)};
  });
  const refill=actual.get(1300002).rule;
  assert.equal(balance(refill,4,8,4)?.draw,4);
  assert.equal(balance(refill,1,9,1)?.draw,5);
  assert.equal(rule('closePlay',4,4,1),2);
  assert(replyUse('evade')&&!replyUse('assist'));
  assert.equal(actual.get(300016).rule.record[5],null);
  assert.equal(actual.get(300007).rule.allocation.amount,2);
  return entries;
}
