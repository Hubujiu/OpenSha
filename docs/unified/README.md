# 统一能力、技能 DSL 与形式化对应

本目录记录 P0–P8 的实际实现和剩余条件。当前提交提供可运行的编译、准入、统一目录与验证链，**尚未完成全部武将迁移**。类型盘点、执行能力、有限验证和自然语言规则等价是不同的验收项，不互相替代。

## 里程碑状态

| 阶段 | 本次实现 | 尚未满足的完整验收条件 |
| --- | --- | --- |
| P0 全部技能与 Effect 盘点 | TypeScript AST 与类型检查器枚举 Effect union，跨文件追踪声明、构造、分派和技能引用；产品、训练、派生授予分开统计；快照漂移进入 CI | 278 个已知技能键均定位入口，160 种 Effect 均有类型化构造与明确执行分支。静态证据保留动态查询与授予边界，BWiki 全量材料获取未完成 |
| P1 统一原子接口 | 10 个已有 Operation 统一经过 `lowerOperation`；加上选择和修正，共 12 项能力目录，每项声明读写集合、暂停行为和契约边界 | 160 种现有 Effect 中的大量原生步骤仍未提取为通用接口，不能把它们包装成一个任意执行的“原子能力” |
| P2 Lean 契约 | 组合、重复、生命值、卡牌移动、有限/无限额度、回复和降低规则的定理；实际登记的契约名及传递公理依赖自动审计 | 组合定理仍以 `Host.Preserves I` 为前提，所有旧宿主处理器尚未逐一证明满足它 |
| P3 TLA+ 调度 | 有限模型覆盖嵌套、防重入、竞争回复、重复/过期回复、恢复与卡牌守恒；正常模型和两个弱化负控实际运行 | 模型的有限边界、弱公平和原子持久化假设不能冒充整个部署实现的全称证明 |
| P4 扩展 DSL | v2 增加有界批次、重复、席位遍历和复合条件；新增真正无上限的次数查询；拒绝回调、未知操作、越权绑定和超限展开 | 选择实体牌、动态目标集、费用事务、复杂历史、视为使用、获得技能、使命等机制尚不能完整表达 |
| P5 对应关系 | 独立 Lean 参考程序与真实 TS 编译器/宿主逐项比较；包括实际卡牌移动及回复拒绝、回滚、冷恢复 | 有限差分是证据，尚不是所有 TS 执行路径相对于 Lean 的完整精化证明 |
| P6 79 将迁移 | 79 个版本、133 个初始技能绑定统一进入内容目录；7 个基础 DSL 技能改由 v2 内容编译，张飞成为首个完整迁移武将，吴班的四条修正明确为混合实现 | 完整 DSL 技能 10 个、混合 1 个、原生 122 个；完整迁移武将为 1/79，剩余 78 个尚未完成 |
| P7 统一池与场景 | 五人新局共用 79 个版本的选将池和场景工厂，保留历史布局解码。395 局覆盖全部 3,081 对版本 | 两两覆盖不能证明所有五人组合正确。种子 324 已修复，34 局独立 Lean 回放与覆盖全部版本对的 395 局均通过 |
| P8 自动编译准入 | 纯 DSL 内容可自动编译、校验、实例化、实际对局和冷恢复；拒绝用部分技能冒充完整官方武将 | 对旧原生武将的自动准入和“文字材料自动转成正确规则”尚未成立 |

机器可复算的规模、位置与缺口见 [ability-inventory.json](ability-inventory.json)，阅读版见 [ability-inventory.md](ability-inventory.md)。完整武将验收结果见 [hero-validation.json](hero-validation.json)。这些统计仅描述当前代码，不表示额外武将已经接入。

## 执行链

```mermaid
flowchart TD
    A["版本与技能内容"] --> B["v2 有界编译器"]
    B --> C["v1 闭合规则包"]
    C --> D["事件游标与属主选择窗口"]
    D --> E["统一 Operation 降低"]
    E --> F["现有宿主状态转换"]
    G["Lean 独立参考与契约"] -. "差分及契约审计" .-> B
    G -. "状态转换比较" .-> F
    H["TLA+ 调度抽象"] -. "有限模型核验" .-> D
```

`engine/atomic/registry.ts` 是能力边界目录，`engine/atomic/lower.ts` 是生产运行时真正调用的降低函数。`engine/triggers.ts` 使用它产生原有宿主 Effect、标记或信号，保留输出日志、暂停与栈顺序。原生伤害修正、抽牌洗牌、救援等后续窗口仍是宿主职责，目录中的 `boundary` 明确指出这些范围。

`content/skill-library.ts` 是基础技能内容，`content/compiled/base-pack.ts` 是生成物。构建时既比较内容编译结果与已提交生成物，也与独立 Lean 导出的 `basePack` 做精确比较。修改生成物而不修改源，或修改源但不更新 Lean 规范，都会被检查拒绝。`content/wu-skill-library.ts` 的四条修正与旧宿主包逐条核对；原生的前两次杀、禁应答、增伤和事件来源逻辑没有伪装成 DSL。

张飞的咆哮现由精确技能绑定的 `@unlimitedUse` 规则表达。通用额度组合器用 `null`（Lean 为 `Option.none`）表示真正无上限；有限的 `set`、`ceiling`、`fix` 可以收紧额度，强禁止仍优先，不能用 65535 充当无穷。原有次数、费用、司敌、武器被支付、技能获得/归还和训练场景均有回归；菜单与独立内核使用同一含义的额度与扣费模式。

## 身份、编译与准入

版本键、技能键、规则 ID 分别唯一。显示名称只用于呈现，不能作为可移植准入的唯一绑定依据。两个版本可以同名，但可移植规则必须使用精确的 `bindTo.skill`。实际测试包含同名的两个自定义武将，验证两个选择窗口只交给各自属主，冷恢复保持相同的窗口和状态。

`compileSkillLibrary` 可以编译一个可执行片段，用于维护基础规则或混合迁移。`admitSkillLibrary` 额外检查它是否有资格作为完整可移植武将接入。对于已有官方版本，只要目录仍有原生技能或缺少任何初始技能，就拒绝准入。完整版本还必须匹配可信目录中的显示名称、规则 ID 集合和每条规则的完整可执行内容；实例化保留其正确生命值、阵营和性别。保留的官方命名空间和旧技能标识也不能借一个自定义版本绕过这一检查。

准入结果的范围是 `closed-dsl-portable-table`。结果只承诺闭合语法、有界展开、标识/属主一致，以及调用已登记操作。它不承诺技能文字理解正确、平衡性正确或所有宿主状态转换均有形式化证明。实例化要求当前进程实际产生的准入凭证；不能用手写 `{ admitted: true }` 代替检查。

新内容的流程如下：

```sh
node tools/compile-skills.mjs --input /path/to/skill-library.json --output /path/to/compiled
```

输出 `pack.json` 与 `admission.json`。运行时使用 `admitSkillLibrary` 后，调用 `instantiateSkillTable` 构建可移植场景，或 `admittedGeneral` 得到经过属性检查的角色档案。这个路径已经用实际游戏运行、属主选择、错误回复拒绝、冷恢复和整局结束验证。

DSL v2 使用以下组合方式：

| 表达式 | 语义与边界 |
| --- | --- |
| `batch.items` | 顺序执行，保留内部交互的暂停顺序 |
| `repeat.count/body` | 编译时展开，最多 16 次；零次也检查体内语法和叶子操作 |
| `forSeats.seats/body` | 对显式席位序列展开；局部 `target` 绑定到席位，内层遍历遮蔽外层绑定 |
| `all` / `any` / `not` | 编译为闭合条件树；空 all 为真、空 any 为假 |
| `ask.yes/no` | 当前规则属主的二选一窗口，保留已有回复序列号与防重入机制 |
| `act.effect` | 只能调用已经定义和校验的 Operation，不接受 JS 函数或任意 Effect 对象 |

限制定义在 `engine/skill-dsl/language.ts`，同时约束源大小、语法深度、源节点数、展开后节点数、规则数和武将数。源是普通 JSON 数据；拒绝访问器、循环、稀疏数组、附加数组属性和自定义数组原型。没有把可执行宿主回调引入内容格式。

## 形式化与验证证据

实际新增检查的作用分别是：

| 检查 | 验证内容 |
| --- | --- |
| Lean 组合定理 | 优化序列与重复保留交互语义；在明确的宿主保持前提下，闭合程序保持不变量 |
| 注册表公理审计 | 每个引用都必须是实际存在的 theorem，新增/引用声明的传递公理仅允许既有标准三项 |
| 独立参考差分 | Health 7,056，Usage 1,440，额度组合 3,990，实际 Intent 192，编译 2,011，Operation 降低 3,168，Routing 764，回复 30，共 18,651 项 |
| 实际宿主观察 | 其中包含 584 次真实实体牌移动；错误与重复凭证明确拒绝；回复不修改原 Match，接受后能冷恢复，重复回复被拒绝 |
| TLC 正常模型 | 319,275 个不同状态，验证安全与公平终止性质 |
| TLC 弱化负控 | 去掉序列号检查必须触发 `CurrentRevision`；去掉活动 key 检查必须触发 `NoReentry` |
| 产品兼容 | 79 个已有版本完整对局；原有 30 种人数开局恢复；郭淮/曹仁 12 场同局及实际触发；伪造档案/不支持组合等负控 |

TLA+ 模型包含两个 key、两个座位、两个客户端、两张实体牌、每 key 两个选择窗口，以及至多一次 crash。第二个窗口让旧回复能够再次遇到相同 key，从而实际检查过期回复。模型假设有效进展的弱公平、有效属主回复和原子持久化。详情见 [形式化范围](../../formal/unified-contracts.md) 与 [调度模型](../../formal/tla/README.md)。

### 混搭与中断恢复

`node tools/verify-pool.mjs --matrix-proof` 逐帧比对内核重建的规则视图和宿主快照，并将全部 395 局、79,330 步交给 Lean。原始种子 324 的五个负控由 `--proof` 保留。矩阵另含 11 个负控，分别伪造觉醒后的技能顺序、数量、限定技消耗或装备受益者。

- 觉醒、返乡的技能授予和移除来自 Lean 导出的转换表。已通过内核核验的持有者状态决定当前技能，暂停日志不能自行增删技能。
- 谋弈期间的失效目标跟随出牌目标、攻守选择和真实回合边界。TS 和 Lean 均拒绝删去目标或失效席位的回放。
- 戎备选定目标后，Lean 从牌堆、空栏、获得与支付记录重建队列。银月枪可在黑色装备进入处理区后打开目标与响应窗口，余下装备必须按顺序继续安装。

## 规则版本与旧存档

新增可执行规则会改变规则包标识。旧标准包与新标准包的升级契约固定在 `content/legacy-stock-pack.ts`，恢复器只对精确已知的无自定义包身份场景接受这一版本迁移。每条旧命令仍通过当前运行时与内核检查；升级不会修改原命令来迎合新规则。自定义包、其他旧包、未知签名或场景结构变化继续遵守正常的规则版本检查。

测试使用原主线 `ab1611c3ee12f29cc093ddf16306abdce7dc0f68` 的隔离引擎生成的真实 v2/v3 存档与结果：张飞已经连续出两杀，恢复后继续第三杀。牌账本、随机状态、回合、原动作与公共视图保持一致，公开标题表只新增规则 9 的咆哮条目。重新保存写入新包标识，不能声称升级后的文件字节与旧文件相同。夹具来源和边界见 [旧档说明](../../tools/fixtures/unified/README.md)。

## 材料库

用户指定的武将图鉴是材料范围，排除废案武将和 NPC 包，保留其他模式与版本。身份使用页面 ID、所属武将及技能版本；同名不合并。导入器耗尽分页后核对总数，并记录真实修订、规则指纹、需求候选和失败原因。

已枚举 771 个武将分类条目，解析 300 页，其中 268 个纳入、32 个排除。后续访问遇到 HTTP 567，技能页入库数仍为 0，快照保持 `incomplete`。五组机制摘要仅供参考。参见[材料库说明](../skill-materials.md)。

## 重跑与 CI

```sh
npm ci --prefix tools/ability-inventory --ignore-scripts --no-audit --no-fund
node tools/ability-inventory/index.mjs --check
node tools/compile-skills.mjs --check
node --test tools/skill-dsl.test.mjs tools/skill-dsl-review.test.mjs tools/skill-dsl-portable-isolation.test.mjs tools/skill-materials/index.test.mjs tools/ability-inventory/index.test.mjs
node tools/skill-materials/verify.mjs
node tools/verify-unified-heroes.mjs
node tools/verify.mjs
node tools/verify-pool.mjs --proof
node tools/verify-pool.mjs
node tools/verify-unified-dsl.mjs
node tools/verify-unified-tla.mjs
```

需要 Node 24+、仓库固定版本 Lean 4.19.0；TLC 使用固定版本 1.8.0 的官方 JAR 并核对 SHA-256，需要 Java 11+。设置 `LEAN_BIN` 或 `TLA2TOOLS_JAR` 可使用本地工具。完整项目类型检查与测试继续由仓库固定 NSH 0.9.0 执行。

新增检查已经接入 `tools/ci.mjs` 与现有 `OpenSha CI`。报告输出到 `.nsh/ci/reports/` 并由工作流收集；不写入源码目录。库存来源变化时需运行 `node tools/ability-inventory/index.mjs --write` 并审阅差异。更新 79 将的提交快照使用 `node tools/verify-unified-heroes.mjs --write`。

单独运行 `node tools/skill-materials/verify.mjs --require-complete` 检查全量来源是否真正完成。当前它应失败；普通结构校验通过只说明不完整状态及其文件彼此一致。CI 通过同样只表示本次已实现部分满足所列检查，不能把上表的剩余条件自动变为完成。
