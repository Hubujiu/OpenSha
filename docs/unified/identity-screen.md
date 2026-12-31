# P8 · 身份武将批次筛选

[筛选器](../../tools/identity-intake/screen.mjs)在同一份[材料计划](../../tools/skill-materials/programs.mjs)上检查每条来源、每个版本和已安装档案。当前 42 个完整组能重编译，其中 38 个已安装。另有 4 个版本共 7 个技能可进入隔离试编。正式武将池仍有 79 个版本。

| 版本键 | 名称 | 现行经典技能页 |
| --- | --- | --- |
| `msgs-1178-classic` | 界司马懿 | 反馈 3506、鬼才 3507 |
| `msgs-467-classic` | 界曹操 | 奸雄 3503、护驾 3504 |
| `msgs-1058-classic` | 典韦 | 强袭 1059 |
| `msgs-2150-classic` | 荀彧 | 驱虎 2151、节命 2152 |

## 查阅报告

运行 `node tools/identity-intake/index.mjs --screen > screen.json` 可直接得到完整报告。下一步见[编译和隔离准入](identity-admission.md)。

`screen(plan)` 返回冻结的 JSON 数据。顶层保留 `admission: "material-only"`、采集状态和计划摘要。同一进程内复用同一份已核验计划时只筛选一次。更换材料、复核记录或程序后应启动新进程重建计划。

| 字段 | 如何核对 |
| --- | --- |
| `materials` | 2,648 条材料按原计划顺序排列。页号、修订、模式、历史标识和规则指纹定位来源。`evidence` 保留技能名、属主、序号和衍生标识。90 条精确复核记录还带有程序类型及摘要 |
| `groups` | 1,010 个保全模式和 32 个额外实收模式。每行保留现行与历史材料编号、缺失程序或排除页、待采页和阻断原因。额外模式的 `versionKey` 为空，不能推测键名。材料的 `groupIndex` 是该数组的下标 |
| `pending` | 分类目录中尚未采集的页面。当前为零。采集状态仍为 `incomplete`，须分别核对分类元数据、未关联属主和正文缺口 |
| `installed` | 79 个档案、133 个技能和 139 个程序均已从生产 DSL 重编译，`catalogDigest` 绑定整个档案及程序。`canRecompile` 单独表示能否从复核材料重新生成该组。`semanticReasons` 列出仍待核实的字段，逐技能保留修订、程序编号、回执及可用的运行时见证 |
| `reviewed` | 计划中有完整候选的版本键，按计划顺序排列。即使暂时无法重编或验证也会保留 |
| `batch` | 默认实际编入的版本键，按计划顺序排列。包括能重编的已安装组和 `eligible` 中的新组。每组都须通过编译预检 |
| `eligible` | 完整且可试编的新版本键。已安装版本均排除。单组预检调用真实导入编译器，整批链接、运行时验证和正式准入各自还有独立检查 |

`reasons` 记录不能作为新版本试编的原因。一条材料可能同时具有多个原因。643 条历史材料只供追溯，不能补齐现行技能。9 条附属规则和 8 条未关联材料保留独立行，`groupIndex` 为空。窥目 16786 的修订 37845 只有占位文字，按 `source-unavailable` 处理。已有单条程序但同组未齐时仍阻断整组，例如貂蝉的闭月无法补齐离间。详见[材料与复核边界](../skill-materials.md)。

[已安装字段复核](../../tools/skill-materials/installed.mjs)逐项核对参考修订、实际程序、字段信号和复核说明。117 项在所列字段内未观察到差异，12 项待释义，4 项存在差异。7 个[运行时见证](../../tools/skill-materials/witnesses.mjs)中有 4 个重现了差异，涉及离间方向、作为目标时的拼点点数、缮甲距离范围和弃牌范围。另有 3 个档案的势力映射待复核。上述数量描述当前检查范围，整个规则文本与运行时的语义等价性仍需独立验证。

## 待释义技能的运行时边界

下面按技能页号说明当前目录实际采用的判定。来源修订、原文与复核意见见[逐条记录](../../content/skill-materials/installed-reviews.json)。这些例子帮助确认代码行为，不能代替对指定修订的释义。除特别标注的整局外，[时序对照](../../tools/skill-materials/timing.test.mjs)也使用局部条件来隔离防具、强制命中、翻面与跳阶段的影响。

| 页号与技能 | 当前目录如何结算 | 可复查的证据 |
| --- | --- | --- |
| 3509 标准刚烈 | 判定要求存在伤害来源，且来源未死亡。没有额外要求来源处于健康状态。濒死来源是否在该窗口可达，需要另行核对。 | [受伤事件](../../engine/atomic/events.ts)与[事件程序](../../formal/OpenSha/EventProgram.lean) |
| 2041 与 12407 两版倾国 | 标准版接受手牌或存牌，按生效色判断。谋版只接受手牌，按印刷色判断。 | [同一张牌的区域和颜色对照](../../tools/skill-queries.test.mjs)与[查询表](../../formal/OpenSha/QueryBook.lean) |
| 3491 标准铁骑 | 普通杀先询问铁骑，再看目标能否出闪。红判直中，黑判或放弃后正常防御。防具完全免疫和强制直中路径会提前返回。 | [四种花色](../../tools/skill-events.test.mjs)与[无闪、免疫和直中](../../tools/skill-materials/timing.test.mjs) |
| 3999 设伏 | 本人仍保留伏兵时不能再选同名牌。旧记录消耗后，同名限制解除。 | [封存和消耗](../../tools/skill-reserves.test.mjs)与[去重](../../formal/OpenSha/ReserveReplay.lean) |
| 3848 励战 | 他人结束阶段触发的技能先处理。本人进入结束阶段主体时才按当时的受伤状态列出候选，随后才进入收尾钩子。 | [骁果与励战同场](../../tools/skill-materials/timing.test.mjs)与[阶段处理](../../engine/game.ts) |
| 4369 行图 | 自救与借刀出杀走用牌提交，无懈直接计入。重铸、决斗出杀和出闪不更新记录。单材料取实体点数，没有有效点数会清零。 | [自救等五种窗口](../../tests/atlas-pilot.test.ts)与[响应分类](../../formal/OpenSha/CommittedUse.lean) |
| 3346 奔袭 | 仅在本人回合记录真实使用。救援、借刀出杀走用牌提交，直接响应只计无懈。本人回合外的无懈、出闪和决斗出杀不计。 | [身份对局](../../tests/h110-cohort.ts)、[跨阶段检查](../../tools/verify-h110-cohort.mjs)与[使用记录](../../engine/atomic/history.ts) |
| 13702 谋刚烈 | 同一伤害至多追加另一项一次。追加伤害不再比较手牌，追加弃牌不再衔接伤害。新的伤害可独立触发并嵌套。 | [嵌套顺序](../../tools/skill-counters.test.mjs)与 [`follow_once`](../../formal/OpenSha/CounterSpec.lean) |
| 4644 谋奸雄 | 全局首回合准备阶段遍历合资格持有人，选择零至两个治世。正标记时可摸一至标记数。零标记且有可回收材料时可取牌并摸零张，否则不询问。 | [数量选项](../../tools/skill-claims.test.mjs)、[首回合](../../tests/h4b-mou-cao.test.ts)与[索取回放](../../formal/OpenSha/ClaimReplay.lean) |
| 14402 神速 | 准备阶段的开场钩子触发。跳过准备阶段不会触发，回合开始已经翻面时跳过整套阶段。 | [翻面与开场](../../tools/skill-materials/timing.test.mjs)及[组合和目标排除](../../tools/skill-phase-costs.test.mjs) |
| 14401 整辎 | 本人结束阶段归还赠牌后，若本回合实际伤害量不小于当前体力，可回复一点并复原。跳过该阶段不会询问。 | [跳阶段对照](../../tools/skill-materials/timing.test.mjs)与[阶段回放](../../formal/OpenSha/PhaseCostReplay.lean) |

### 四项已确认的实现差异

运行 `node tools/skill-materials/installed.mjs --witnesses` 可重现以下行为。它们仍使用与既有牌局相同的程序，保留各自的版本键和审核状态。

| 页号与技能 | 已安装行为 |
| --- | --- |
| 3608 离间 | 先选择的角色向后选择的角色发起决斗。DSL 可以表达反向顺序，[当前程序](../../content/skill-actions.ts)保留原方向。 |
| 3674 明伐 | [自己的延后拼点](../../engine/atomic/staged.ts)作为发起方时点数加二，至多十三。其他角色发起拼点时，被挑战方没有同一修正。 |
| 13704 清俭 | 只接受[整批强制弃牌恰有一张](../../engine/atomic/refunds.ts)的情况，接受后按受益者消耗该轮资格。 |
| 2476 缮甲 | [放宽距离](../../engine/skill-dsl/collection-book.ts)的范围为锦囊、延时类。另行提供的虚拟杀仍受射程限制。 |

## 新技能能否验证

[编译预检](../../tools/identity-intake/preflight.mjs)按规则指纹选取复核形态，核对每个新技能的属主、技能键、程序族和全部结算条件。当前支持七种形态，分别覆盖上表的七个技能。每个新技能只允许一条能直接绑定的程序。已安装组可按原样重编多条程序和旧规则库。预检通过后，新技能仍须在隔离应用中实际结算，交给[见证采集器](../../tools/identity-intake/witnesses.mjs)和 [Lean](../../formal/OpenSha/IdentityReceipt.lean) 逐步核验。

例如，鬼才的见证能检查手牌或装备区的实体牌与原判定牌的去向。如果改判另有颜色限制，当前见证尚不能确认颜色条件，预检会拦下该组。类似地，强袭要求失去一点体力或弃武器，增加第三种费用也会被拦下。

未安装的已复核材料在 `evidence.review.receiptContract` 中标明支持的形态。缺少见证契约时该字段为 `null`，并记录 `unsupported-receipt`。当前 `summary.unsupportedSkills` 为 16，均在未齐的组中。完整组中因缺见证契约受阻的数量由 `summary.unsupportedReceipts` 统计，当前为 0。此数已包含在 `summary.compilerRejected` 中。默认批次只编入通过的组，受阻组仍可从筛选报告定位。

## 本机复验

从仓库根目录运行以下命令可查看摘要并核对隔离试编结果。示例在内存中编译，不写入产品目录。

```sh
node --input-type=module <<'NODE'
import {candidatePlan} from './tools/skill-materials/programs.mjs'
import {screen,selectBatch} from './tools/identity-intake/screen.mjs'
import {compilePlan} from './tools/identity-intake/compile.mjs'

const plan = await candidatePlan()
const {summary,eligible,batch} = screen(plan)
const trial = compilePlan(plan, selectBatch(plan))
console.log(JSON.stringify({summary,eligible,batch,additions:trial.additions}, null, 2))
NODE
node --test tools/identity-intake/screen.test.mjs
```

`selectBatch(plan)` 和 `compilePlan(plan)` 默认选择 `screen(plan).batch`。`selectBatch(plan, keys)` 接受非空且无重复的版本键数组，始终按原计划顺序输出，每组为一条以换行符结尾的规范 JSON。只试编新增版本时可传入 `screen(plan).eligible`。显式选择的每一项都必须属于 `batch`。空名单、无效键、部分组及受阻版本均会导致整次选择失败。直接提供规范 JSON 记录时也会检查所选版本。反序列化的计划、筛选报告或重算的摘要均不能代替本进程重新核验的计划。
