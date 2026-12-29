// Additional finite string dimensions after the primary selector. The union
// shapes constrain which combinations actually exist (never a cartesian product).
import {phases,ruleTimings} from "../../../engine/generated.ts";
export const axes = [
  ["xiaClosing.first","discard damage","xia-closing-pilot.xiaStep xia-closing-pilot.discardMenu","可弃本人或存活来源的手牌、装备。先弃且按原持有者视角为黑，来源存活则追伤 1。先伤 1 后来源存活且双方手牌数相等则再选弃牌，此次不再追伤。"],
  ["sunLiu.choice","draw heal","h4c-sun-liu.sunLiuStep msgs-1532.mayGui msgs-1532.guizao","进入结束阶段且未跳弃牌，弃牌记录至少两张且花色各异，瑰藻可摸 1，受伤可改为回复 1。确认时复核序号和条件，写本回合标记。"],
  ["endurance.skill","制衡 完杀 放逐 连破 集智 鬼才","endurance.decide endurance.pursue endurance.offerRetrial","连破另查击杀归属，安排额外回合，不扣忍。其余五项复核并扣 1 忍。制衡和完杀另查本人出牌阶段及次数，鬼才由改判负责播报。"],
  ["tribute.first","手牌区 装备区 判定区","tribute.available tribute.tribute","归心先查指定区，再按手、装、判重查第一个有合法牌的区。手牌使用盲取，其他区域从合法实体中抽取。"],
  ["slots.slot","weapon armor offensive defensive treasure","slots.handleSlot slots.breakSlot slots.slotBuff filters.extendedAttack filters.extendedLimit filters.longShot","献装遇废栏先恢复该栏再交牌，否则搬入。决堰用 offensive 同废双坐骑。首项写 benefit，后续写本回合标记，武器总写标记。武器标记加 3 杀、武器 benefit 另加 1，防具摸 3 并加 3 上限，坐骑放宽距离，宝物触发集智。"],
  ["authority.mode","damage draw","authority.group authority.canCover","溃诛摸牌按人数减预算，至少一人可早停。伤害按体力扣预算，只列剩余可凑齐的目标，恰好清零时结算。两模式均按发动者起座次序逐人摸 1 或受 1 点伤害。"],
  ["ability.skill","制霸 天义 烈刃 驱虎","actions.compareCards","严格大于才赢。制霸未赢由对方纳牌。天义按胜负写旗。烈刃胜才夺牌。驱虎胜引虎，未胜由对方对己造成伤害。"],
  ["phase.phase",phases.join(" "),"game.enter","准备、判定、摸牌、出牌、弃牌、结束。入场时分别判断跳过和替代，成功才发出同名时机。"],
  ["skip.phase",phases.join(" "),"game.advance game.enter","仅追加指定阶段到跳过表，后续进入该阶段再处理。"],
  ["phaseBody.phase",phases.join(" "),"game.phaseBody","复核存活。准备安排技能，判定后置入的延时牌先结算，摸牌处理特殊替代及突袭、裸衣，出牌先问专属技能，弃牌清 raid 再恢复超限选择，结束处理酒和各技能收尾。"],
  ["time.point",ruleTimings.join(" "),"effects.resolveEffect triggers.primitive core.signal","time 按 Use 携带使用者、目标、实体与转换名，专门用牌时机另有原生检查。其他时机的派发点见时机表。嵌套 signal/ 由总线单独派发。"],
  ["h207.plan","draw raid","h207.resolveH207 msgs-3521.pickTieqi msgs-3521.tieqiLoot msgs-3521.takeTieqi","谋弈攻守同策不获奖励，异策按攻方选择摸 2 或在有合法牌时取一张手牌或装备。已施加的非锁定技失效及该杀不能出闪仍生效。"],
  ["xy.family","基本 装备 锦囊","xi-yang.xyStep msgs-4084.jilei msgs-4084.jileiBlocked","鸡肋对当回合伤害来源按所选类别限制手牌的使用、响应及本人弃牌，延时归锦囊。逐实体检查，空材料、已安装装备及被他人取牌不受限。"],
  ["rong.order","镇压 安抚","rong.resolveRong wurong.wurong","反抗时镇压对目标造成 1 点伤害，安抚令自己受 1 点无来源伤害，随后本人摸 1。归顺时镇压有牌取一，再交还本人现有手牌和装备中的至多两张，安抚收两张或登记跳摸。"],
  ["rong.reply","反抗 归顺","rong.resolveRong wurong.wurong","目标密答。反抗转伤害与摸牌，归顺遇镇压则交换，遇安抚有两张手牌或装备就交两张，否则登记跳过下一次摸牌阶段。"],
  ["rong.take","hand","rong.resolveRong wurong.wurong","镇压且归顺时 hand 为随机手牌，另有数字实体指定装备或判定牌。"],
  ["guess.suit","♠ ♥ ♣ ♦","skills.guess filters.printed","无值时目标猜一种花色。答复后发动者无手牌即止，否则随机取一张交给目标并亮出，按目标视角比较，不等则发动者对目标造成 1 点普通伤害。"],
  ["attack.nature","normal fire thunder","weapons.defend use.applyCard use.commit","攻击防御及命中传递已决议属性。aim=other 的攻击可由 @nature 统一改写为普通、火、雷。"],
  ["damage.nature","normal fire thunder","damage.damage","已传导的横置受体先解链。普通伤害不触发属性连锁，火或雷仍须满足实际扣血、横置和传导条件。"],
];
