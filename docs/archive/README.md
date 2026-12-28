# 既有成果归档

> 当前产品已继续整合54个扩展版本、新启动界面和21张重绘图鉴；实际接入见[统一接入记录](../milestones/completed-work-integration.md)。本目录保存原Noname迁移交接和历史快照。

全部旧分支的原提交历史、精确恢复位置和删除门禁现在统一见[单主线索引](../consolidation/README.md)。下面的原补丁继续可用；当前已接回的静态工具及保留的功能决策以新索引为准。

本目录把已有工作保存在当前仓库内，供后续补将时继续使用。五人本地试玩仍运行现有标准牌桌；归档补丁中的实验代码和 workflow 不会自动加载或启用。原远端分支和 PR 继续保留。

## 保存了什么

| 文件 | 内容 |
| --- | --- |
| [noname-mapping-20261228.patch](noname-mapping-20261228.patch) | 原 Noname 交接相对基线的完整 Git 补丁，95 个文件变更 |
| [noname-mapping-20261228.manifest.json](noname-mapping-20261228.manifest.json) | 基线与目标提交、tree、补丁摘要、每个文件的模式及 blob ID、实际重建结果 |
| [noname-mapping-20261228.handoff.md](noname-mapping-20261228.handoff.md) | 原交接说明的原样快照 |
| [noname-mapping-20261228.blob-index.json](noname-mapping-20261228.blob-index.json) | 原交接组件、PR、精确提交、运行证据及文件索引 |
| [deferred-work.md](deferred-work.md)、[deferred-work.json](deferred-work.json) | 关键未完成工作与后续候选的完整 SHA、原状态和来源 |
| [pull-requests-before-five-player.json](pull-requests-before-five-player.json) | 本轮收敛前 222 个 PR 的头提交、基线、状态与链接快照 |

基线提交为 `b4d4f4d220772b09362a5d91a15752358bebba99`，tree 为 `625874c3a23bdf984891e8ad59e27e9ff52ce360`。原交接提交为 [`f0e21832552530b82dedf38b0250eaac10e9ebfe`](https://github.com/Hubujiu/OpenSha/commit/f0e21832552530b82dedf38b0250eaac10e9ebfe)，tree 为 `6683506d77074caa38a21fc1f729a3acd84b8dad`。

补丁保存 94 个新增文件和 1 个修改文件，没有删除文件。原来的 15 个实验 workflow 被保存在补丁文本中，未变成当前 `.github/workflows` 下的新任务。完整重建会得到原交接文件树，包括其原始 `HANDOFF.md`；当前根目录的产品交接仍服务五人试玩。

原交接快照保留原始文字和相对链接；其相对路径按原提交解释，可在重建目录或[原始提交页面](https://github.com/Hubujiu/OpenSha/blob/f0e21832552530b82dedf38b0250eaac10e9ebfe/HANDOFF.md)查看。历史任务范围和测试数不替代当前[交付记录](../milestones/five-player-local.md)。

## 完整性验证

归档制作时实际使用临时独立 `GIT_INDEX_FILE` 读取基线，执行 `git apply --cached`，再执行 `git write-tree`。观察到的 tree 与原目标精确相同：

```text
6683506d77074caa38a21fc1f729a3acd84b8dad
```

补丁为 1,378,897 字节，SHA-256 为：

```text
8777090b57b7f35db83f1751ecbbea261fda66bc02622904f50ed6caf92a2ee0
```

验证没有切换当前分支、改动当前工作区或其 Git index。它验证完整文件树能够重建，不等同于重新运行归档程序，也不恢复原提交的全部历史。

## 在独立目录恢复

以下命令在当前仓库根目录使用 Git Bash / WSL 执行。新目录必须不存在；如已存在，换一个目录名。它不会覆盖当前五人版工作区。

```bash
archive_patch="$(git rev-parse --show-toplevel)/docs/archive/noname-mapping-20261228.patch"
git fetch --no-tags origin b4d4f4d220772b09362a5d91a15752358bebba99
git worktree add --detach ../OpenSha-noname-archive b4d4f4d220772b09362a5d91a15752358bebba99
git -C ../OpenSha-noname-archive apply --index --binary "$archive_patch"
git -C ../OpenSha-noname-archive write-tree
```

最后输出应为上面的目标 tree。基线提交已在本机时可省略 fetch。只需要当前仓库里的补丁与基线，无需依赖原 handoff 分支还在本机；原远端分支仍保留作为第二入口。

重建目录用于查看和继续开发。未来选取需要的武将或通用机制回到新的开发分支，经当前产品基线复验后再合入，避免把未完成实验直接当作产品功能。

## 原始状态与下一步

交接原文记录了静态清点、部分只读能力和机制验证；完整技能、完整武将准入仍为 0，组合运行回归未完成。typed importer 只有机制交接，尚未实施。原始门禁继续保留其 HOLD 状态，不因归档重建成功而升级。

现阶段先交付五人本地局，之后只逐批补武将。既有身份候选、排位候选、媒体工单和迁移 WIP 的精确位置见[后续索引](deferred-work.md)。本目录没有删除原分支，也没有关闭原 PR。
