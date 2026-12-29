// Role/plan effects are distinct from printed and learned general skills.
// Name, exact plan keys or predicate, sources, Effect references, capabilities,
// execution (including guard, payer, ordering, outcome and lifetime).
import {contests} from "../../../engine/generated.ts";
const plans = predicate => contests.filter(predicate).map(p=>p.key).join(" ");
const host="landlord allies auction";
export const modes = [
  ["换牌",plans(p=>p.swap||p.key==="tandem"),"opening.chooseContest events.contestEffect","redraw","decide reserve draw random","发牌后、首个 start 前，座序最后 swap 人及 tandem 中体力上限 3 的座位各问一次。保留即止。确认后清空手牌，旧牌记 table 移动但不加入 resolving。同步摸等量新牌，再将旧牌回牌堆洗混。"],
  ["亮将",plans(p=>p.hidden),"events.beginContestTurn","start","reveal grant","隐藏模式该座首次未明的回合开始时设 visible，解除 concealed 并公告。此前 loadout 不授予暗置者通常技能。"],
  ["跋扈",host,"events.isHost events.contestPhase events.attackBudget","phase","draw quota","先手准备阶段按 hostDraw 摸牌，杀预算另加 hostAttack。只有计划中非零的项生效。"],
  ["备战",plans(p=>p.hostDraw&&!host.split(" ").includes(p.key)),"events.contestPhase events.attackBudget use.commit","phase apply","draw quota damageValue","非地主先手准备阶段按 hostDraw 直接摸牌。siege 的先手另有 hostAttack 加 1，且第 3 轮起任意回合座提交计次杀后若 attacks 恰为 1，则伤害加 1。"],
  ["飞扬",host,"events.contestPhase events.contestEffect payment.payment","clearDelay logSkill payment discard","chooseCard pay discard delay","先手判定阶段主体前有延时牌和至少两张手牌才开窗。逐张选不重复手牌，再选判定牌。确认前可放弃，确认后支付两张手牌，随后弃指定判定牌。"],
  ["同伴阵亡","pairs landlord allies auction siege","verdict.contestDeath events.contestEffect","support draw heal","decide draw heal","死亡后仍未终局才问第一位在场同队者。pairs 可摸 1。三种地主模式及 siege 前两轮可摸 2，若受伤可改为回复 1。均可拒绝。"],
  ["协力","allies","events.contestActions events.contestActivation events.contestEffect","supply flag logSkill gift","chooseCard give mark","非先手出牌主动，每回合一次。选一张可赠手牌交给按座位找到的首位存活队友。放弃不记次，确认先写旗、播报再交牌。"],
  ["强易","allies","events.contestActions events.tradePartners events.trade","trade take gift","chooseSeat take chooseCard exchange record","先手主动，选未列入 exchanges 且有手牌或装备的其他存活者，预算为 1 至 min(2,两区总数)。取前登记座位，选定后不能取消。逐张按 @canGain 取到预算或无候选，再按取数与现有手牌数较小值选手牌交还，不查 @canGift。"],
  ["同契","pact","game.transition events.askSupport effects.resolveEffect use.commit game.resume","logSkill discard commitPlay resume draw","decide discard damageValue draw","主动提交单体攻击或桃前，首名存活队友可弃同名实体手牌一张。攻击设 bonus=1，桃按原样提交，使用者摸 2 排在 commitPlay 压入的 resume 之下，通常先重开出牌窗口。放弃仅提交原牌，多目标不重复付款。"],
  ["守契","pact","effects.resolveEffect events.blockHit events.contestEffect damage.damage","applyDamage ward","decide prevent count","先手本人受到正伤害且存活、有共享次数时，在 @damage 前可消耗一次阻止整笔。拒绝按原 hit 和 accepted=true 继续。开局 1 次，体力流失不经过此处。"],
  ["同袍","siege","events.blockHit","applyDamage","prevent count","开局共享 3 次。存活者受非自己的同队来源正伤害且仍有次数时，强制减一次、记录余量，阻止整笔。"],
  ["内讧","siege","verdict.contestDeath verdict.contenders verdict.resolveContest","rescue","death record","同队另一名仍存活的击杀者造成死亡时记录双方并播报溃败。contenders 据此仅保留队伍 0，交由胜负判断。"],
  ["应变","adaptive","events.adapt use.commit responses.answer","logSkill draw","check mark draw","用牌和打出都在扣材料前检查实际付款者。其手牌非空且全部在材料中、本回合未触发时，写入按座位区分的旗。先播报，再摸 1。"],
  ["久战",plans(p=>p.quietRounds),"events.contestPhase","phase loseHp","count loseHp","结束阶段以当前轮数、上次接阵轮和 quietRounds 计算 fatigue。正数让当前座流失相应体力。另有 siege 第 15 轮起的独立流失。"],
  ["接阵",plans(p=>p.bench),"verdict.contestDeath verdict.advanceContest","next","death grant draw","死亡后从本人及未死队友中找首个非空替补队列，允许替补时移出队首写 entering，胜负检查计为在场。普通回合切换才改将、复活、按新将恢复起始体力并摸起始手牌，棋盘模式同时重入。"],
  ["行军",plans(p=>p.grid),"events.contestActions events.contestActivation events.contestEffect grid.reachable","march","chooseSeat distance mark","出牌主动，存在可达格且未写行军旗。选一个可达格写 cells 和次数，可放弃。之后用新坐标测距。"],
  ["夺宝","race","events.contestDamage verdict.raid verdict.distribute verdict.moveTokens","applyDamage rescue","count draw random","造成实际敌方伤害的存活来源每笔至多取 1 枚。死亡时存活敌方击杀者再取至多 5 枚。无存活击杀者时从未死者选，友杀时仅选未死敌方并追加转出击杀者至多 5 枚。选唯一最高者，并列从候选全集随机。每笔跨队转移后收方全体 alive 各摸等量。"],
  ["烽火","surge","events.contestDamage events.contestEffect","mission talent","count random option grant draw","实际伤害累计越过 3 和 8 时各按模式顺序排一次全员任务。非死者从洗混后至多三项选择，排除已有项。每座全局可刷新一次，重选排除刚给出的选项。确认追加所选技能并立即摸 2。"],
  ["烽火加成","surge","opening.openContest events.contestPhase events.attackBudget damage.damage zones.detach","phase applyDamage draw","random draw damageValue quota","固定杀预算加 1，准备多摸 1。开局随机 1 至 4。1 为结束阶段存活者各摸 1，2 为按来源记每回合首笔 @damage 后仍为正的非传导杀伤害加 1，早于护盾及防具，3 为回合外失去手牌或装备的存活者每回合至多两次各摸 1，4 为准备额外检索基本、普通锦囊各一张，优先牌堆，未命中再查弃牌堆。"],
  ["怒气","stratagem","events.charge events.beginContestTurn events.contestDamage","start applyDamage","count","自己的回合开始获得 1，每次实际受到伤害获得同量。每笔增加先按 @maxCharge 决定上限，默认 3。"],
  ["蓄锐","stratagem","events.contestActions events.contestActivation events.contestEffect use.commit use.applyCard","charge commitPlay attack","pay mark respond","第 2 轮起主动，每回合一次，扣 1 怒。回合内首次提交的 limited 攻击标 empowered 并记已蓄锐。每个生效目标所需闪数在原要求上加 1。"],
  ["查探","stratagem","events.contestDamage events.contestEffect","recon","pay private record","实际伤害的非本人来源尚有怒，目标未亮且无现成情报。再核后可付 1 怒，仅写发动者自己的 intel 行。内奸见真实身份，其他人优先将伪装者记作敌方，对内奸或同队记同伴，其余记敌方。"],
  ["亮明主公","stratagem","events.contestPhase events.revealDying verdict.contestDeath events.contestEffect","unveil","reveal heal draw","第 3 轮起主公准备、主公濒死或第二人死亡后仍未终局进入。未亮明才标记并回复 1、摸 1。准备和死亡入口压入 unveil，濒死入口在常规求桃前同步调用。"],
  ["脱身","stratagem","events.revealDying","rescue","dying discard heal draw","伪装者首次到达该濒死分支即用掉机会。怒气至少 2 且尚无人死亡才清区、解除横置和翻面、回复至 2、摸 3，检查怒气而不扣。"],
];
