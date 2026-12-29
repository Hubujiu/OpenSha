# P0 执行映射维护

[按武将查阅](../../docs/p0/README.md) · [能力索引](../../docs/p0/capabilities.md) · [Effect 索引](../../docs/p0/effects.md)

本工具在 Node 24 中读取源码、检查记录、生成 Markdown、JSON 和独立 HTML 检索页。TypeScript 只安装在本目录。对局、UI、存档和 Lean 导出均不导入这套开发工具。生成和 CI 全程可离线运行，安装依赖后无需模型或 API 密钥。

## 使用

从仓库根目录运行。完整 `code` 检查会先跑无界面测试，再用真实 JUnit 验证映射与定向证据。

```sh
npm ci --prefix tools/p0 --ignore-scripts --no-audit --no-fund
node tools/p0/index.mjs check
node tools/p0/index.mjs json --report .nsh/p0.json --html .nsh/p0.html
node tools/p0/index.mjs skill 清侧 --index .nsh/p0.json
node tools/p0/index.mjs hero msgs-263-classic --index .nsh/p0.json
node tools/p0/index.mjs effect bus.answer --index .nsh/p0.json
node tools/p0/index.mjs effect 'afterDamage.?' --index .nsh/p0.json
node tools/p0/index.mjs capability pay --index .nsh/p0.json
node tools/p0/index.mjs material 1168@20127 --index .nsh/p0.json
node tools/p0/index.mjs material '#496' --index .nsh/p0.json
node tools/p0/index.mjs program 1000004 --index .nsh/p0.json
node tools/p0/index.mjs demand skill.modify --index .nsh/p0.json
node tools/p0/index.mjs query @canReplace --index .nsh/p0.json
node tools/p0/index.mjs timing 使用时 --index .nsh/p0.json
node tools/p0/index.mjs card 桃 --index .nsh/p0.json
node tools/p0/index.mjs mode 烽火 --index .nsh/p0.json
node --test tools/p0/*.test.mjs
node tools/ci.mjs code
```

查询未提供 `--index` 时从当前源码重建。已保存的索引只用于快速查询，不能用于 `check` 或 `write`。比对分支时先核实 `sourceHash`。传 `--junit` 会加入本轮用例，CI 的 `opensha-review` 附件包含 `.nsh/ci/reports/p0.json` 和 `p0.html`。用浏览器直接打开 HTML 即可离线查询。只有点击源码链接时才需要 GitHub。链接按生成报告时的 HEAD 固定，本地改动先以工作树为准。

`skill` 查现有实现，支持名字、运行键、完整 ID 或草稿的产品键。`material` 查材料名、完整资料 ID、武将名或编号键、`页号@修订号`、带井号的草稿行号，以及已关联的主线和离线技能键。一个页面修订也可能对应多个版本。用 `program` 查草稿程序 ID，保留多个共享者。`demand` 查草稿需求标签与全部位置。位置 0 是类型栏，正文从第 1 句起。

## 如何读取 JSON

| 字段 | 含义 |
| --- | --- |
| `heroes` | 产品、试用、探针和隔离实现分池。每个版本列出初始 printed 和固定授予目标 acquired，后者可引用别将持有的同一执行键。获得者、临时授权与候选路径见 grants。 |
| `skills` | id 为精确索引，runtimeKey 为实际持有键。owners 是原将或独有派生的来源。trigger、guard、cost、target、read、write 描述执行前提和关键状态。 |
| `steps` | 每项技能按 1 起始编号。sources 可查 symbols 的文件和行范围。effects 既含触发入口，也含中间参数、同步处理和后续任务，具体控制流以 detail 为准。空数组表示该步没有单独列出的 Effect。 |
| `origins` | 产品扩展和隔离试验的技能事件绑定步骤。绝勇在两个不同步骤使用同一公开地址。保留运行时 sourceId 与 branchId。两项均为短横线时，该路径没有带版本来源的技能事件。 |
| `effects` | 逐 kind 给出分派器和直接调用、静态构造位置、展开后的参数结构、主选择字段 field 与各分支 sites、额外有限字符串字段 axes、主要后继和语义。shapes[].sites 的 direct 为该成员对应的对象字面量，factory 从调用实参经可选的 via 转发点到 factory 指定的构造体。 |
| `effects[].branches`、`omitted` | 每个选择值都有独立处理说明、来源、能力和直接后继。后继包含同步处理、压栈任务和可选菜单，无条件顺序另看说明。省略字段的两条入口单列。按 `kind.值` 查询只返回该值的能力与后继，按 shapeIds 限定能容纳此值的结构。编号从 1 起，指向整个 kind 的 shapes。构造位置按结构汇总，逐值位置另看分支 sites。 |
| `byEffect`、`byCapability` | 从 kind、kind.主分支值或能力键逆查步骤、牌、模式和规则。分支键第一段固定为 Effect.kind，第二段按 field 解释。 |
| `rules`、`language`、`timings`、`queries` | 实际装载规则与操作、查询、时机、动作、提示、判定的执行边界。route 按该技能是否直接挂载专属规则区分 native、dsl、hybrid。通用门控不会自动把宿主技能算作 DSL。 |
| `grants`、`suppressions`、`locked`、`forbidden` | 追加、借用和替换的关系，压制保留键与化身排除表。候选出现不代表任何一局都可获得。 |
| `checks` | 解析到 loadout.has 或 learned 的调用点。固定字面量键进入核对，动态表达式保留原文，运行资格按对应步骤复核。 |
| `source`、`symbols` | 相对源码路径的内容摘要、符号声明的 1 起始行范围。摘要按 LF 规范化，排除测试计时和机器路径。 |
| `evidence.bySkill` | 仅传 JUnit 时存在。每键关联实际通过的测试文件和标题。它说明哪些用例有证据，不代表整条执行路径或每个分支都经动态验证。 |
| `reference` | [草稿 #229 对照](../../docs/p0/reference.md) 的程序绑定、调用和后端分派。草稿 Effect 与当前代码分开编号并核对。 |
| `materials.versions`、`paths` | [技能资料](../../docs/p0/materials.md)按来源顺序排。通过 path 读取门槛、费用、目标和动作。p 是原分句号，cond 为当前步条件，op 为作用，caps 为需求导航。无独立能力时 reason 说明缘由。缺句单列在 unresolved，缺文则 path 为空。 |
| `materials.byDemand`、`materials.byCapability` | [需求标签](../../docs/p0/demands.md)逆查草稿行号与位置，能力逆查行号与该材料的步骤序号。二者均不自动生成运行时边。 |
| `materials.snapshot` | 对有序资料、来源、解读、需求词表与镜像异名表的 JSON 做 SHA-256。与引擎源码摘要分开更新。 |

## 实际调度与事件

[运行观察](../../docs/p0/observations.md)从分派值或技能来源查找曾到达该处的测试。与按测试标题匹配的 `evidence.bySkill` 分开。JSON 的 `observations.byEffect` 和 `observations.byOrigin` 给出完整的用例编号，从 1 起对应 `observations.tests`。形如 `loyalty.?` 的键表示省略选择字段。`effect` 查询提供对应测试名，`skill` 逐个公开来源列出测试名。同一测试可分别走接受和放弃两条路径。

需要重新测量时先将新增测试加入 Git 索引，在安装 NSH 的环境里从仓库根运行。常规 `check` 和 CI 读取已提交的测量记录，只运行原版测试。重新测量会在临时项目中串行执行一次全套测试，完成后移除临时项目。

```sh
node tools/p0/observe.mjs write
node tools/p0/index.mjs write --junit .nsh/ci/reports/headless.xml
```

1. 采集器复制当前工作树里的已跟踪应用和测试。只在副本的两个分派入口、公开技能事件提交点和测试注册处插入观察代码。它只采集种类、选择字段、过滤隐藏来源后的技能地址与测试标识。
2. 按串行测试的起止边界合并测试进程及 `open()` 子应用的记录。模块初始化时发生在用例外的事件不归给任何测试。一次测试内相同键只计一次。未映射标签、重叠测试、失败或不完整的 JUnit 都不能生成新快照。
3. `data/observed.jsonl` 首行记录代码与测试输入摘要和用例数。其后按测试名排序，每行由文件与标题、分派键集合、公开来源集合组成。输入变化时隐藏旧快照，传入 JUnit 时逐项比对测试身份。
4. 每行只说明某次测试执行到过相应分派或公开来源。测试包含多角色、重放、预演、直接调用和拒绝路径。不能仅凭两个键同在一个测试中就把它们连成调用关系。静默技能及直接执行的动作另查步骤和源码。

## 两份代码的复核

主线的执行事实来自当前工作树。另用 [#229 的固定修订](https://github.com/Hubujiu/OpenSha/tree/c860daa73556290ff75696102af03528f2596817) 比较草稿已有的能力、技能资料、程序和分支。普通检查只读本仓库。需要从原快照复算时，在独立目录准备该修订，以下命令从当前仓库运行。

```sh
node tools/p0/reference.mjs check ../OpenSha-P0-reference
node tools/p0/materials.mjs check ../OpenSha-P0-reference
node tools/p0/materials.mjs check ../OpenSha-P0-reference .nsh/normalized-rules.json
```

前两条核实输入摘要与投影结果，材料检查还核对每条证据的文件和行范围。最后一条可选，接受本地的 JSON 对象，键为完整材料 ID，值为该版本的规范化正文。须包含所有标注已核的版本。工具先检查固定修订下的索引器和依赖，再逐条校验 SHA-256 与原 `indexFor` 的分句和标签坐标。该文件只用于本地复验，不随报告提交。

- `data/materials.jsonl` 按草稿 `versions.jsonl` 行号保留身份、原文指纹、分句证据、提示和需求。相同技能名不会自动合并。只有规则指纹、顺序一致的技能类型与名称全部相同时，才共用 `data/paths.jsonl` 的同一条解读。
- `data/sources.jsonl` 区分原修订、同文复验、图鉴原文和图鉴技能引用规范化。四类都经过原指纹及分句索引复验。没有复验的图鉴对照、仅草稿证据和无正文条目列在[待核清单](../../docs/p0/pending.md)。解读不等于程序准入。
- 初次整理时用 GPT-5.4 mini 和 GPT-5.4 批量拆句、对照和复核，再针对计数、目标、可选分支与版本差异修订。指纹只能核实材料版本。运行时映射以当前源码为准，历史解读有独立的证据等级。后续复核直接编辑结构化记录，生成器无网络请求。
- 更新来源时先核对新修订、摘要、所有者与程序。用 `reference.mjs write` 和 `materials.mjs write` 加工作树路径重建各自的固定投影，重新复核对应的语义和测试。禁止用相近版本补齐缺文。

## 图鉴复核

[图鉴异名表](../../docs/p0/materials.md#镜像异名对照)列出 14 处名称或模式差异。用 `material 擅政` 能找到历史的擅政与镜像同名的现行奢权。结果中 `atlasAlias` 只表示镜像的显示方式，精确身份仍看 `id`。蒋琬的巅峰1、巅峰2同文，仍按固定来源的模式修正分别定位。

如有本地的 768 条目图鉴 HTML，可用以下命令输出逐条对照的 JSON。最后一个参数可省略，格式与上节相同。工具只读取内嵌数据，先检查固定文件摘要，全程离线。图鉴有更新时，应重新核查版本与姓名，不能沿用旧坐标。

```sh
node tools/p0/atlas.mjs ../OpenSha-P0-reference .nsh/atlas.html .nsh/atlas-report.json .nsh/normalized-rules.json
```

图鉴文件的 SHA-256 是 `5667916dab7725747df96f642b0707c1e4e41f4fcb8c25111cea3ff2d541007e`。图鉴共 768 个条目、1,746 个技能栏、2,015 条分模式描述。按武将、技能和模式定位到 1,845 条现行资料，另有 170 条属于草稿明确排除的角色。输出另列 16 个没有描述的技能栏和 5 个没有技能的条目。无正文的“窥目”占一个描述字段。

- `general`、`slot`、`skill`、`number` 分别是镜像中的武将顺序、武将内技能顺序、全局技能顺序和全局非空描述顺序。都从 1 开始。`line` 和 `id` 指向固定版本资料。`generalLine` 指向 #229 的 generals.json。排除依据在 `exclusionReasons`。
- `exact` 表示镜像去除显示格式后与固定指纹和索引一致。`display` 表示已核原文中的技能引用省去标题后缀后与镜像一致。`different` 仅表示文字仍有差异。`identity` 只对照身份。`unavailable` 表示原文为未知。`excluded` 表示草稿排除。未提供本地正文时，无法区分的 `display` 和 `different` 归入 `identity`。
- 这一比较只涵盖镜像展示的模式。历史版本另按 #229 的独立身份保存。镜像差异不会覆盖产品执行。行图在镜像中有摸牌上限，仓库中用种子 13 的公开回放可见第 3 回合三次约数条件成立并各摸 1 张，见 [P0 复测](index.test.mjs)。

## 维护

1. 以 [产品注册表](../../standard/product-heroes.ts)、[实验桌](../../standard/lab.ts)、[H108 版本表](../../engine/abilities/h108.ts) 与 [授权逻辑](../../engine/abilities/loadout.ts) 为准。注册身份分母与手写执行步骤分开维护。新增技能须接入对应定向用例。
2. 在 [data](data) 的相应模块复核和更新路径。每一步依次记录源符号、Effect 引用、能力键和分支描述。前三列用空格分隔，直接路径无单列 Effect 用 `-`。保留空选代价、前后状态、支付时点、是否耗次、重新入栈及清理条件。步骤调整后重查事件指向。
3. [inspect.mjs](inspect.mjs) 用 TypeChecker 展开别名、联合、交叉与多 kind 成员。只采集 advance 和 resolveEffect 的外层 e.kind 分派，处理共用 case。选择器按声明身份区分同名分支，委托 [selectors.mjs](selectors.mjs) 定位类型、构造与显式比较。站点 role 中 type 表示声明，producer 表示构造，handler 表示选择字段比较，body 表示经复核的执行范围。缺少直接比较的路径须在 [indirect.mjs](data/indirect.mjs) 登记。比较与实际处理分离时可在 [shared.mjs](data/shared.mjs) 补充。两端源码片段须在分派器所调函数内各自匹配唯一一行。静态线索不保证队列能在特定场景抵达。
4. 在 `data/branches-*.mjs` 逐值登记处理和后继。引用包含实际分支处理位置的函数。共享入口的能力不自动下放给所有分支。参数缺省另在 `build.mjs` 记录。检查正反向索引和不同分支间是否混入无关能力。
5. 核对场景、语义和测试后再更新文档。只运行 `write` 会保留已有用例页，传入 JUnit 才更新该页。CI 会核对全部页面。不要只为消除摘要差异而重写文档。

```sh
nsh test --jobs 4 --junit .nsh/ci/reports/headless.xml
node tools/p0/index.mjs write --junit .nsh/ci/reports/headless.xml
node tools/p0/index.mjs check --junit .nsh/ci/reports/headless.xml --report .nsh/ci/reports/p0.json
node --test tools/p0/*.test.mjs
```
