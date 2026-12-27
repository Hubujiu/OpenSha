# 逐武将缺口矩阵与合批候选

本工具与 [逐将正式验收门禁](../hero-acceptance/README.md) 分工：**矩阵只盘点、推荐与记录缺口；门禁才允许独立质量验收通过**。批量复用规则/调度不能替代单个版本的真实技能、身份/排位对局、语音播放、权利及视觉/听审。无需为缺项武将生成形式上的独立签收。

## 重复运行

Node 24+，无外部依赖。使用有授权的本地 Git checkout，先正常获取协调 PR、生产 PR 与 I/I2 的固定 commits（不需要切换工作树）。记录完整 #15 roster 与最新 #19 handoff 的提交和文件路径，并给出已读取的 PR pr/head/base/kind/ci；生产分支标 production，I 身份接入标 identity，I2 排位标 ranked，暂停活动标 activity。I/I2 自带的交付文件只是副本，不重复算生产成果。不要依赖 PR 描述的数量或自动将最新活动分支认作生产。CI 记录仅限该 commit，没检查或未通过则标未验证。可使用 GitHub 连接器一次查出所有当前 PR 的固定 head/base 和 CI，再构造 manifest；每轮只更新这些 refs、CI 与两张账本，不需逐 PR 手工计数。

```sh
node --test tools/hero-matrix/index.test.mjs
node tools/hero-matrix/index.mjs --manifest tools/hero-matrix/snapshots/20261227-2035/manifest.json --root /path/to/authorized/checkout > matrix.json
```

只读本地 Git 对象，按 PR base/head diff 查独立交付、接入和排位 JSON 及相关模块/测试文件。离线连接器也可直接构造 --snapshot：schema="opensha-hero-matrix-snapshot/1"，roster/handoff 各为 {ref,path,blob,content}；sources 每个 {pr,head,base,kind,ci,records:[{path,blob,content}],files:[{path,blob,content}],assets:[{path,blob}]}。记录、代码及账本的原始 UTF-8 bytes 必须真实匹配 Git blob SHA-1，不能加入拼接、人工修正或不同 commit 的内容。assets 只有授权候选仓库路径索引，不下载原始图片/音频，不证明内容或权利。输入需要完整 PR 差异/文件列表；工具不会把未知仓库文件猜成存在。

可选择加入同一完整工单范围、候选 SHA 下独立 QA 真实运行得到的 gate report：

```sh
node tools/hero-matrix/index.mjs --manifest refs.json --root /path/to/repo \
  --gate qa-report.json --gate-sha <独立确认的SHA256> --gate-candidate <当前候选40位SHA>
```

gate 输出必须固定独立审核登记、候选、完整 roster 摘要，并逐版绑定交付字节和收据摘要；旧候选、旧交付或部分范围不接受。不得生产者伪造 gate report。无 gate 时最终通过一律为 0。

## 输出含义

- 领用与来源：按完整稳定 versionKey 统计，旧保护区、同页跨 lane、同页部分领用、冲突记录或重复版本不推荐；没抓到某交付记为 not-in-snapshot，不等于未开发。已确认原画交接、整页所有版本待转交且无特殊复核的页面，仅建议**先核目标模式资格**；未知不猜，不会自动认领。
- 独立技能：核真实模块、测试文件、显式版本/技能标记与候选 CI；列每个 skillId、源修订、模块 Git blob、测试路径等。此阶段报告不意味着行为已接入或所有技能都单独触发过。
- 身份与排位：区分 source-listed、preview、unknown、活动限定、历史排位池、明确赛季名单、I 共享试点、生产者隔离试点。仅认具体版本事件记录的 versionKey/skillId/branchId/seq/step；I 的分支报告另列，不将报告文本误认为同一个回放中的显式事件。完整终局、恢复、Lean 报告与每个技能的明确事件证据分开。历史池试点不表示当前赛季准入或联网排位已实现。
- 媒体：原画/候选摘要不是已放入游戏的立绘，检查候选路径索引也不等于视觉或权利审核；原创台本地址、实际录音引用、仓库文件索引、听审与实际发声完全分开。音画独立终审依赖正式门禁。
- 合批：只对已领用、整页一致、真实独立模块与测试当前 CI 通过、目标身份资格已列且尚缺共享接入的版本建议 I 消化。I2 消化须有明确赛季/历史入池证据并保留待核当前赛季。输出精确 module 路径、Git blob、已报告 commit 依赖与缺项。相同模块 blob、相同技能 ID+来源+修订、完全相同的引擎导入接口仅构成可复用候选信号，并不证明语义等价。不能按相同技能姓名猜测。不同信号可指向同一组；每版技能及实局验收仍逐一做。

## 20:35 固定快照

[索引与汇总](snapshots/20261227-2035/index.json)、[来源 refs/CI](snapshots/20261227-2035/manifest.json)、[完整页面资格核定队列](snapshots/20261227-2035/qualification-queue.json)、[I/I2 合批候选](snapshots/20261227-2035/integration-candidates.json)。索引的 rowFiles 保存全部 1,010 个版本的紧凑行，columns 和 nextDictionary 是解码表；detailFiles 保存 69 个实际已有生产记录的逐技能、对局、媒体、来源、依赖与缺项。在实际 Git 快照上运行，无人工造签收。每份输入记录、代码、账本均用原始字节重算 Git blob SHA 验证；11 项新负控及原 QA 16 项测试分别通过。

- 1,010 版/771 页面；此次读取 17 个生产 PR、3 个集成 PR，69 个独立模块+测试与其对应 CI 通过的版本，941 个未纳入交付快照（不是全都没开发）。
- I 共享身份试点 7，生产者隔离身份试点 12；这些为各自证据口径，不直接相加当全局正式通过。身份每项技能有显式事件记录 5；排位试点 5（历史池 4、另当季名单 1），每项技能有显式事件记录 5；**不意味着每个分支实际播放或整将通过**。
- 21 份候选立绘摘要、69 版台本、34 条录音引用、仓库音频路径索引 0；0 个正式 gate 通过。
- 213 个完整页面/264 版可先核目标模式；48 个已开发版本属于 I 消化候选，7 条复用信号实际对应 4 组不同版本集合（其中3组同时命中模块和接口特征）。此快照的 I2 当前无额外合格未接入候选，不能当作全部武将排位已完成。
- 快照分批文件仅包含技术数据与摘要，不复制原画、音频、台词文本或私有牌面。用户后续提交会使快照过时，必须重查实际账本后才派单。

工具仍须由协调者人工审查候选，不能自动合并、部署或降低验收阈值。
