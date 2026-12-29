import {ownerLink,checkLinkedRules} from './links.mjs';
import {resolveMode} from './modes.mjs';
import {createHash} from 'node:crypto';

export const excludedPacks = new Set([
  '废案武将', '废将', 'NPC武将', '守卫剑阁（英魂）', '守卫剑阁（器械）',
  '驱鬼逐邪', '守卫剑阁2026（魏）', '守卫剑阁2026（蜀）', '缘包',
  '武将试炼专属', '摸金模式专属',
]);

export const excludedCategoryNames = new Set(['废案武将','废将','NPC武将','活动场NPC','特殊关卡NPC']);
export const materialScope = () => ({
  generalCategory:'分类:武将',skillCategory:'分类:技能',excludedPacks:[...excludedPacks],
  versions:'all described current skill-page variants',
});

export const capabilityPatterns = [
  ['card.draw', /摸.{0,16}张牌|摸牌/],
  ['card.move', /获得.{0,30}牌|交给|交予|移动.{0,20}牌|交换.{0,15}牌|置于/],
  ['card.discard', /弃置|弃牌(?!堆)/],
  ['card.viewAs', /当作|视为.{0,30}(使用|打出)|(?:牌|】|”|」|）|只能|仅能|可以)当【[^】]{1,8}】(?:或【[^】]{1,8}】)?(?:使用|打出)/],
  ['card.use', /(?<!不因)使用.{0,40}(牌|杀|闪|桃|酒)/],
  ['card.respond', /打出|响应/],
  ['card.reveal', /展示|亮出|明置/],
  ['card.inspect', /观看|查看/],
  ['card.deckOrder', /牌堆顶|牌堆底|顺序|排序/],
  ['card.search', /(?<!弃)(?<!武将)牌堆.{0,30}(获得|寻找)|获得牌堆|检索/],
  ['card.shuffle', /洗牌/],
  ['card.discardHand', /弃置所有手牌/],
  ['card.distribute', /牌(?:可以|随机|全部|（[^。；，]{1,10}）)?分配(?:给|并扣置)|(?:观看|查看)牌堆顶[^。；，]{0,18}牌，?并?分配给/],
  ['card.distributeAttached', /将[“「][^”」]{1,12}[”」]牌分配给/],
  ['card.enterDiscard', /(?:置入|进入|移入|放入|放进)弃牌堆/],
  ['card.searchDiscard', /从(?:牌堆(?:或者?|和|与|、))?弃牌堆(?:中|内)?(?:随机|选择并)?(?:获得|寻找|选择|亮出|取出|检索)|(?:选择|获得|检索)(?:一张|任意张)?弃牌堆(?:中|内|的)/],
  ['card.classify', /伤害类(?:的)?(?:锦囊|基本|卡)?牌|(?:^|\s)[^\s-]{1,6}-(?:【[^】]+】|基本牌|装备牌|锦囊牌)/],
  ['health.damage', /伤害(?!类(?:的)?(?:锦囊|基本|卡)?牌)/],
  ['health.lose', /失去.{0,12}体力/],
  ['health.recover', /回复.{0,12}体力|恢复.{0,12}体力/],
  ['health.max', /体力上限/],
  ['armor.gain', /获得(?:[0-9Xx]+点|等量的?)[“「]?护甲/],
  ['armor.lose', /(?:失去|消耗|移去)(?:[0-9Xx]+点|等量的?|所有)?[“「]?护甲/],
  ['resource.gain', /获得(?:[0-9Xx]+[点个]|等量的?)[“「]?(?:蓄力|道心|铸造值)/],
  ['resource.spend', /(?:消耗|失去)(?:(?:至多)?(?:[0-9Xx]+|任意)[点个]|等量的?)[“「]?(?:蓄力|道心|铸造值)/],
  ['resource.limit', /蓄力点上限(?:减半|[+＋－-]|增加|减少|调整)/],
  ['resource.overflow', /超额蓄力点/],
  ['query.healthFloor', /体力值[-－][0-9]+且至少为[0-9]+/],
  ['query.healthDelta', /体力值变化后.{0,24}本次变化的值/],
  ['resource.query', /消耗的?蓄力点|蓄力[”」]?[点值](?:数|的数量|已满|上限|达到)|道心[”」]?值不小于/],
  // Explicit skill grants, resources and borrowed character cards are distinct from markers.
  ['mark.write', /标记|移去(?!(?:该|另一张)[“「]访客[”」]).{0,10}[“「]|获得(?!(?:[0-9Xx]+[点个]|等量的?)[“「](?:护甲|蓄力|道心|铸造值)[”」]|技能[“「]|(?:一个)?[“「][^”」]{1,20}[”」](?:中包含的)?技能).{0,10}[“「]/],
  ['skill.acquire', /获得(?![“「][^”」]{1,16}[”」]标记)(?:.{0,40}(技能|技)|[“「])/],
  ['skill.disable', /失去.{0,40}技能|技能失效|非锁定技.{0,10}(?:无效|失效)/],
  ['rule.modify', /不能|不计入|无距离限制|无次数限制|无视/],
  ['usage.spent', /【已发动】/],
  ['usage.limit', /限.{0,5}次|限定技|次数/],
  ['phase.control', /跳过|执行.{0,12}阶段|阶段结束|结束此阶段/],
  ['turn.interrupt', /结束(?:此|当前|本|其|该角色的|对手的)回合|(?:令|使).{0,8}回合立即结束/],
  ['turn.extra', /额外.{0,12}回合|额外.{0,12}阶段/],
  ['event.cancel', /无效|防止.{0,12}伤害|取消/],
  ['event.replace', /改为|转移.{0,12}伤害/],
  ['choice.request', /选择|可以|令一名|指定/],
  ['choice.simultaneous', /同时.{0,12}(选择|展示)|议事|谋弈/],
  ['response.delegate', /其他.{0,15}角色.{0,20}打出|依次.{0,15}打出/],
  ['judgement.resolve', /判定(?!区|阶段)/],
  ['judgement.replace', /判定牌.{0,12}(替换|代替)|代替.{0,12}判定牌|改判/],
  ['contest.pindian', /拼点/],
  ['status.chain', /横置|重置|连环/],
  ['status.turnOver', /翻面|翻至正面|翻至背面/],
  ['relation.distance', /距离|攻击范围/],
  ['relation.seat', /座次|交换位置|座位/],
  ['character.transform', /替换.{0,15}武将|变更武将|变身/],
  ['mission.state', /使命技|使命成功|使命失败|觉醒技/],
  ['history.phaseInjury', /(?:本|此)阶段(?:内)?没有(?:角色)?受到过伤害/],
  ['history.recordFace', /(?<!已)记录(?:一种非基本牌的类别|一个非装备牌牌名|此(?:牌的)?牌名|牌名)/],
  ['history.query', /本回合.{0,30}(过|第一次)|记录|本轮.{0,20}过|上个回合/],
  ['zone.disableJudgement', /(?:废除|封印)[^。，；]{0,14}判定区/],
  ['zone.disableEquipment', /(?:废除|封印)[^。，；]{0,14}装备区/],
  ['card.blockHand', /(?:不能|无法|不可)(?:使用或打出|使用和打出|使用、打出|使用|打出)(?:其|的)?手牌/],
  ['rule.ignoreArmor', /无视(?:其|目标角色的?|对方的?|其他角色的?)?防具/],
  ['rule.unlimitedDistance', /(?:使用|打出)[^。，；]{0,24}(?:无|没有|不受)距离限制/],
  ['usage.increase', /次数永久[+＋]|次数上限(?:增加|[+＋])(?:[0-9一二三四五六七八九十Xx]+|等于)/],
  ['rule.unlimitedTarget', /(?:对其|对该角色|对这些角色)[^。，；]{0,12}(?:无|没有)(?:距离[与和、或]次数|次数[与和、或]距离)限制/],
  ['equipment.slot', /装备栏|装备区.{0,8}废除|废除.{0,8}装备区/],
  ['card.remove', /移出游戏|移出本局游戏/],
  ['card.relabel', /视为【[^】]+】|(?:牌|♠|♣|♥|♦).{0,4}视为[♠♣♥♦]/],
  ['query.handLimit', /手牌上限/],
  ['query.wounded', /视为已受伤|视为未受伤/],
  ['skill.virtual', /视为拥有.{0,12}(?:技能|主公技)/],
  ['card.introduce', /游戏外|洗入牌堆|加入游戏|置入游戏/],
  ['equipment.virtual', /视为.{0,15}(?:装备|拥有防具|拥有武器)|如同装备/],
  ['skill.modify', /修改(?:技能)?[“「]|你令本局[“「].{1,24}[”」].{0,12}(?:添加|减少)|你(?:执行|发动)?[“「].{1,24}[”」].{0,28}(?:预测|改为|张数[+-])/],
  ['relation.ally', /在场且与你阵营(?:相同|一致)|全场友(?:势力)?武将数/],
  ['choice.predict', /可预测的牌数|预测.{0,10}的结果|预测全部|预测.{0,6}验证/],
  ['skill.repeat', /技能可以再次发动/],
  ['skill.amplify', /执行效果的值均[+＋]/],
  ['rule.increaseHandLimit', /手牌上限与使用[^。；]{1,22}次数永久[+＋]/],
  ['card.repeatResolution', /额外结算|多结算一次|再次结算|结算两次/],
  ['card.gainNamed', /获得.{0,5}张[“「][^”」]{1,12}[”」]/],
  ['damage.adjustChain', /传导.{0,8}伤害(?:值)?[+＋－-]/],
  ['health.set', /体力(?:值|上限)?(?:调整|回复|恢复)至/],
  ['character.removeDeputy', /移除.{0,8}副将(?:的武将牌)?/],
  ['status.restore', /复原(?:其|你的?|该角色的?)?武将牌/],
  ['query.forceRange', /视为在.{0,8}攻击范围内/],
  ['choice.requireWhen', /则此技能必须发动|则你须发动|则必须发动此技能/],
  ['query.formation', /同一队列/],
  ['character.conceal', /暗置(?:其|你|该角色的)?(?:主将|副将|武将牌)/],
  ['rule.blockReveal', /不可明置|不能明置/],
  ['card.claimDiscard', /弃牌堆(?:时|后|内|中)[^。；]{0,32}(?:获得之|获得其中|选择并获得)/],
  ['query.factionCount', /势力数|势力的数量/],
  ['query.factionSize', /大势力|小势力/],
  ['query.matchFaction', /与.{1,9}势力相同的角色/],
  ['query.population', /场上角色数|存活角色数/],
  ['query.handSum', /手牌(?:张)?数之和/],
  ['query.halfDown', /一半.{0,6}向下取整/],
  ['card.distributeDiscard', /随机将.{0,8}弃置牌交给|弃置的?牌(?:可以)?分配给/],
  ['card.attachDiscard', /置入弃牌堆时[^。；]{0,70}将此牌置于[^。；]{0,6}武将牌上/],
  ['relation.addDistance', /距离[+＋－-][Xx0-9]/],
  ['query.rangeCount', /攻击范围内(?:含有|包含).{0,12}角色数/],
  ['target.excludePrevious', /(?:不[可能得]|无法)连续指定(?:相同|同一)(?:的|名)?目标/],
  ['phase.skipOverlap', /跳过的阶段.{0,8}(?:重叠|重复)/],
  ['choice.optionSubset', /选择任意(?:个|项|数量的)选项/],
  ['response.forbid', /(?:不能|不可|无法|不得)(?:被)?(?:其他角色)?响应/],
  ['card.gainDamage', /获得(?:造成|对[^，。；]{0,8}造成)(?:此|本次|该)伤害的牌/],
  ['card.takeEach', /获得每名其他角色区域[内里中]的一张牌/],
  ['usage.firstCard', /每回合(?:你)?使用的第一张牌/],
  ['card.discardSuit', /弃置与[^。；，]{1,10}花色相同的所有牌/],
  ['card.drawTo', /(?:手牌|手牌数)摸至|将手牌补至/],
  ['card.discardMinimum', /弃置至少[^，。；]{1,8}张(?:手)?牌/],
  ['card.attachNamed', /置于[^，。；]{1,12}武将牌上[^。；]{0,25}称为/],
  ['card.drawEqual', /摸等量的?牌/],
  ['card.keepAndDiscard', /选择[^。；]{1,23}牌，然后弃置其余的?牌/],
  ['character.drawReserve', /剩余武将牌堆.{0,10}随机获得.{0,5}武将牌/],
  ['character.replenishReserve', /剩余武将牌堆.{0,18}补至/],
  ['character.removeVisitor', /移去(?:该|另[一二两三四五六七八九十0-9]+张)[“「]访客[”」]/],
  ['skill.invokeBorrowed', /技能的发动时机.{0,6}发动该技能/],
  ['skill.acquireByFaction', /根据势力获得.{0,6}技能/],
  ['skill.acquireMissing', /获得[^。；]{0,28}技能（你已有的技能除外）/],
  ['faction.change', /势力.{0,8}(改为|变更)|改变势力|变更势力/],
];

export function splitTopLevel(text, separator = '|') {
  const parts = [];
  let start = 0;
  let braces = 0;
  let links = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.startsWith('{{', i)) { braces++; i++; }
    else if (text.startsWith('}}', i)) { braces--; i++; }
    else if (text.startsWith('[[', i)) { links++; i++; }
    else if (text.startsWith(']]', i)) { links--; i++; }
    else if (text[i] === separator && braces === 0 && links === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
    if (braces < 0 || links < 0) throw new Error('Unbalanced wiki markup');
  }
  if (braces || links) throw new Error('Unclosed wiki markup');
  parts.push(text.slice(start));
  return parts;
}

export function templates(text) {
  const clean = text.replace(/<!--[\s\S]*?-->/g, '');
  const stack = [];
  const result = [];
  for (let i = 0; i < clean.length - 1; i++) {
    if (clean.startsWith('{{', i)) { stack.push(i); i++; }
    else if (clean.startsWith('}}', i)) {
      const start = stack.pop();
      if (start === undefined) throw new Error('Unbalanced wiki template');
      const fields = splitTopLevel(clean.slice(start + 2, i));
      const name = fields.shift().trim().replace(/^Template:|^模板:/i, '');
      const args = Object.create(null);
      for (const field of fields) {
        const at = field.indexOf('=');
        if (at >= 0) {
          const key = field.slice(0, at).trim();
          if (Object.hasOwn(args, key) && args[key] !== field.slice(at + 1).trim()) throw new Error(`Duplicate wiki field: ${key}`);
          args[key] = field.slice(at + 1).trim();
        }
      }
      result.push({name, args});
      i++;
    }
  }
  if (stack.length) throw new Error('Unclosed wiki template');
  return result;
}

export function plain(value = '') {
  let text = value.replace(/<!--[\s\S]*?-->/g, '').replace(/<br\s*\/?\s*>/gi, ' ');
  text = text.replace(/\[\[(?:File|Image|文件|图像):[^\]]*\]\]/gi, '');
  text = text.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, title, label) => label ?? title);
  for (let i = 0; i < 12 && /\{\{[^{}]+\}\}/.test(text); i++) {
    text = text.replace(/\{\{([^{}]+)\}\}/g, (_, body) => {
      const [kind,...args] = body.split('|').map(part => part.trim());
      if (kind === '技能/引用' && args.length >= 1) return args[0];
      if (kind === '版本对比' && (args[0] === '划去' || args.length === 1 && args[0] === '重做')) return '';
      if (kind === '势力技' && args.length === 1) return args[0] + '势力技，';
      if ((kind === '注音' || kind === '悬浮框') && args.length === 2)
        return args[0] + '（' + args[1] + '）';
      return args.at(-1) ?? kind;
    });
  }
  return text.replace(/<[^>]*>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

export function list(value = '') {
  return [...new Set(plain(value).split(/[,，、;]/).map(item => item.trim()).filter(Boolean))];
}

export function sourceFor(page) {
  const revision = page.revisions?.[0];
  if (!Number.isInteger(page.pageid) || page.pageid < 1 || !Number.isInteger(revision?.revid)) {
    throw new Error(`Missing revision identity: ${page.title}`);
  }
  return {
    site: 'biligame-msgs', pageId: page.pageid, title: page.title,
    revisionId: revision.revid, revisionTimestamp: revision.timestamp,
    url: `https://wiki.biligame.com/msgs/${encodeURIComponent(page.title).replaceAll('%2F', '/')}`,
    revisionUrl: `https://wiki.biligame.com/msgs/index.php?oldid=${revision.revid}`,
  };
}

export function wikiText(page) {
  const revision = page.revisions?.[0];
  const text = revision?.slots?.main?.['*'] ?? revision?.['*'];
  if (typeof text !== 'string') throw new Error(`Missing source text: ${page.title}`);
  return text;
}

// Limit source repairs to the observed revision and exact malformed
// boundary. A future edit is parsed strictly and can require fresh review.
export function reviewedGeneral(page, source) {
  const raw = wikiText(page);
  if (source.pageId === 3086 && source.revisionId === 41491 && source.title === '刘谌' &&
      raw.endsWith('}}\n}}') && raw.startsWith('{{武将\n'))
    return {text: raw.slice(0,-3), repair: 'extra-terminal-close'};
  if (source.pageId === 16701 && source.revisionId === 37480 && source.title === '神司马懿（应天）' &&
      raw.match(/^\|别称=/gm)?.length === 2 && /\n\|别称=\n/.test(raw))
    return {text: raw.replace('\n|别称=\n','\n'), repair: 'duplicate-empty-alias'};
  return {text: raw};
}

export const referenceRevisions = new Map([
  [16985, [41474, '其他角色']], [17530, [40733, '眩惑武将']],
  [17362, [39992, '魏势力武将']], [17366, [40000, '蜀势力武将']], [17367, [40001, '吴势力武将']], [17368, [40553, '群势力武将']],
]);

export function parseGeneral(page) {
  const source = sourceFor(page);
  const {text,repair} = reviewedGeneral(page, source);
  const candidates = templates(text).filter(item => item.name === '武将');
  if (candidates.length !== 1) throw new Error(`Expected one 武将 template: ${page.title}`);
  const args = candidates[0].args;
  const packs = list(args['武将包']);
  const nationalPacks = list(args['国战包']);
  const categories = (page.categories ?? []).map(item => item.title.replace(/^分类:|^Category:/, ''));
  const excluded = packs.filter(pack => excludedPacks.has(pack));
  const excludedCategories = categories.filter(value => excludedCategoryNames.has(value));
  const issues = [];
  if (!args['武将名']) issues.push('missing-general-name');
  const modes = list(args['出现模式']);
  const solo = source.pageId === 2862 && source.revisionId === 34824 && source.title === '牛金' &&
    args['武将名'] === source.title && modes.length === 1 && modes[0] === '1V1' && !!args['1V1获取方式'];
  const reference = referenceRevisions.get(source.pageId);
  const reviewed = reference?.[0] === source.revisionId && reference[1] === source.title && args['武将名'] === source.title;
  // The generic recipient page has an explicit package field, but its
  // only value is “无”. Check the declaration as well as its page identity.
  const tool = reviewed && source.pageId === 16985 && args['经典获取方式'] === '不是真的武将，只是一个工具页面' &&
    modes.length === 2 && modes[0] === '身份' && modes[1] === '欢乐' && args['武将包'] === '无' && !nationalPacks.length;
  const holder = tool || reviewed && source.pageId !== 16985 && modes.length === 1 && modes[0] === '国战' &&
    (source.pageId === 17530 ?
      args['国战获取方式']?.startsWith('仅用于记录{{头像|武将|小|界法正|国战}}的眩惑技能表') :
      args['国战获取方式'] === '不是武将，只是一个存放的页面');
  if (!holder && (reference || packs.includes('无'))) issues.push('unverified-reference-page');
  if (!packs.length && !nationalPacks.length && !solo && !holder) issues.push('missing-package');
  return {
    id: `biligame-msgs:general:${page.pageid}`,
    name: plain(args['武将名']) || page.title,
    packs, nationalPacks, factions: list(args['势力']), modes,
    source, ...(repair ? {repair} : {}), ...(solo ? {classificationEvidence: 'solo-acquisition'} : tool ? {classificationEvidence: 'recipient-page'} : {}),
    inclusion: excluded.length || excludedCategories.length ? 'excluded' : issues.length ? 'unresolved' : holder ? 'reference' : 'included',
    exclusionReasons: [...excluded, ...excludedCategories], issues,
  };
}

export function versionCoverage(rows) {
  const modes=Map.groupBy(rows,row=>row.version);
  const historical=rows.filter(r=>r.historical).length;
  const duplicates=rows.reduce((total,row)=>total+(row.sourceSlots?.length??1)-1,0);
  const byMode=Object.fromEntries([...modes.keys()].sort().map(name=>{
    const group=modes.get(name),history=group.filter(r=>r.historical).length;
    return [name,{current:group.length-history,historical:history}];
  }));
  return {current:rows.length-historical,historical,repeatedEntries:duplicates,sourceEntries:rows.length+duplicates,byMode};
}

export function countCapabilities(rows) {
  const counts = Object.fromEntries(capabilityPatterns.map(([tag]) => [tag, 0]));
  for (const skill of rows) for (const tag of skill.requirements.capabilityTags) counts[tag]++;
  return counts;
}

export function mechanismRequirements(description, types = []) {
  const text = plain(description);
  const searchable = [...types, text].join(' ');
  return {
    capabilityTags: capabilityPatterns.filter(([, pattern]) => pattern.test(searchable)).map(([tag]) => tag),
    eventHints: [...new Set((text.match(/游戏开始时|准备阶段|判定阶段|摸牌阶段|出牌阶段|弃牌阶段|结束阶段|回合开始|回合结束|受到伤害后|造成伤害后|进入濒死|死亡时/g) ?? []))],
    detection: 'lexical-candidates-v1', reviewStatus: 'unreviewed',
  };
}

// A single page may contain several independent historical templates for
// the same owner and mode. Their labels are part of the source identity.
export function skillIdentity(page, owner, version, historical = '', templateIndex) {
  const id = `biligame-msgs:skill:${page}:${owner}:${encodeURIComponent(version)}`;
  const label = historical ? id + ':history:' + encodeURIComponent(historical) : id;
  return templateIndex === undefined ? label : label + ':template:' + templateIndex;
}

// Two different rules on this revision use exactly the same mode and
// history label. Keep both literal labels and their 1-based template positions.
// No other conflict is automatically assigned a new identity.
const sharedLabel='2019年新国标版';
const sharedFingerprints=[
  '0a285ca717180af1cf4f7a47690aafb632cd7ca25a8b1cc12c18972cb32164ca',
  '6441e5025ae3f950de376250778fd09a6c24b9bb6f9d59e3d326cfd679fee6f2',
];
const sharedRevision=s=>s.pageId===1074&&s.revisionId===33210&&s.title==='淑慎';
// The duplicate here is an identical template on the same revision. Its
// two source positions belong to one version. Every other same-ID collision
// must be investigated before any rule from that page reaches analysis.
const repeatedSource=s=>s.pageId===636&&s.revisionId===43372&&s.title==='神愤';
const repeatedLabels=[undefined,'正式服原版','3月爆料的未上线修改版','2026年5月修改版'];
function resolveDuplicateTemplates(source,text,candidates,records,descriptions){
  if(repeatedSource(source)){
    if(createHash('sha256').update(text).digest('hex')!=='d95862079a0db83b73ae4f13f81876e76f49a8ca4c1e46cb24abb8bc1d13ba11'||
       candidates.length!==5||records.length!==5||JSON.stringify(candidates[1])!==JSON.stringify(candidates[2])||
       JSON.stringify(records[1])!==JSON.stringify(records[2]))throw Error('Unverified repeated history template');
    records[1].sourceSlots=[2,3];
    records.splice(2,1);
    descriptions.splice(2,1);
  }
  if(new Set(records.map(r=>r.id)).size!==records.length){
    uniqueRecords(records); // Reject conflicting rows before the observer can receive either one.
    throw Error('Unreviewed duplicate skill template');
  }
}

export function verifyHistorySlots(records) {
  const labels=new Set();
  const slots=new Set();
  let pinned=false;
  for(const r of records){
    if(repeatedSource(r.source)){
      if(!repeatedLabels.includes(r.historical)||labels.has(r.historical)||r.name!=='神愤'||r.version!=='经典'||
         r.generalSource.pageId!==632||r.generalName!=='神吕布'||r.ordinal!=='4'||r.derived!==false||
         r.ruleFingerprint!=='e9444f3b51e45913edbc8705acb2619ae9ebc879a128d068a7411aea99c28856'||
         JSON.stringify(r.sourceSlots)!==(r.historical==='正式服原版'?'[2,3]':undefined))
        throw Error('Unverified repeated history slot');
      labels.add(r.historical);
    }else if(r.sourceSlots!==undefined)throw Error('Unexpected repeated history slot');
    if(sharedRevision(r.source))pinned=true;
    if(sharedRevision(r.source)&&r.historical===sharedLabel){
      if(r.generalSource.pageId!==1070||r.generalName!=='甘夫人'||r.name!=='淑慎'||r.version!=='国战'||
         r.ordinal!=='2'||![2,3].includes(r.templateIndex)||slots.has(r.templateIndex)||
         r.ruleFingerprint!==sharedFingerprints[r.templateIndex-2])throw Error('Unverified history slot');
      slots.add(r.templateIndex);
    }else if(r.templateIndex!==undefined)throw Error('Unexpected history slot');
  }
  if(labels.size&&labels.size!==repeatedLabels.length)throw Error('Missing repeated history slot');
  if(pinned&&slots.size!==sharedFingerprints.length)throw Error('Missing history slot');
}

// Reviewed edits only repair structural delimiters and field names.
// Never infer missing rules or carry an exception to a new revision.
export function skillRepair(source) {
  if (source.pageId === 14804 && source.revisionId === 38528 && source.title === '雄争')
    return 'identity-label';
  if (source.pageId === 1895 && source.revisionId === 38820 && source.title === '奇谋')
    return 'lowercase-solo';
  if (source.pageId === 13012 && source.revisionId === 38827 && source.title === '妙语')
    return 'paired-history-in-mode';
  if (source.pageId === 3223 && source.revisionId === 43260 && source.title === '凤魄')
    return 'terminal-table-close';
  if (source.pageId === 14901 && source.revisionId === 43562 && source.title === '净土')
    return 'surplus-color-close';
  if (source.pageId === 2420 && source.revisionId === 43324 && source.title === '尽瘁')
    return 'number-first-peak';
  if (source.pageId === 2508 && source.revisionId === 38073 && source.title === '绝响')
    return 'owner-in-mode';
  if (source.pageId === 13480 && source.revisionId === 25890 && source.title === '集智/谋黄月英')
    return 'history-in-mode';
}

function reviewedSkill(page, source) {
  const raw = wikiText(page), repair = skillRepair(source);
  if (repair === 'identity-label') {
    const rows=templates(raw).filter(x=>x.name==='技能/武将');
    const a=rows[0]?.args;
    if(rows.length!==1||a['所属武将']!=='马腾'||a['技能名']!=='雄争'||a['技能序号']!=='2'||
      a['历史版本']||a['技能版本']!=='身份'||!a['经典技能描述']?.trim()||
      Object.keys(a).filter(k=>k.endsWith('技能描述')).length!==1||
      !raw.includes('|技能版本=身份\n'))throw Error('Unreviewed identity mode label');
    return {text:raw.replace('|技能版本=身份\n','|技能版本=经典\n'),repair,declaredVersion:'身份'};
  }
  if (repair === 'lowercase-solo') {
    const rows=templates(raw).filter(t=>t.name==='技能/武将').map(t=>t.args);
    if(rows.length!==1||rows[0]['所属武将']!=='界魏延'||rows[0]['技能名']!=='奇谋'||
       rows[0]['技能版本']!=='经典,1v1'||!rows[0]['1V1技能描述']?.trim()||!rows[0]['经典技能描述']?.trim()||
       '1v1技能描述' in rows[0])throw Error('Unverified solo mode');
    return {text:raw.replace('|技能版本=经典,1v1\n','|技能版本=经典,1V1\n'),repair};
  }
  if (repair === 'paired-history-in-mode') {
    const rows=templates(raw).filter(t=>t.name==='技能/武将').map(t=>t.args);
    if (rows.length!==3 || rows[0]['技能名']!=='妙语' || rows[0]['技能版本']!=='经典' ||
      !rows.every(a=>a['所属武将']==='高望'&&a['经典技能描述']?.trim()) ||
      !['爆料版','I版'].every((v,i)=>rows[i+1]['技能名']==='安弱'&&rows[i+1]['历史版本']===v&&
        rows[i+1]['技能版本']===v&&!rows[i+1][v+'技能描述'])) throw Error('Unverified paired history');
    return {text:raw.replace('|技能版本=爆料版\n','|技能版本=经典\n').replace('|技能版本=I版\n','|技能版本=经典\n'),repair};
  }
  if (repair === 'owner-in-mode' && raw.includes('|所属武将=嵇康\n') &&
      raw.includes('|技能版本=嵇康\n|经典技能描述=') && !raw.includes('|嵇康技能描述='))
    return {text: raw.replace('|技能版本=嵇康\n','|技能版本=经典\n'), repair, declaredVersion: '嵇康'};
  if (repair === 'history-in-mode' && raw.includes('|所属武将=谋黄月英\n') &&
      raw.includes('|技能版本=测试服原版\n|经典技能描述=') && !raw.includes('|测试服原版技能描述=') &&
      raw.includes('|历史版本=测试服原版/精英测试I版\n') && raw.includes('|历史版本=精英测试II版\n'))
    return {text:raw.replace('|技能版本=测试服原版\n','|技能版本=经典\n'), repair, declaredVersion:'测试服原版'};
  if (repair === 'terminal-table-close' && raw.endsWith('\n|}') &&
      raw.match(/\{\{技能\/武将/g)?.length === 4 &&
      raw.includes('|历史版本=2026年9月修改版'))
    return {text: raw.slice(0, -2) + '}}', repair};
  if (repair === 'surplus-color-close' && raw.includes('|巅峰3技能描述=') &&
      raw.split("[[背水]]”'''}}<br>").length === 2)
    return {text: raw.replace("[[背水]]”'''}}<br>", "[[背水]]”'''<br>"), repair};
  if (repair === 'number-first-peak' && raw.includes('|技能版本=经典,巅峰1,巅峰2') &&
      raw.includes('|巅峰技能描述=') && raw.includes('|巅峰2技能描述=') && !raw.includes('|巅峰1技能描述='))
    return {text: raw.replaceAll('\n|巅峰技能','\n|巅峰1技能'), repair};
  return {text: raw};
}

// Fixed revision 8210 redirects 杨婉 to 谋杨婉. Only the two named
// historical templates on this exact skill revision use that old owner.
const redirectedHistories=['2026年12月测试服修改版1','2026年12月测试服修改版2'];
function isRedirectPage(source){
  return source.pageId===3595&&source.revisionId===41390&&source.title==='暝眩';
}
export function ownerEvidence(source,general,historical,name,version){
  if(!isRedirectPage(source))return;
  if(general.name!=='谋杨婉'||general.source.pageId!==3591||general.source.revisionId!==41388||
      general.source.title!=='谋杨婉'||name!=='暝眩'||version!=='经典'||
      historical&&!redirectedHistories.includes(historical))throw Error('Unreviewed historical owner');
  if(historical)return {title:'杨婉',pageId:4020,revisionId:8210,
    revisionUrl:'https://wiki.biligame.com/msgs/index.php?oldid=8210'};
}

export function parseSkills(page, generals, observe, excludedOwners, primarySkills=[]) {
  const source = sourceFor(page);
  const {text, repair, declaredVersion} = reviewedSkill(page, source);
  const candidates = templates(text).filter(item => item.name === '技能/武将');
  if (!candidates.length) throw new Error(`Missing 技能/武将 template: ${page.title}`);
  if(isRedirectPage(source)){
    const rows=candidates.map(c=>c.args);
    if(rows.length!==3||rows[0]['所属武将']!=='谋杨婉'||rows[0]['历史版本']||
      !redirectedHistories.every((v,i)=>rows[i+1]['所属武将']==='杨婉'&&rows[i+1]['历史版本']===v)||
      !rows.every(r=>r['技能名']==='暝眩'&&r['经典技能描述']?.trim())||generals.has('杨婉'))
      throw Error('Unverified historical redirect');
  }
  const result = [], descriptions = [];
  for (const [index,{args}] of candidates.entries()) {
    const owners = list(args['所属武将']);
    const historical = plain(args['历史版本']);
    const declared = list(args['技能版本']);
    const versions = [...new Set([
      ...declared.map(v => v === '国' && !args['国技能描述'] ? '国战' : v),
      ...Object.keys(args).filter(key => key.endsWith('技能描述')).map(key => key.slice(0, -4)),
    ])];
    if (!owners.length || !args['技能名'] || !versions.length) throw new Error(`Incomplete skill identity: ${page.title}`);
    for (const owner of owners) {
      const link = ownerLink(source,owner,primarySkills);
      const general = generals.get(link?.name??(isRedirectPage(source)&&historical?'谋杨婉':owner));
      if(link&&(general?.id!==link.id||general.inclusion!=='included'||generals.has(owner)))
        throw Error('Conflicting linked rule owner');
      if (!general) throw new Error(`Unknown skill owner ${owner}: ${page.title}`);
      if (general.inclusion === 'excluded') {
        excludedOwners?.add(general.id);
        continue;
      }
      if (!['included','reference'].includes(general.inclusion)) throw new Error(`Unresolved skill owner ${owner}: ${page.title}`);
      for (const version of versions) {
        const {description,types:rawTypes,defaults}=resolveMode(args,declared,version);
        if (!description?.trim()) throw new Error(`Missing ${version} description: ${page.title}`);
        const redirect=ownerEvidence(source,general,historical,plain(args['技能名']),version);
        const types = list(rawTypes);
        const requirements = mechanismRequirements(description, types);
        const normalized = plain(description);
        if (!normalized) throw new Error(`Empty ${version} after normalization: ${page.title}`);
        const templateIndex=sharedRevision(source)&&historical===sharedLabel?index+1:undefined;
        if (observe) descriptions.push(normalized);
        result.push({
          id: skillIdentity(page.pageid, general.source.pageId, version, historical, templateIndex),
          ...(templateIndex?{templateIndex}:{}),
          ...(historical ? {historical} : declaredVersion ? {declaredVersion} : {}),
          name: plain(args['技能名']), generalId: general.id, generalName: general.name,
          ...(general.inclusion === 'reference' ? {ownerType: 'reference'} : {}),
          ...(repair==='paired-history-in-mode'&&historical?{declaredVersion:historical}:{}),
          ...(repair==='lowercase-solo'&&version==='1V1'?{declaredVersion:'1v1'}:{}),
          ...(redirect?{ownerRedirect:redirect}:{}),
          ...(link?{ownerType:'linked',ownerLink:link.evidence}:{}),
          ...(defaults?{modeDefaults:defaults}:{}),
          version, ordinal: plain(args['技能序号']), derived: ['1', '是', 'true'].includes(plain(args['是衍生技']).toLowerCase()), types,
          packs: general.packs, nationalPacks: general.nationalPacks,
          source, generalSource: general.source, ...(repair ? {repair} : {}),
          ruleFingerprint: createHash('sha256').update(normalized).digest('hex'),
          requirements, admission: 'material-only',
        });
      }
    }
  }
  resolveDuplicateTemplates(source,text,candidates,result,descriptions);
  verifyHistorySlots(result);
  checkLinkedRules(result,primarySkills);
  // Do not expose a partially parsed page or attach descriptions to a public artifact.
  if (observe) result.forEach((row,i) => observe(row, descriptions[i]));
  return result;
}

export function uniqueRecords(records) {
  const byId = new Map();
  for (const record of records) {
    const existing = byId.get(record.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(record)) throw new Error(`Conflicting duplicate: ${record.id}`);
    byId.set(record.id, record);
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id, 'en'));
}
