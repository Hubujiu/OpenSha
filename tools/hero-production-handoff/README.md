# 独立武将生产候选交接（非验收门禁）

#41 `hero-acceptance` 是唯一正式逐版验收，#41 `hero-matrix` 是全局工单盘点；#70 `hero-rework` 从独立正式门禁或真实共享集成试点生成返工队列。它的历史试点索引只接受 `integration/ranked/<versionKey>.json` 并验证候选至签收提交的 Git 祖先关系。与之不同，生产者在隔离基线制作的可移植补丁不是共享候选，不能伪造候选提交、正式签收、播放器证据或许可。

这个只读交接适配器补充唯一缺口：从固定 Git 对象一次取逐版生产交付、补丁、已报告测试、可用结构化真局摘要和媒体缺口，输出独立 I 消费清单。不是替代矩阵或返工门禁，输出 `accepted:false` 与 `formalComplete:0`，schema 明确不同，不可传给正式 gate 或 pilot-index。Git blob、原始字节 SHA-256 与版本、基线、独立测试路径绑定；不读取具体私有轨迹、录音或母图，不执行调度、重绘、播放、提交候选或规则测试。候选 tree 与测试结果依然是**生产者已报告**，不是适配器重新证明。

## 实例（Node 24、Git，无依赖）

先在授权 checkout 获取固定 Git 对象，不能把新 HEAD 自动替代旧固定证据：

```sh
git fetch origin 256b495a24452823b34425c40dd9498a6971a438 a869c8c4a4686a2a5f13f607f5e65cc2cb94a317
node --test tools/hero-production-handoff/index.test.mjs
node tools/hero-production-handoff/index.mjs --root /path/to/checkout --manifest tools/hero-production-handoff/h4b-03.json > production-handoff.json
```

该实例专门适配 #67 H4B-03 的现有 delivery.integration_candidate 格式。不要从其它异构记录猜测缺失字段；如其生产回执已可被矩阵直接解析则优先用现有矩阵。

只读执行的实际输出：谋甄姬原补丁（MD回执三局1077步；无单独JSON，保持 report-only）、另加隐私补丁后完整复验未完成；谋夏侯渊结构化摘要4局1102步；谋曹操4局873步。三个版本正式通过0，三个均未进入共享I。五个真实对象测试含错误补丁 SHA、错误回放 SHA、重复版本、错误测试路径负控。未启动重型 Lean；生产者原测试证据见固定报告。输出不包含台词正文、肖像、音频、对局私有内容。

## I / #70 的消费顺序

1. 读输出 `rows[]`，保留各自 `baseline`, `patch.path`, `patch.sha256`, `reportedTree`, `followup`, `reproduce`；独立三份均从 I30 基线制作，**不能把它们顺序累加**。若需冷重建，只在独立 worktree 固定该基线，先 `git show <productionCommit>:<patch.path> | git -C <scratch> apply --check`，再实际应用；甄姬原补丁之后单独应用隐私修正。按当前 I 目标树人工移植并重新验收，不自动覆盖共享文件。
2. 运行 `reproduce.test`、`reproduce.replay`、`reproduce.full`（真实生成表、全量 code/proof），按当前真实集成 commit 重新保存每将技能事件、真实终局、恢复、Lean 及逐项缺口。旧生产 patch tree 不等同当前 I SHA；旧摘要中的局数不替代新候选验收。
3. I 写现有、准确的 `docs/tasks/hero-bundles/integration/<versionKey>.json`，包含真实候选与回执提交（祖先关系可查）、`accepted:false`。随后复用 #70 原 `--pilot-index` 命令和正式 #41 实例；不得把本适配器导出的 JSON 重命名为签收或从生产端自动批准。立绘、录音、实际播放与版本资格都仍须独立验收。

测试依赖固定公开 Git 文本对象，不依赖用户私有媒体。若 CI checkout 不包含固定生产对象，先按上方明确 fetch 的方式获取。此适配器不更改 CI 默认计划，也不启动工具链重编译。

## 旧交付与直接 Git 技能切片的自动发现（无需逐将手写 manifest）

在授权 checkout 获得两个已固定的实际生产候选，执行：

```sh
git fetch origin 65f039742f8de9929302607dd711c85a4a1025d7 8f5aaa04243b0adf2a0984d76c307d5eb45b95cb
node tools/hero-production-handoff/discover.mjs --root /path/to/checkout --production 65f039742f8de9929302607dd711c85a4a1025d7 --report docs/tasks/hero-bundles/H4-02B.md > production-61.json
node tools/hero-production-handoff/discover.mjs --root /path/to/checkout --production 8f5aaa04243b0adf2a0984d76c307d5eb45b95cb --report docs/tasks/hero-bundles/Qingjian-compulsory.md --slice > production-68.json
node --test tools/hero-production-handoff/index.test.mjs tools/hero-production-handoff/discover.test.mjs
```

旧式 #61 自动枚举固定 Git commit 中 deliveries/ 与 patches/，通过交付报告文件、补丁中的精确新增 versionKey 声明、唯一报告章节、报告前言显式 SHA256、基线和候选 tree 绑定。一份不能证明的候选进入 pending，不凭相近文件名、英雄同名、生成表或技能名称推定。多份精确候选、缺失/不一致摘要、缺少精确补丁、缺少定向测试和回放入口均拒收。只摘取独立报告章节的真实证据文字，不生成缺失的结构化回放 JSON 或复制生产 PR 的总 CI 结果。当前实际发现三版：曹仁616步（2局）；曹纯1433步（5局）；郝昭1424步（5局，固定源待复核，仅隔离实验候选，hold-source-unverified）。三个均为 f54ab7f 独立第30版，原报告个体验收与真实共享 I 迁移必须分开。

#68 的直接技能切片没有生产 patch/delivery；此窄格式要求报告精确版本/修订/技能、唯一版本代码绑定、实际 Git 单亲基线、真实 Git tree、测试/回放脚本确实使用对应 pilotIdentity、结构化终局摘要的步数/哈希和拒绝记录。实际得到谋夏侯惇清俭 **727步、4局、7负控**，真实候选 commit 8f5aaa0 / tree 143711a；不是整个武将、不是非强制弃牌全部场景、不是共享 I 接入。该固定 Git 报告没有单独完整 code/proof 日志引用，因此工具不导入 PR 描述的整体测试数字。任何新格式无法可靠发现时只出缺项；不以报告格式匹配证明行为实际执行，也不以文件摘要证明素材版权。新 CLI 同样输出 opensha-hero-production-handoff/1、formalComplete:0，不得转为正式收据。

实际 Node24 远端固定代码 45b6a742a71db4575c66b268aaac06ca2789f7bd 从重连后新隔离 worktree 复验11/11通过（原5+真实输入与冲突/缺失摘要/缺失补丁/错误候选基线/伪造回放步数6）。只读 Git，不跑重型 Lean。负控只是工具行为验证，不是额外武将实际验收。

### 郝昭后续来源核验候选（#61 新固定交接）

源核验和精确验证候选已取得。使用现有 discover CLI，不修改正式门禁：

```sh
git fetch origin 40e795ffd71e973c2789ccac28014fbb19cf13d8 0051be7c7342ab0c98e7828a51e6d1b7b0715f54
node tools/hero-production-handoff/discover.mjs --root /path/to/checkout --production 40e795ffd71e973c2789ccac28014fbb19cf13d8 --report docs/tasks/hero-bundles/H4-02B.md > production-61-rechecked.json
node --test tools/hero-production-handoff/discover.test.mjs
```

新增可选 sourceRecheck 字段严格核对固定来源凭据提交是本生产提交的祖先、原候选/新候选 tree 和单亲基线，实际 diff 仅 binding 的来源标记/注释及测试断言；不允许以此隐藏行为变更。CI run/job/url 是生产者对精确候选的真实CI记录（CLI检查绑定和格式，不再次联网查询Actions）。缺此组精确对象、错误树/祖先/CI签名或异常代码修改，该版本进入 hold，不自动滑回旧的已验证身份资格；来源通过也不等于正式资格/媒体/独立审核通过。

Dot本机offline时已用授权GitHub Git data读取该实际候选和父提交的树及祖先、逐blob读取两个变化文件及来源凭据，以同一sourceFollowup函数进行只读V8控制验证：真实输入通过；错误tree、错误CI run与URL绑定两类拒绝。新增Node完整Git输入回归已提交，尚未在本地Node重新运行，不能冒充原11项已通过的范围包括这两项。未触发其他重型验证。
