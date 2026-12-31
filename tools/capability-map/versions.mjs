import assert from 'node:assert/strict';
import {balance} from '../../engine/skill-dsl/reserve-book.ts';
import {recordPass} from '../../engine/skill-dsl/event-editions.ts';
import {replyUse} from '../../engine/reply-use.ts';
import {rule} from '../../engine/vm.ts';
import {exact,index,words} from './shared.mjs';

// Compare the two five-seat pools. Only two event bodies are replaced.
// A host guard can change the result without changing a program's ID or body.
const point={
  scope:'回放凭据',effects:'eventChoice',
  earlier:'逐点询问的回放帧没有 pointOffer 字段。',
  current:'逐点询问时记下程序编号和剩余伤害点数，核对询问者及有效分支。此处只比较回放格式。',
  refs:'atomic/events#eventChoice atomic/point-check#pointWindow',
};
const cases=[
  {id:100016,key:'克己',scope:'阶段入口',effects:'phase skip',
    earlier:'未使用或打出杀且手牌超限时才询问。',
    current:'本回合出牌阶段未使用或打出杀即可询问。即使手牌未超限也能选择跳过，为他人打出杀计入记录。',
    refs:'game#enter responses#answer atomic/phase-offer#recordPhase'},
  {id:300007,key:'遗计',scope:'事件程序',effects:'eventChoice distribute',
    earlier:'按次序分牌，接受分配后显式推进到下一点。放弃首点可能失去后续机会。',
    current:'同时私看待分配的两张牌，自选交付次序。按点记录询问，放弃首点后仍会询问下一点。',
    refs:'skill-dsl/event-editions#eventAt atomic/events#eventChoice atomic/events#distribute atomic/point-check#pointWindow'},
  {id:300014,key:'msgs-2048-classic/sk-3572',...point},
  {id:300015,key:'msgs-2153-classic/sk-4660',...point},
  {id:300016,key:'msgs-3664-classic/sk-3667',scope:'事件程序',effects:'recordReply',
    earlier:'有合法目标时仍可放弃。',
    current:'有合法目标时必须选择一人。排除伤害来源、自己及没有可取牌的角色。',
    refs:'skill-dsl/event-editions#recordPass atomic/records#offer atomic/records#recordedReply'},
  {id:700002,key:'msgs-2938-classic/sk-2971',scope:'最后一张闪',effects:'resolveReply replyAllocation',
    earlier:'只接受直接从手牌打出的实体闪。',
    current:'目标本人最后一张闪可含视为材料。逐张核对手牌、装备或储存区到处理区的移动，随选择转交实体材料。',
    refs:'atomic/transfers#lastPhysicalReply atomic/transfer-check#transferMatches'},
  {id:700003,key:'msgs-2973-classic/sk-4835',scope:'代打与禁用',effects:'resolveReply finishCapture chooseAllocation',
    earlier:'友军代闪可能走未响应分支。本人使用闪时未检查忠勇获得牌的本回合禁用。',
    current:'友军代闪视为已有响应，不把代打牌当成本人的闪回收。本人使用闪时也检查本回合禁用。',
    refs:'responses#helped atomic/transfers#recordDefense reply-use#replyUse rules#responses'},
  {id:1300002,key:'msgs-3998-classic/sk-4000',scope:'补摸上限',effects:'reserve',
    earlier:'补后手牌数最多五张。本人四张、伤害来源八张时只补一张。',
    current:'按双方手牌差额摸牌，单次至多五张。同一例子补四张。',
    refs:'atomic/reserves#paymentPlan skill-dsl/reserve-book#balance'},
];

export function versionCases(programs,skills,site){
  const actual=index(programs.rules,r=>r.id,'edition program');
  const byId=index(cases,r=>r.id,'version check');
  exact(cases.filter(c=>c.scope==='事件程序').map(c=>c.id),programs.editions.map(e=>e.id),'Replaced programs');
  const subject=programs.rules.filter(({family,rule:r})=>
    family==='eventPrograms'&&r.repeat==='point'||family==='compiledQueries'&&r.point==='skipPhase'||
    family==='transferPrograms'&&['lastReply','useEnd'].includes(r.trigger)||
    family==='reservePrograms'&&r.less?.[0]==='drawTo');
  exact(byId.keys(),[...subject.map(r=>r.id),...programs.editions.map(e=>e.id)],'Edition-dependent rules');
  const entries=cases.map(({refs,effects,...r})=>{
    const p=actual.get(r.id),binding=skills.find(s=>s.key===r.key)?.executableRules.find(b=>b.id===r.id);
    assert(binding&&p?.rule.key===r.key,'Version owner '+r.id);
    const kinds=words(effects);
    for(const k of kinds)assert(binding.context.includes(k),'Version context '+r.id+' '+k);
    return {...r,effects:kinds,sites:words(refs).map(site)};
  });
  // Evaluate the same inputs on both paths. The full game prefixes are
  // checked by verify-rule-editions and verify-phase-skip in the proof suite.
  const refill=actual.get(1300002).rule;
  assert.deepEqual([0,1].map(v=>balance(refill,4,8,4,v)?.draw),[1,4]);
  assert.deepEqual([0,1].map(v=>balance(refill,1,9,1,v)?.draw),[4,5]);
  assert.deepEqual([0,1].map(v=>rule('closePlay',4,4,1,v)),[1,2]);
  assert.deepEqual([0,1].map(v=>replyUse(v,'evade')),[false,true]);
  assert.deepEqual([0,1].map(v=>recordPass(300016,v)),['放弃',null]);
  return entries;
}
