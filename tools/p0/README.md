# P0 执行映射维护

[按武将查阅](../../docs/p0/README.md) · [能力索引](../../docs/p0/capabilities.md) · [Effect 索引](../../docs/p0/effects.md)

本工具在 Node 24 中读取源码、检查记录、生成 Markdown 和 JSON。TypeScript 只安装在本目录。对局、UI、存档和 Lean 导出均不导入这套开发工具。生成和 CI 全程可离线运行，安装依赖后无需模型或 API 密钥。

## 使用

从仓库根目录运行。完整 `code` 检查会先跑无界面测试，再用真实 JUnit 验证映射与定向证据。

```sh
npm ci --prefix tools/p0 --ignore-scripts --no-audit --no-fund
node tools/p0/index.mjs check
node tools/p0/index.mjs json --report .nsh/p0.json
node tools/p0/index.mjs skill 清侧 --index .nsh/p0.json
node tools/p0/index.mjs hero msgs-263-classic --index .nsh/p0.json
node tools/p0/index.mjs effect bus.answer --index .nsh/p0.json
node tools/p0/index.mjs capability pay --index .nsh/p0.json
node tools/p0/index.mjs query @canReplace --index .nsh/p0.json
node tools/p0/index.mjs timing 使用时 --index .nsh/p0.json
node tools/p0/index.mjs card 桃 --index .nsh/p0.json
node tools/p0/index.mjs mode 烽火 --index .nsh/p0.json
node --test tools/p0/index.test.mjs
node tools/ci.mjs code
```

查询未提供 `--index` 时从当前源码重建。已保存的索引只用于快速查询，不能用于 `check` 或 `write`。比对分支时先核实 `sourceHash`。传 `--junit` 会加入本轮用例，CI 的完整报告为 `.nsh/ci/reports/p0.json`。

## 如何读取 JSON

| 字段 | 含义 |
| --- | --- |
| `heroes` | 产品、试用、探针和隔离实现分池。每个版本列出初始 printed 和固定授予目标 acquired，后者可引用别将持有的同一执行键。获得者、临时授权与候选路径见 grants。 |
| `skills` | id 为精确索引，runtimeKey 为实际持有键。owners 是原将或独有派生的来源。trigger、guard、cost、target、read、write 描述执行前提和关键状态。 |
| `steps` | 每项技能按 1 起始编号。sources 可查 symbols 的文件和行范围。effects 既含触发入口，也含中间参数、同步处理和后续任务，具体控制流以 detail 为准。空数组表示该步没有单独列出的 Effect。 |
| `origins` | 扩展技能事件绑定步骤。保留运行时 sourceId 与 branchId。两项均为短横线时，该路径没有带版本来源的技能事件。 |
| `effects` | 逐 kind 给出分派器和直接调用、静态构造位置、展开后的参数结构、主选择字段 field 与各分支 sites、额外有限字符串字段 axes、主要后继和语义。shapes[].sites 的 direct 为该成员对应的对象字面量，factory 从调用实参经可选的 via 转发点到 factory 指定的构造体。 |
| `byEffect`、`byCapability` | 从 kind、kind.主分支值或能力键逆查步骤、牌、模式和规则。分支键第一段固定为 Effect.kind，第二段按 field 解释。 |
| `rules`、`language`、`timings`、`queries` | 实际装载规则与操作、查询、时机、动作、提示、判定的执行边界。route 按该技能是否直接挂载专属规则区分 native、dsl、hybrid。通用门控不会自动把宿主技能算作 DSL。 |
| `grants`、`suppressions`、`locked`、`forbidden` | 追加、借用和替换的关系，压制保留键与化身排除表。候选出现不代表任何一局都可获得。 |
| `checks` | 解析到 loadout.has 或 learned 的调用点。固定字面量键进入核对，动态表达式保留原文，运行资格按对应步骤复核。 |
| `source`、`symbols` | 相对源码路径的内容摘要、符号声明的 1 起始行范围。摘要按 LF 规范化，排除测试计时和机器路径。 |
| `evidence.bySkill` | 仅传 JUnit 时存在。每键关联实际通过的测试文件和标题。它说明哪些用例有证据，不代表整条执行路径或每个分支都经动态验证。 |

## 维护

1. 以 [产品注册表](../../standard/product-heroes.ts)、[实验桌](../../standard/lab.ts)、[H108 版本表](../../engine/abilities/h108.ts) 与 [授权逻辑](../../engine/abilities/loadout.ts) 为准。注册身份分母与手写执行步骤分开维护。新增技能须接入对应定向用例。
2. 在 [data](data) 的相应模块复核和更新路径。每一步依次记录源符号、Effect 引用、能力键和分支描述。前三列用空格分隔，直接路径无单列 Effect 用 `-`。保留空选代价、前后状态、支付时点、是否耗次、重新入栈及清理条件。步骤调整后重查事件指向。
3. [inspect.mjs](inspect.mjs) 用 TypeChecker 展开别名、联合、交叉与多 kind 成员。只采集 advance 和 resolveEffect 的外层 e.kind 分派，处理共用 case。选择器按声明身份区分同名分支，委托 [selectors.mjs](selectors.mjs) 定位类型、构造与显式比较。站点 role 中 type 表示声明，producer 表示构造，handler 表示选择字段比较，body 表示经复核的执行范围。缺少直接比较的路径须在 [indirect.mjs](data/indirect.mjs) 登记。比较与实际处理分离时可在 [shared.mjs](data/shared.mjs) 补充。两端源码片段须在分派器所调函数内各自匹配唯一一行。静态线索不保证队列能在特定场景抵达。
4. 核对场景、语义和测试后再更新文档。只运行 `write` 会保留已有用例页，传入 JUnit 才更新该页。CI 会核对全部页面。不要只为消除摘要差异而重写文档。

```sh
nsh test --jobs 4 --junit .nsh/ci/reports/headless.xml
node tools/p0/index.mjs write --junit .nsh/ci/reports/headless.xml
node tools/p0/index.mjs check --junit .nsh/ci/reports/headless.xml --report .nsh/ci/reports/p0.json
node --test tools/p0/index.test.mjs
```
