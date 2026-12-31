# 五人本地试玩：交付与验证

> 以下为当时的里程碑记录。当前可玩版本和规则范围见[准入表](../roster.md)与[五人局现状](../mvp-status.md)。

> 这是 PR #223/#224 的 25 将基础版历史交付记录。当前 79 个版本、统一界面与清理后的交付范围见[本地 MVP 状态](../mvp-status.md)，当时的扩展接入见[成果整合记录](completed-work-integration.md)。

## 范围

当时交付五人本地身份局：1 名玩家、4 名本机 AI、25 名现有武将、162 张实体牌。新局固定五人，保留选将、操作、响应、托管接管、存档与终局。这里记录当时范围，不作为今天的任务清单。

开发基线：`b4d4f4d220772b09362a5d91a15752358bebba99`。这是开发试玩构建，不创建 GitHub Release，不修改 `nsh.json` 版本号。

## 本轮验证

五人版代码已通过 [PR #223](https://github.com/Hubujiu/OpenSha/pull/223) 合入 `main`，合入提交为 [`5e1ed9b68619102973cbcb2cdf178d0883867b13`](https://github.com/Hubujiu/OpenSha/commit/5e1ed9b68619102973cbcb2cdf178d0883867b13)。[最终整合 CI](https://github.com/Hubujiu/OpenSha/actions/runs/52238087054) 全部通过并生成三个可下载产物。本记录随后只补充文档，不改变运行代码。

| 项目 | 实际结果 | 证据 |
| --- | --- | --- |
| 五人版代码合入 | 已完成 | PR #223，`5e1ed9b68619102973cbcb2cdf178d0883867b13` |
| 本地代码检查 | 通过 | `node tools/ci.mjs code`：类型检查通过；594/594 NSH 测试，27.6 秒；音频校验与 CLI 测试通过；总计 32.8 秒 |
| 五人完整应用用例 | 通过 | 空存档开局、真人打出杀、冷恢复、AI 托管至第 201 次操作终局、清档、返回大厅 |
| Web 五人完整应用用例 | 真实浏览器通过 | Chrome for Testing 159.0.8154.112；使用 `nsh test App.test.tsx --target web` 指定实际浏览器并筛选 `a five-player game completes`，1/1 通过，29.5 秒；这是整局专项，不是全套 Web 用例 |
| CI 代码 / 规则 / 美术 | 全部通过 | 594/594 测试；`code` 36.1 秒，`proof` 136.1 秒，`art` 1.3 秒；源树无生成差异 |
| CI Windows 原生整局 | 1/1 通过 | 25.4 秒，NSH Windows 开发宿主实际界面 |
| CI Web 整局 | 1/1 通过 | 28.9 秒，实际浏览器宿主 |
| Windows 试玩目录 | 构建和上传完成 | 固定 NSH 0.9.0 预编译运行时；便携目录 artifact 22,977,387 字节 |
| Web 试玩目录 | 构建、上传和本地包操作通过 | artifact 15,865,652 字节；直接服务本地打包目录，完成启动、选将、五席牌桌、真人结束出牌、保存并返回 |
| 对应源码目录 | 已生成并上传 | artifact 85,619,845 字节，包含完整源码 ZIP、许可和构建信息 |

CI 的功能分支头为 `b4e267ab9ac09ecb8ee15a4fa507dc92c3aa8024`，实际 checkout 为 GitHub 生成的合并结果 `ec9b056474b37800b4d8ad5ee5661def27babac5`。它与实际合入 main 的文件树一致：`89ccbb5ea9c22d294a44a3eb99ce2201c76bdf1e`。三个产物的 `build.json` 记录这个受验证的提交与 tree，不将后来只更新文档的提交冒充产物来源。

本地成品 Web 操作验证的页面脚本错误、Console warning/error、请求失败、HTTP 错误均为 0；真人动作使存档从第 20 条增加到第 21 条并推进到下一席。临时服务已关闭。Windows 原生整局测试针对开发宿主，Windows 便携目录完成构建检查，未将二者混称为最终 EXE 的直接自动操作。

旧档兼容与替换保护已覆盖旧模式恢复后新局固定五人、取消选将、不可读旧档及保存失败。历史归档验证只保证当时成果保存完整；当前范围见[本地 MVP 状态](../mvp-status.md)。

## 产物

| 产物 | 下载 |
| --- | --- |
| Windows 便携目录 | [opensha-five-player-windows](https://github.com/Hubujiu/OpenSha/actions/runs/52238087054/artifacts/18027151641) |
| Web 静态目录 | [opensha-five-player-web](https://github.com/Hubujiu/OpenSha/actions/runs/52238087054/artifacts/18028050572) |
| 完整对应源码 | [opensha-five-player-source](https://github.com/Hubujiu/OpenSha/actions/runs/52238087054/artifacts/18027755520) |
| CI 检查与测试报告 | [opensha-review](https://github.com/Hubujiu/OpenSha/actions/runs/52238087054/artifacts/18026577781) |

Windows 完整解压后运行 `OpenSha.exe`，保留旁边的 `nsh` 目录；Web 静态目录通过 HTTP 加载。试玩产物保留 14 天，检查报告保留 7 天；过期后可手动运行工作流重新生成。源码与归档长期保留在 main。

首次构建在所有游戏检查通过后停留于 Windows 打包，随后由固定预编译运行时的提交替代。最终构建使用 NSH 官方支持的 `NSH_RUNTIME` 路径，不再依赖机器上的 Cargo 自动生成框架 runner；正常链接、打包、安装器生成和全部检查均保留。最终 CI 为上述成功运行，不以被取消的旧运行作为交付结果。

## 后续状态

已有扩展后来累计接入 54 个精确版本，当前产品总数为 79。之后取消的研发路线及其专用归档文件已从当前树移除，原始提交由[历史索引](../consolidation/README.md)保全。当前开发顺序以[最新开发范围](../workstreams.md)为准。
