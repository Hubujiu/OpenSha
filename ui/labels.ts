import {importLabels} from "../content/compiled/identity-imports.ts";
import {installedCatalog} from "../engine/skill-dsl/catalog.ts";
import {fieldPrograms,progressPrograms} from "../engine/skill-dsl/installed.ts";
import {catalogHero} from "../content/hero-catalog.ts";
import {loadPack} from "../engine/ruleset/pack.ts";
import { pip } from "../engine/cards.ts";
import type { Card, Role, Seat } from "../engine/cards.ts";
import { phaseName } from "../engine/model.ts";
import type { Action, GameEvent } from "../engine/model.ts";
import type { Perspective } from "../engine/view.ts";
import { def } from "../engine/zones.ts";
import { heroSkillText } from "./hero-skill-text.ts";

export const objective: Record<Role, string> = {
  主公: "消灭所有反贼和内奸", 忠臣: "保护主公，清除反贼和内奸",
  反贼: "击败主公", 内奸: "活到最后，与主公单挑获胜",
};
// Qualified names belong to the admitted content. Rules authored in the
// original schema keep their titles in the exact version's caption table.
const printedTitles=new Map<string,string>();
for(const h of installedCatalog.heroes)for(const s of h.skills){
  for(const {kind,executable:a} of s.programs){
    const title="title" in a?a.title:"announce" in a?a.announce:kind==="rule"?
      loadPack(true,catalogHero(h.versionKey).identity.rulePack).labels.find(l=>l.id===a.id)?.title:undefined;
    if(typeof title==="string"&&title&&s.key.includes("/"))printedTitles.set(s.key,title);
  }
}
for(const a of [...fieldPrograms,...progressPrograms])if("grant" in a)printedTitles.set(a.grant.key,a.grant.title);
const admittedLabels: readonly (readonly [string,string,string])[] = importLabels;
for(const [key,title] of admittedLabels)printedTitles.set(key,title);
export const skillTitle=(key:string)=>printedTitles.get(key)??key;
// Prompts retain their exact keys for actions and replay. Only translate
// complete labels, including the confirmation form produced by selectAction.
export function skillCaption(text: string) {
  if (!text.includes("/sk-")) return text;
  return text.split(" · ").map(part => part.startsWith("发动")
    ? "发动" + skillTitle(part.slice(2)) : skillTitle(part)).join(" · ");
}
export const skills: Record<string,string> = {
  ...heroSkillText,
  ...Object.fromEntries(admittedLabels.map(([key,,text])=>[key,text])),
  奸雄: "受到伤害后，可获得造成伤害的牌。", 护驾: "身为主公时，可请魏将代为出闪。",
  反馈: "受伤后可获得来源的一张牌。", 鬼才: "判定生效前可用手牌替换判定牌。",
  刚烈: "受伤后可判定，非红桃令来源弃两张手牌或受伤。", 突袭: "摸牌阶段可放弃摸牌，改取一至两名其他角色的各一张手牌。",
  裸衣: "少摸一张，本回合杀和决斗的伤害加一。", 天妒: "可获得自己的判定牌。",
  遗计: "每受一点伤害，可分配牌堆顶两张牌。", 倾国: "黑色手牌可当闪。", 洛神: "准备阶段可重复判定，获得黑色判定牌，红色停止。",
  仁德: "可分次给他人手牌，每回合送出第二张时回复一点。", 激将: "身为主公时，可请蜀将代为出杀。",
  武圣: "你可以把一张红色牌当杀使用或打出。", 咆哮: "使用杀不限次数，仍须在攻击范围内。", 观星: "准备阶段可看牌堆顶等同存活人数的牌，至多五张，任意放回牌堆顶或底。", 空城: "没有手牌时，不能成为杀或决斗的目标。",
  龙胆: "你可以把杀当闪、闪当杀使用或打出。", 马术: "计算与他人的距离时减一。", 铁骑: "出杀可判定，红色令目标不能闪避。",
  集智: "使用非延时锦囊可摸一张。", 奇才: "使用锦囊没有距离限制。", 制衡: "每阶段一次，弃牌后摸等量的牌。",
  救援: "主公濒死时，其他吴将的桃多回复一点。", 奇袭: "可将黑色牌当过河拆桥。", 克己: "出牌阶段未用或打出杀，可跳过弃牌。",
  苦肉: "出牌阶段可失去一点体力，存活则摸两张牌。可多次发动。", 英姿: "摸牌阶段可多摸一张。", 反间: "对方猜花色并获得你的随机手牌，猜错受伤。",
  国色: "可将方块牌当乐不思蜀。", 流离: "被杀指定时可弃牌，将目标改为攻击范围内的其他人。",
  谦逊: "免疫顺手牵羊和乐不思蜀。", 连营: "失去最后一张手牌可摸一张。", 结姻: "弃两张手牌，自己和一名受伤男性各回复一点。",
  枭姬: "失去装备区的牌可摸两张。", 急救: "回合外可将一张红色牌当桃使用。", 青囊: "出牌阶段限一次。弃一张手牌，令一名受伤角色回复一点体力。",
  无双: "你的杀需两张闪抵消。与你决斗时，对方每次须连出两张杀。", 离间: "弃一张牌，让两名男性决斗。", 闭月: "结束阶段可摸一张。",
};
export const cardText: Record<string, string> = {
  杀: "攻击范围内一人出闪，否则受 1 点伤害。", 火杀: "目标出闪，否则受 1 点火焰伤害。", 雷杀: "目标出闪，否则受 1 点雷电伤害。",
  桃: "自己回复 1 点体力，也可在濒死时救人。", 酒: "本回合下一张杀伤害加一，或濒死时自救。", 闪: "响应杀或万箭齐发，抵消本次伤害。",
  过河拆桥: "弃置其他角色区域内的一张牌。", 顺手牵羊: "获得距离 1 内其他角色区域内的一张牌。",
  借刀杀人: "先选持武器者，再选其杀的目标，否则收走武器。", 决斗: "从对方开始轮流出杀，先不出者受到伤害。",
  无中生有: "摸两张牌。", 无懈可击: "抵消锦囊对当前目标的效果，或抵消另一张无懈。", 铁索连环: "选择一至两人切换横置状态，或重铸摸一张。",
  火攻: "一人展示手牌，你可弃同花色牌对其造成火焰伤害。", 万箭齐发: "其他人依次出闪，否则各受一点伤害。",
  南蛮入侵: "其他人依次出杀，否则各受一点伤害。", 桃园结义: "所有受伤角色各回复一点。", 五谷丰登: "亮出与存活人数等量的牌，依次选取。",
  闪电: "自己的判定为黑桃 2 至 9 时受 3 点雷电伤害，否则传递。", 乐不思蜀: "对方判定非红桃，跳过出牌阶段。", 兵粮寸断: "距离 1 内的对方判定非梅花，跳过摸牌阶段。",
  诸葛连弩: "使用杀没有次数限制。", 青釭剑: "杀无视目标防具。", 方天画戟: "最后一张手牌为杀时可选至多三个目标。",
  八卦阵: "需要闪时可判定，红色视为闪。", 仁王盾: "黑色杀无效。", 藤甲: "免疫普通杀、南蛮和万箭，火焰伤害加一。",
  白银狮子: "每次最多受一点伤害，失去此装备时回复一点。",
  木牛流马: "出牌阶段限一次，存一张手牌后可连同宝物转交。存牌可使用或打出。失去宝物重置次数。",
  古锭刀: "杀命中时，若目标没有手牌，伤害加一。", 贯石斧: "杀被闪避时可弃两张牌令杀命中。", 寒冰剑: "可改为弃置目标的两张牌。",
  青龙偃月刀: "杀被闪避后，可对同一目标再出杀。", 朱雀羽扇: "使用普通杀时，可改为火杀。仅打出时不能改。", 麒麟弓: "杀命中时可弃置对方一张坐骑。",
  丈八蛇矛: "可用两张手牌当杀。", 雌雄双股剑: "杀指定异性目标后，可令其弃手牌或让你摸牌。", 银月枪: "回合外用黑色手牌可令范围内一人出闪，否则其受伤。",
};

export function describe(c: Card) {
  const e = c.effect;
  if (e.kind !== "equipment") return cardText[c.name] ?? "";
  if (e.slot === "offensive") return "进攻坐骑 · 到其他角色的距离减一。";
  if (e.slot === "defensive") return "防御坐骑 · 其他角色到你的距离加一。";
  return (e.slot === "weapon" ? "范围 " + e.value + " · " : "") + (cardText[c.name] ?? "");
}

import { crest, outcome } from "./contest.ts";
export function who(v: Perspective, s: Seat) {
  return s === v.viewer ? "你" : v.players[s].general?.name ?? (s + 1) + " 号";
}
export function message(v: Perspective, e: GameEvent): string {
  const n = "actor" in e ? who(v, e.actor) : "";
  const card = ("as" in e && e.as) || ("card" in e && e.card != null ? v.scenario.cards[e.card].name : "");
  const via = "convertedBy" in e && e.convertedBy ? "发动「"+e.convertedBy.map(skillTitle).join(" → ")+"」" : "";
  switch (e.type) {
    case "turn": return n + "的回合";
    case "phase": return n + " · " + phaseName[e.phase] + "阶段";
    case "skip": return n + "跳过" + phaseName[e.phase] + "阶段";
    case "selected": return n + "已选将";
    case "play": return n + via + (e.target == null ? "" : " 对 " + [e.target, ...e.extra ?? []].map(i => who(v,i)).join("、")) + " 使用「" + (e.as ?? card) + "」";
    case "respond": return n + via + "打出「" + (e.as ?? card) + "」";
    case "draw": return n + "摸了 " + e.amount + " 张牌";
    case "discard": return n + "弃置「" + card + "」";
    case "recast": return n + "重铸「" + card + "」";
    case "take": return n + (e.obtain ? "获得" : "弃置") + who(v,e.target) + "的" + (card || "一张手牌");
    case "damage": return n + "受到 " + e.amount + " 点" + ({normal:"",fire:"火焰",thunder:"雷电"})[e.nature] + "伤害";
    case "heal": return n + "回复 " + e.amount + " 点体力";
    case "loseHp": return n + "失去 " + e.amount + " 点体力";
    case "gainMaxHp": return n + "增加 " + e.amount + " 点体力上限";
    case "loseMaxHp": return n + "失去 " + e.amount + " 点体力上限";
    case "dying": return n + "进入濒死状态";
    case "death": return n + "阵亡 · " + crest(v,v.players[e.actor]);
    case "skill": return n + "发动「" + skillTitle(e.name) + "」";
    case "result": return outcome(v);
    case "cancel": return card + "被抵消";
    case "immune": return n + "免疫" + card;
    case "link": return n + (e.active ? "横置" : "解除连环");
    case "flip": return n + (e.active ? "翻面" : "翻回正面");
    case "reveal": return n + "展示" + pip(v.scenario.cards[e.card]) + card;
    case "judgement": return n + "判定" + card + " · " + (e.revealed == null ? "无牌" : pip(v.scenario.cards[e.revealed])) + (e.hit ? " 生效" : " 未中");
    case "judge": return n + "判定" + skillTitle(e.name) + " · " + pip(v.scenario.cards[e.card]);
    case "absorb": return n + "的" + card + "抵消 " + e.amount + " 点伤害";
    case "shuffle": return "弃牌已洗回牌堆";
    case "penalty": return v.contest ? n+"误伤同伴，弃置手牌和装备" : "主公击杀忠臣，弃置手牌和装备";
    default: return "";
  }
}

export function responseLabel(v: Perspective) {
  if (!v.response) return "";
  const {key,total,remaining} = v.response;
  return skillTitle(key)+" · 第 "+(total-remaining+1)+"/"+total+" 张"+(v.prompt?.kind === "evade" ? "闪" : "杀");
}

export function instruction(v: Perspective) {
  const q = v.prompt;
  if (!q) return outcome(v);
  if (q.actor !== v.viewer) return who(v, q.actor) + (q.kind === "play" ? " 出牌中" : " 思考中");
  if (v.response && (q.kind === "evade" || q.kind === "duel")) {
    const reason = q.kind === "evade" ? def(v,q.attack).name : "决斗";
    return who(v,q.source)+"的"+reason+" · "+responseLabel(v);
  }
  switch (q.kind) {
    case "draft": return "选择武将";
    case "play": return "请选择手牌或发动技能";
    case "discard": return "请弃置 " + q.count + " 张手牌";
    case "evade": return who(v,q.source) + "使用" + def(v,q.attack).name + "，" +
      ((q.attack.needed ?? 1) > 1 ? "需连续打出"+q.attack.needed+"张闪" : "请出闪抵消 " + q.damage + " 点伤害");
    case "duel": return (q.invasion ? "南蛮入侵" : "决斗") + (q.needed === 2 ? " · 需连续打出两张杀" : " · 请打出杀");
    case "counter": return (q.cancelled ? "是否反制无懈可击" : "是否抵消" + def(v,q.use).name) + " · 目标" + who(v,q.use.target ?? q.use.actor);
    case "borrow": return "向" + who(v,q.target) + "出杀，否则交出武器";
    case "assist": return "主公请你协助出" + (q.request.kind === "evade" ? "闪" : "杀");
    case "rescue": return who(v,q.target) + "濒死，仍需 " + (1 - v.players[q.target].hp) + " 点回复";
    case "pick": return skillCaption(q.title);
  }
}

export function targetsOf(a: Action) {
  return a.type === "play" && a.target != null ? [a.target, ...a.extra ?? []] : [];
}
