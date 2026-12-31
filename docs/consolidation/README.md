# 单主线整合与历史恢复

`main` 是唯一长期开发入口。旧分支的名称、完整提交与文件树保存在[恢复索引](branches.json)。按提交取回旧文件不需要保留对应的远端分支。功能是否启用由[当前产品规则](decisions.md)和[武将准入表](../roster.md)决定。

## 本轮范围

2026-12-31 UTC 从 `ab1611c3ee12f29cc093ddf16306abdce7dc0f68` 开始。GitHub 的 8 页分支记录与 Git 引用逐项核对，共 748 个分支、734 个不同的头提交，仅主分支受保护。原保全索引补入 40 条新增分支。主线最早的恢复点留在索引里，本轮主线起点以 [远端快照](remote-refs-at-start.json) 为准。

本轮关闭此前 122 个开放 PR。采用 [#256](https://github.com/Hubujiu/OpenSha/pull/256) 及其前序的运行与验证改动。后续研究、独立改动和未完成分支通过保留原父提交的合并进入历史，未将整棵实验文件树引入产品。原始 [#265](https://github.com/Hubujiu/OpenSha/pull/265) 的证据仍可按提交访问。

## 首轮保全记录

[#227](https://github.com/Hubujiu/OpenSha/pull/227) 的起点是 `664943022a85cec87dc468b43997a206e8ea4045`，当时有 708 个分支、694 个不同头提交、693 个不同文件树。

这些分支中有 1,813 个原提交尚不在起点主线历史里。去掉互为祖先的重复入口后，415 个独立提交头足以覆盖全部旧成果。13 个明确标注 `archive: retain original branch histories` 的保全合并把这些原提交纳入祖先图；每一个保全合并都保持起点的文件树不变。之后的工具整合才改变当前文件树。

完整原对象已下载到独立本地库：18,923 个对象、0 个缺失对象；移除对旧工作区的对象依赖后，`git fsck --full --no-dangling` 通过。保全链只建立对已有对象的引用，没有把所有分支工作目录复制到产品里。

| 文件 | 用途 |
| --- | --- |
| [branches.json](branches.json) | 两轮共 748 个分支，逐项保存名称、完整 SHA、tree、用途、证据路径、关联 PR 和待定决策 |
| [branches.csv](branches.csv) | 同一清单的筛选与搜索版本 |
| [history-preservation.json](history-preservation.json) | 13 个历史保全提交及其 415 个原始父提交 |
| [remote-refs-at-start.json](remote-refs-at-start.json) | 本轮完整远端快照，供长期候选历史检查使用 |
| [pull-requests.json](pull-requests.json) | 首轮 199 个当时开放的 PR 及其固定头提交的原 CI 状态 |
| [pr-review.md](pr-review.md) | 非草稿 PR 的逐项判断及旧失败的核实结果 |
| [pending-heroes.json](pending-heroes.json) | 97 个分支武将候选、6 个主线私有模型、10 个关卡敌人的精确恢复位置 |
| [decisions.md](decisions.md) | 当前已经确定的 MVP、UI、武将方向及实际剩余缺口 |
| [validation.json](validation.json) | 首轮工具接回、原字节核对及实际本地验证记录 |

`historical` 表示用于追溯的历史内容；`archived-pending` 表示保留实现并等待指定决策；`equivalent` 表示已确认增量在现主线得到覆盖；`integrated` 只用于当前主线或本次实际接回的独立工具。这些是 PR #227 采集时的分类，不替代当前决策或具体武将、媒体、整局验收；已取消的方向不再因旧分类成为待办。

## 当前保留的可用工具

- **武将生产交接工具**：从固定历史证据生成只读交接清单，保留 `accepted:false` 等原状态。见 [使用说明](../../tools/hero-production-handoff/README.md)。
- **图集分层离线工具**：在现有 Studio 审查流程中支持可选图层、离线拆层和对照。无分层输入的原行为继续通过测试。见 [图集工具](../../tools/art/atlas/README.md)。
- **分支保全门禁**：检查名称和提交身份、原文件树、祖先可达性、全部可达对象、远端变动和分支保护。工具只读取和报告，不删除分支。见 [门禁说明](../../tools/branch-consolidation/README.md)。

目前五人局只向已对齐的精确版本开放。历史模型的验证结果不授予新版权限。

## 验证保全候选

完整历史检查需要非浅克隆。CI 使用完整 Git 历史，并把保全门禁及新工具测试加入现有验证流程。固定快照可以长期用于此候选检查；其结果始终是 `deleteReady:false`，不冒充最新远端主线状态。

```bash
node tools/branch-consolidation/index.mjs \
  --candidate "$(git rev-parse HEAD)" \
  --remote-refs docs/consolidation/remote-refs-at-start.json
```

## 删除资格的最终核验

合并必须使用 **merge commit**。Squash 或 rebase 会丢掉这些原始父提交关系，不能用于此次保全 PR。通过必需的 OpenSha CI 后，再核对实际远端 `main`。

最终核验应重新读取 GitHub `/repos/Hubujiu/OpenSha/branches?per_page=100&page=N` 的所有页，直到最后一页；记录每条 `name`、`commit.sha` 和 `protected`。按 `opensha.remote-refs/v1` 保存完整快照，包含真实 `capturedAt`、`complete:true` 和准确 `branchCount`。不可把旧的 `remote-refs-at-start.json` 当成最新远端快照。

```bash
node tools/branch-consolidation/index.mjs \
  --target FULL_REMOTE_MAIN_SHA \
  --remote-refs current-remote.json \
  --maintenance-ref integrate/one-main-verified-roster=FULL_MERGED_PR_HEAD_SHA
```

每一项显式声明一个新建且已进入主线历史的临时整合或维护分支。其精确 SHA、对象身份、祖先关系和未保护状态都必须验证，原 748 个分支的任何推进仍会阻断。已经删除的临时分支省略对应参数，新增的其他维护分支也必须按实际 SHA 逐项登记。

只有 `verificationPassed:true`、`objectGraphComplete:true`、`deleteReady:true` 同时成立，才具备该快照下的历史保全删除资格。默认主线始终保留；受保护、未知保护、未收录或已经推进的分支不得按旧结论批量删除。实际清理时应使用每条记录的预期 SHA，并在任何引用变化后重新检查。报告只证明成果可恢复，不把待定功能认定为已验收。

## 旧成果如何恢复并继续开发

完整克隆最新 `main` 后，不需要旧远端分支仍然存在。按清单中的原提交即可创建独立工作区或恢复分支：

```bash
git worktree add --detach ../OpenSha-historical ORIGINAL_FULL_SHA
git switch -c restore/example ORIGINAL_FULL_SHA
```

以上是二选一的恢复方式，使用尚不存在的新目录或新分支名。需要自动生成带安全引用的命令时，可在门禁命令末尾加 `--restore ORIGINAL_BRANCH_NAME`。

**后续启用候选时，不能再靠 `git merge` 旧分支判断是否接入。** 保全之后旧提交已是 `main` 的祖先，Git 可能显示 already up to date，尽管该候选的运行文件仍未采用。应从最新 `main` 新建功能分支，对照保存的原始提交、按实际需要 cherry-pick 指定改动或移植相关文件，解决与当前代码的差异，再运行所需测试和 Lean 验证，经新的 PR 接入。

历史分支页或旧 PR 的 merged 标记也不表示实验功能正式启用。实际产品入口以 `standard/product-heroes.ts`、当前运行代码和新的验证记录为准。
