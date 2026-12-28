# OpenSha · 五人本地试玩交接

本轮把已有成果集中到 `main`，交付五人本地身份局：1 名玩家、4 名本机 AI、25 名现有武将、162 张实体牌。**下一步只在这个基线上补充武将。** 全量 Noname 迁移、更多模式和新媒体制作保留在后续队列。

[运行与下载](README.md) · [本轮验证](docs/milestones/five-player-local.md) · [工作范围](docs/workstreams.md) · [成果与恢复方法](docs/archive/README.md)

## 接手先看

1. [交付记录](docs/milestones/five-player-local.md)：本次提交、CI、应用验证和产物的实际结果。待验证项不能用旧版测试数替代。
2. [ui/session.ts](ui/session.ts) 与 [App.tsx](App.tsx)：新局固定五人，旧档仍按原场景标识恢复，选将和存储保护保留。
3. [归档目录](docs/archive/README.md)：Noname 完整交接补丁、校验清单和关键 WIP 索引。原远端分支继续保留。

开发基线为 `b4d4f4d220772b09362a5d91a15752358bebba99`，即 [#180 工具链合批](https://github.com/Hubujiu/OpenSha/pull/180)。该基线已有标准身份局。本轮收缩产品入口与交付范围，不以完成全量自动导入器为前提。

## 运行和交付

从源码试玩：

```powershell
nsh run App.tsx
```

源码运行需要 NSH 0.9.0；打包后的游戏无需安装 Lean。开发验证使用 Node.js 24 和 Lean 4.19.0，见 [docs/ci.md](docs/ci.md)。

[OpenSha 工作流](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml)为对应提交生成 `opensha-five-player-windows`、`opensha-five-player-web` 和 `opensha-five-player-source`。以成功运行中的实际 artifact 和构建清单为准。Windows 保留完整目录，Web 使用静态 HTTP 服务。

这是开发试玩构建；本轮不创建 Release、不修改 `nsh.json` 版本号。

## 产品入口与保留代码

| 层次 | 本轮安排 |
| --- | --- |
| 新局大厅 | 只开放五人身份局，保留开始、继续、图鉴和返回 |
| 牌桌 | 使用已有标准规则，保留人工操作、AI、响应、托管接管与终局 |
| 存档 | 保留原场景 ID、编码和校验；读档异常需确认覆盖，新局成功保存前不改旧档 |
| 其他模式 | 实现和历史记录保留，用于旧档兼容与后续开发 |
| 无界面实验 | 保留源码与证据，不计入大厅可选武将 |
| Noname 迁移 | 完整交接保存为可重建归档，不装入五人运行链 |
| 新立绘、语音和角色流水线 | 保留任务与版本资料，本轮使用已有资源 |

标准牌桌通过[座位视图](engine/view.ts)显示可见信息。修改技能与存档时继续维护选择权限、实体牌去向和回放一致性。

## 验收入口

```powershell
node tools/ci.mjs code proof
nsh test App.test.tsx --target web
nsh test App.test.tsx --target windows
```

核心流程是：启动、五人选将、人工出牌、AI 响应、技能与响应选择、退出恢复、托管接管、终局清档、再次开局。另核对旧模式存档恢复后新开局仍为五人，以及取消替换、取消选将和失败的首次写入保持原档。

[#109](https://github.com/Hubujiu/OpenSha/pull/109) 的导航等待用于观察返回大厅完成，原提案为 `a68cbc6ff2298af4008450e9cbde39489bcd293d`。不要用重试掩盖实际交互失败。

本轮结果集中在[交付记录](docs/milestones/five-player-local.md)。旧版测试、其他分支的独立回归和归档 tree 校验各有用途，不替代本次应用验证。

## 成果已保存到哪里

Noname 交接 `f0e21832552530b82dedf38b0250eaac10e9ebfe` 的 95 文件完整差异保存在[补丁](docs/archive/noname-mapping-20261228.patch)中，并附[逐文件清单](docs/archive/noname-mapping-20261228.manifest.json)、[原始交接](docs/archive/noname-mapping-20261228.handoff.md)和[原 blob 索引](docs/archive/noname-mapping-20261228.blob-index.json)。

补丁已在临时独立 Git index 中从基线重建，tree 与原提交精确一致。恢复步骤使用另一个 worktree，不覆盖当前产品工作区。原远端分支和历史 PR 也继续保留；方法见[归档说明](docs/archive/README.md)。

迁移交接时完整技能与完整武将正式验收仍为 0，组合运行回归未完成，typed importer 尚未实现。这属于迁移工程的状态，不影响现有五人标准局的单独验收。

## 下一步只补武将

每次选择一个已有候选或一小组共享机制的武将，明确精确版本，复用现有实现与资料。完成实际选将、技能生效与取消、AI 使用、保存恢复和完整终局后，再开放该批角色。

多个角色共享的缺口才提取通用机制，并用真实角色验证；不要重新把覆盖全部接口、制作全部音画或开放更多模式设置成补将前提。更多玩法与全量兼容待另行确定范围。见[开发分工](docs/workstreams.md)和[后续工作索引](docs/archive/deferred-work.md)。
