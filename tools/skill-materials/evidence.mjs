import {createHash} from 'node:crypto';
import {capabilityPatterns} from './parse.mjs';

// Each possible label has a literal witness in a numbered source clause.
// A model can disambiguate competing readings, but cannot invent additional
// terms or put free text, executable effects or URLs into a published row.
const dimensions = {
  trigger: [
    ['leaveDying', /脱离濒死状态/],
    ['entry', /登场时|登场后/],
    ['gameStart', /游戏开始|游戏初始|分发起始手牌/],
    ['turnStart', /回合开始|回合即将开始/],
    ['prepare', /准备阶段|准备时/],
    ['judgePhase', /判定阶段/],
    ['drawPhase', /摸牌阶段/],
    ['play', /出牌阶段/],
    ['discardPhase', /弃牌阶段/],
    ['endPhase', /结束阶段/],
    ['turnEnd', /回合结束/],
    ['round', /轮次|每轮|一轮|本轮|轮开始/],
    ['use', /(?<!不因)使用|打出|响应/],
    ['target', /成为.{0,30}目标|指定.{0,30}目标|选择目标/],
    ['damageDealt', /造成.{0,20}伤害/],
    ['damageReceived', /受到.{0,20}伤害|受伤后/],
    ['health', /失去.{0,12}体力|回复.{0,16}体力|体力值变/],
    ['dying', /濒死/], ['death', /死亡|阵亡|杀死/],
    ['judgement', /判定(?!区|阶段)/], ['pindian', /拼点/],
    ['cardsMoved', /失去.{0,20}牌|获得.{0,20}牌|进入弃牌堆|置入弃牌堆时|移出游戏|弃置/],
    ['resourceChanged', /当[^。；]{0,16}(?:消耗蓄力点时|蓄力点变化时)/],
    ['skillExecuted', /当你执行[“「][^”」]{1,24}[”」]后/],
    ['stanceChanged', /(?:当|一名角色)[^。；]{0,24}(?:叠置|重置|翻面|横置)(?:或横置)?(?:后|时)/],
    ['handThreshold', /当你的手牌数(?:小于|少于)[Xx0-9一二三四五六七八九十]时/],
    ['borrowedSkill', /技能的发动时机.{0,6}发动该技能/],
    ['skillChange', /获得(?![“「][^”」]{1,16}[”」]标记).{0,20}技能|失去.{0,20}技能|觉醒技|使命技/],
    ['continuous', /(?<!非)锁定技|距离|上限|始终|恒为|视为拥有|不计入|在场且与你阵营(?:相同|一致)/],
  ],
  condition: [
    ['notUsed', /不因使用/], ['predictionsCorrect', /预测全部正确/],
    ['overflow', /超额蓄力点/],
    ['formation', /同一队列/],
    ['skillType', /无类型标签|仅有锁定技标签/], ['missingSkill', /你已有的技能除外/],
    ['optional', /可以|可令|可将|是否/], ['locked', /(?<!非)锁定技|必须|须/],
    ['once', /限一次|仅限一次|限定技|一次为限/], ['quota', /每.{0,12}次|至多|不超过|上限|限.{0,4}次/],
    ['count', /数量|张数|人数|点数|等于|少于|多于|不大于|小于|不少于|大于|最多|最少/],
    ['health', /体力|受伤|濒死/], ['suit', /花色|黑桃|红桃|梅花|方块|方片|♠|♥|♣|♦/],
    ['color', /颜色|红色|黑色|同色|异色/], ['family', /类别|种类|类型|基本牌|装备牌|锦囊牌?|延时/],
    ['face', /【(?!已发动】).+?】|牌名|同名/], ['range', /攻击范围|距离|相邻/],
    ['history', /本回合|本阶段|本轮|首次|第一次|上一次|上个|曾|记录|此前/],
    ['faction', /势力|魏势力|蜀势力|群势力|吴势力/], ['role', /主公|主将|副将|忠臣|反贼|内奸/],
    ['status', /横置|翻面|正面|背面|连环状态|明置|暗置/],
    ['majorFaction', /大势力/], ['nonDamage', /非伤害牌/], ['excludeFactionTrick', /势力锦囊牌.{0,5}除外/],
    ['noMaterial', /(?:没有|无)(?:对应的?)?实体牌/],
    ['nonLocked', /非锁定技/],
    ['opponentTurn', /对手的?回合/],
    ['derived', /若|如果|否则|若如此做|以此法|此时/],
  ],
  target: [
    ['self', /你|自己|自身/], ['other', /其他角色|其余角色|另一名|其他玩家/],
    ['player', /一名|一位|任意角色|该角色|目标角色|其选择|令其/],
    ['source', /来源|伤害你|造成伤害的角色|使用者/],
    ['receiver', /受到伤害的角色|受伤角色|目标|受伤害角色/],
    ['all', /所有|各自|每名|每位|依次|各一张/],
    ['many', /若干名|任意名|至多.{1,4}名|两名|三名|名角色各/],
    ['opponent', /对手(?!牌|中)/],
    ['current', /当前回合|回合角色|回合内的角色|正在进行回合/],
    ['card', /牌|装备|锦囊/], ['skill', /非锁定技|技能|获得[“「]|失去[“「]/],
  ],
  cost: [
    ['discard', /弃置|弃掉|弃一张/], ['give', /交给|交予|交出|分配给/],
    ['reveal', /展示|亮出|明置/], ['move', /置于|置入|放置|扣置|移至|移动/],
    ['loseHp', /失去.{0,8}体力(?!上限)/], ['loseCap', /减.{0,8}体力上限|失去.{0,8}体力上限/],
    ['armor', /(?:失去|消耗)(?:[0-9Xx]+点|等量的?|所有)?[“「]?护甲/],
    ['resource', /(?:消耗|失去)(?:(?:至多)?(?:[0-9Xx]+|任意)[点个]|等量的?)[“「]?(?:蓄力|道心|铸造值)/],
    ['mark', /移去(?!(?:该|另一张)[“「]访客[”」])|消耗(?!.{0,7}(?:蓄力|护甲|道心|铸造值))|减少.{0,6}标记/], ['phase', /跳过|放弃.{0,8}摸牌|少摸|结束此阶段/],
    ['card', /将.{0,18}当|(?<!可)以.{0,20}牌|使用一张|打出一张/],
    ['turnOver', /翻面|横置/], ['slot', /废除|封印/],
  ],
  state: [
    ['armor', /护甲/], ['resource', /蓄力[”」]?[点值]|道心[”」]?值|铸造值/],
    ['reserve', /武将牌堆/], ['visitors', /[“「]访客[”」]/],
    ['turnOwner', /当前回合角色|对手的?回合|结束(?:此|当前|其|该角色的|对手的)回合/],
    ['hand', /手牌/], ['equipment', /装备|武器|防具|坐骑|宝物/], ['delays', /判定区|延时锦囊/],
    ['processing', /处理区|结算|生效|判定牌/], ['deck', /(?<!弃)(?<!武将)牌堆|牌库|洗牌/], ['discard', /弃牌堆/],
    ['attached', /武将牌上|武将牌旁|牌下|移出游戏|扣置/], ['health', /体力|伤害|已受伤/],
    ['marks', /标记|获得[“「]|移去[“「]|个[“「]/], ['history', /【已发动】|记录|次数|本回合|本轮|本阶段|本局|每回合/],
    ['loadout', /非锁定技|技能|觉醒|使命|获得[“「]|失去[“「]/], ['identity', /身份|阵营|势力|主公|武将牌/],
    ['stance', /翻面|正面|背面|横置|连环/], ['relation', /距离|范围|座次|相邻|同一队列/],
    ['private', /暗置|扣置|秘密|观看|查看|随机|背面朝上|不可见/],
  ],
  choice: [
    ['accept', /可以|可令|可将|是否/], ['select', /选择|指定|一名|至多|任意|一张|两张/],
    ['branch', /一项|两项|以下|选项|或者|改为|否则/],
    ['reply', /响应|打出|无效|抵消|求桃/], ['parallel', /同时|各选择|议事|谋弈|拼点/],
    ['order', /依次|顺序|任意次序|轮流/], ['random', /随机|任意一张手牌/],
    ['hidden', /暗置|扣置|秘密|观看|查看|拼点|谋弈/], ['reveal', /展示|亮出|明置|公开/],
  ],
  timing: [
    ['before', /之前|前|即将|生效前/], ['during', /时|期间|阶段内|回合内/], ['after', /后|结束|结算完/],
    ['next', /下一|下个|下次/], ['until', /直到|直至|至.{0,20}结束/],
    ['then', /然后|之后|接着|再|若如此做/], ['replace', /改为|代替|防止|取消|转移/],
    ['repeat', /每.{0,10}点|每当|依次|重复|再次|继续|每次/],
    ['turn', /回合/], ['phase', /阶段/], ['round', /本轮|每轮|轮次/], ['game', /整局|本局|游戏|永久/],
  ],
  atom: capabilityPatterns,
};
export const vocabulary=Object.fromEntries(Object.entries(dimensions).map(([name,patterns])=>[name,patterns.map(([label])=>label)]));
export const auditFlags=['ambiguous','externalSkill','unmapped','numeric','ordering','exception','contradiction'];
export const fingerprint=value=>createHash('sha256').update(value).digest('hex');

// Preserve placeholders as source gaps. They have a page identity, but
// there is no rule text on which to ground a paid inference.
const unavailableFingerprints=new Set(['未知','暂无','暂无描述','待补充','未公布','未公开','待定','？','？？？','?','???'].map(fingerprint));
export function unavailable(skill){
  if(skill.source?.pageId===16786&&skill.source.revisionId===37845){
    // This revision supplies a literal placeholder. Even a self-consistent
    // replacement fingerprint and candidate index must not enable inference.
    if(skill.source.title!=='窥目'||skill.generalSource?.pageId!==16782||skill.name!=='窥目'||
       skill.version!=='经典'||skill.historical!==undefined||skill.ruleFingerprint!==fingerprint('未知')||
       skill.index?.count!==2||Object.keys(skill.index.labels).length||
       skill.requirements?.capabilityTags?.length!==0||skill.requirements?.eventHints?.length!==0)
      throw Error('Changed unavailable rule evidence');
  }
  return unavailableFingerprints.has(skill.ruleFingerprint);
}

export function candidates(description,types){
  if(typeof description!=='string'||!description.trim()||!Array.isArray(types)||types.some(s=>typeof s!=='string'))
    throw Error('Invalid source for evidence');
  const clauses=[types.join('、'),...description.split(/(?<=[。；！？;\n])/u).filter(Boolean)];
  const terms=[];
  for(const [scope,patterns] of Object.entries(dimensions))for(const [key,pattern] of patterns){
    const witnesses=clauses.flatMap((text,i)=>pattern.test(text)?[i]:[]);
    if(witnesses.length)terms.push({scope,key,witnesses});
  }
  return {clauses,terms};
}

// Reconstruct only a known, broader version of one detector for lookup.
// All other terms, including new operations, remain part of the request hash.
// The caller must also recheck every selected witness against the new terms.
function previousCandidate(row,scope,key,pattern){
  const witnesses=row.clauses.flatMap((text,i)=>pattern.test(text)?[i]:[]);
  if(!witnesses.length)return;
  const matches=t=>t.scope===scope&&t.key===key;
  const current=row.terms.find(matches);
  if(current?.witnesses.some(i=>!witnesses.includes(i))||current?.witnesses.length===witnesses.length)return;
  const terms=row.terms.filter(t=>!matches(t));
  const order=Object.keys(vocabulary);
  const index=terms.findIndex(t=>order.indexOf(t.scope)>order.indexOf(scope)||
    t.scope===scope&&vocabulary[scope].indexOf(t.key)>vocabulary[scope].indexOf(key));
  terms.splice(index===-1?terms.length:index,0,{scope,key,witnesses});
  return {...row,terms};
}

export const priorPayment=row=>previousCandidate(row,'cost','card',/将.{0,18}当|以.{0,20}牌|使用一张|打出一张/);
export const priorMark=row=>previousCandidate(row,'atom','mark.write',/标记|移去.{0,10}[“「]|获得.{0,10}[“「]/);

// Only positions and vocabulary IDs cross the public boundary. The index
// covers rejected candidates as well, so a downstream checker can test a
// selected label against exactly the source clauses that offered it.
export function indexFor(description,types){
  const {clauses,terms}=candidates(description,types);
  return {count:clauses.length,labels:Object.fromEntries(
    terms.map(({scope,key,witnesses})=>[scope+'.'+key,witnesses]))};
}
const allowed=new Set(Object.entries(vocabulary).flatMap(([scope,names])=>names.map(key=>scope+'.'+key)));
export function checkIndex(index){
  if(!index||Object.keys(index).sort().join(' ')!=='count labels'||!Number.isSafeInteger(index.count)||index.count<2||
      !index.labels||Array.isArray(index.labels)||typeof index.labels!=='object')throw Error('Invalid clause index');
  for(const [code,ids] of Object.entries(index.labels)){
    if(!allowed.has(code)||!Array.isArray(ids)||!ids.length||
        ids.some((n,i)=>!Number.isSafeInteger(n)||n<0||n>=index.count||i>0&&n<=ids[i-1]))
      throw Error('Invalid evidence coordinates');
  }
}

export function sourceCandidate(skill,description){
  if(skill.admission!=='material-only'||skill.ruleFingerprint!==fingerprint(description))throw Error('Material provenance mismatch');
  const {clauses,terms}=candidates(description,skill.types);
  return {skill,clauses,terms};
}

export function validateDecision(row,decision){
  if(!decision || Object.keys(decision).sort().join(' ')!=='flags use' ||
      !Array.isArray(decision.use)||!Array.isArray(decision.flags))throw Error('Invalid decision fields');
  const {use,flags}=decision;
  if(new Set(use).size!==use.length || new Set(flags).size!==flags.length ||
    use.some(n=>!Number.isSafeInteger(n)||n<0||n>=row.terms.length) ||
    flags.some(s=>!auditFlags.includes(s)))throw Error('Out-of-domain analysis choice');
  if(!use.some(n=>row.terms[n].scope==='atom') && !flags.includes('unmapped'))
    throw Error('Missing operation or explicit coverage gap');
  return {use:[...use],flags:[...flags].sort()};
}

export function projected(row,decision){
  const {skill,terms}=row;
  const {use,flags}=validateDecision(row,decision);
  const byScope=Object.fromEntries(Object.keys(vocabulary).map(key=>[key,[]]));
  for(const index of use){
    const {scope,key,witnesses}=terms[index];
    byScope[scope].push([key,witnesses]);
  }
  return {id:skill.id,revision:skill.source.revisionId,ruleFingerprint:skill.ruleFingerprint,
    facts:byScope,flags,reviewStatus:'unreviewed',admission:'material-only'};
}

export function checkPublished(row,skill){
  if(!row || Object.keys(row).sort().join(' ')!=='admission facts flags id reviewStatus revision ruleFingerprint' ||
    row.id!==skill.id || row.revision!==skill.source.revisionId || row.ruleFingerprint!==skill.ruleFingerprint ||
    row.admission!=='material-only'||row.reviewStatus!=='unreviewed')throw Error('Mismatched analysis identity');
  if(!row.facts || Object.keys(row.facts).sort().join(' ')!==Object.keys(vocabulary).sort().join(' ') ||
     !Array.isArray(row.flags)||new Set(row.flags).size!==row.flags.length||row.flags.some(x=>!auditFlags.includes(x)))
    throw Error('Unknown analysis dimension');
  for(const [name,pairs] of Object.entries(row.facts)){
    if(!Array.isArray(pairs)||new Set(pairs.map(x=>x[0])).size!==pairs.length ||
      pairs.some(x=>!Array.isArray(x)||x.length!==2||!vocabulary[name].includes(x[0])||
        !Array.isArray(x[1])||!x[1].length||x[1].some((n,i)=>!Number.isSafeInteger(n)||n<0||i>0&&n<=x[1][i-1])))
      throw Error('Unsupported evidence code or witness');
  }
  if(unavailable(skill))throw Error('Unavailable source cannot be analyzed');
  if(skill.index){
    checkIndex(skill.index);
    for(const [scope,pairs] of Object.entries(row.facts))for(const [key,ids] of pairs){
      if(JSON.stringify(skill.index.labels[scope+'.'+key])!==JSON.stringify(ids))
        throw Error('Unsupported source witness');
    }
  }
  if(!row.facts.atom.length&&!row.flags.includes('unmapped'))throw Error('Missing operation evidence');
}
