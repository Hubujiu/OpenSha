# OpenSha 维护说明

从最新的 `main` 开始。当前只维护本地五人身份局，一名真人与四名本机 AI。同一张[准入表](docs/roster.md)记录已启用、存在差异和待核的版本。此前要求全部 79 个版本进入新局的口径已结束。

## 改规则

1. 在[固定参考版本](https://github.com/libnoname/noname/tree/15c898ce02fef4fe9c0da7aba7b2e6dd3b255b29/apps/core)找到精确角色、技能和适用模式。先在 [tools/roster](tools/roster/) 增加会失败的正例和反例，记录触发时点、费用、目标、取消、失效与结束清理。若能用普通局进入该窗口，同时保留种子和动作。
2. 用编译后的规则和有类型的效果实现。引擎负责合法动作、原子提交和快照。UI 与 AI 消费同一个公开视图。参考代码只供验证使用。新规则需要更新对应的 Lean 检查、拒绝用例和重放证据。
3. 按[准入步骤](docs/mvp-heroes.md)核对整组技能。安装目录与产品目录分开，新增试验版本不会自动启用。发现差异先下整将，再修复。不要另建候选分支或第二份可玩名单。
4. 运行 [CI](docs/ci.md)。修改规则需 `code` 和 `proof`，涉及素材再跑 `art`。正式合入需等 GitHub 的 OpenSha CI 通过。不要从旧 PR 的绿色状态推断现在可用。

## 排查入口

- 选将、指定版本和交互使用 [standard/product-table.ts](standard/product-table.ts) 与 [ui/application.tsx](ui/application.tsx)。[产品存档](ui/session.ts)只读写 `opensha.identity.v4`，旧存档不迁移。
- 状态校验和回放使用 [engine/kernel.ts](engine/kernel.ts)、[OpenSha.State](formal/OpenSha/State.lean) 和 [ReleasedDraft](formal/OpenSha/ReleasedDraft.lean)。[场景测试](tests/fixture-session.ts)与产品使用同一套存档编解码。
- 已归档的研究、候选和旧 PR 可按[原始提交索引](docs/consolidation/README.md)检查。旧代码已是祖先时，按需挑选具体改动并在当前主线上重验。

当前验证只涵盖明确的规则范围和测试样本。详见[产品范围](docs/mvp-status.md)。后续处理优先级见[同一张表](docs/roster.md)每行的具体问题。
