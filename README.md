# OpenSha · 江山弈

[![OpenSha CI](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml/badge.svg)](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml)

**五人身份局的本地开发试玩构建：你控制一席，另外四席由本机 AI 控制。** 已整合 **25 个基础武将版本＋54 个扩展版本，共 79 个选择项**，使用 162 张实体牌。保留选将、出牌、技能与响应选择、托管接管、本机存档和终局结算。大厅新局固定为五人身份局；扩展武将局由真人选择一名扩展武将，另外四席使用基础武将 AI。

[成果整合与验证](docs/milestones/completed-work-integration.md) · [单主线与历史恢复](docs/consolidation/README.md) · [前一轮五人基线](docs/milestones/five-player-local.md) · [项目交接](HANDOFF.md) · [后续开发范围](docs/workstreams.md) · [既有成果归档](docs/archive/README.md)

## 先玩起来

### 下载开发试玩构建

本次成果已经通过 [PR #225](https://github.com/Hubujiu/OpenSha/pull/225) 合入 main。下载同一条[成功 CI](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468)生成的整合版：

| 产物 | 用途 |
| --- | --- |
| [opensha-five-player-windows](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468/artifacts/18032210422) | Windows 便携目录；完整解压后运行 `OpenSha.exe`，保留程序旁的 `nsh` 目录 |
| [opensha-five-player-web](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468/artifacts/18032355169) | Web 静态目录；解压后用本地静态 HTTP 服务加载 |
| [opensha-five-player-source](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468/artifacts/18030738942) | 与该次构建对应的完整源码、许可和构建信息 |

本次 CI 的 1045 项 headless 回归全部通过，Lean 与正反回放、素材检查，以及 Windows/Web 的基础局和指定扩展局四项实际完整对局均通过。具体提交与实测范围见[整合交付记录](docs/milestones/completed-work-integration.md)及包内构建清单。前一轮 PR #223 的下载包只有 25 个基础武将，不包含本轮扩展和新界面。下载 Actions Artifacts 需要登录 GitHub；产物保留 14 天，有仓库权限时可手动重新构建。源码与整合成果保留在 main。这是开发试玩构建，未创建 GitHub Release。

运行已打包游戏无需 Lean、Noname 源码或游戏账号。Web 目录通过 HTTP 服务打开，例如在解压目录运行 `python -m http.server 8080`，再访问 `http://localhost:8080`。

### 从源码运行

安装项目固定的 **NSH 0.9.0**，在仓库根目录执行：

```powershell
nsh run App.tsx
```

新版水墨启动页进入大厅后，可以开始基础随机选将，也可以直接选择已整合的武将版本。选择扩展版本时，其余四席使用基础武将 AI；当前没有开放多个扩展版本同局混搭。选中手牌，再选可用目标并确认；需要转换牌、支付或响应时按当前窗口操作。牌桌提供记录、托管、接管和返回大厅。

发牌后自动保存种子与操作序列，下次启动可继续。新局首次保存成功才会替换旧档，取消选将保留旧档，终局结束后清除当前对局存档。

## 当前范围

| 项目 | 当前范围 |
| --- | --- |
| 模式 | 五人身份局，1 名主公、1 名忠臣、2 名反贼、1 名内奸 |
| 操作 | 1 名本地玩家与 4 名本机 AI，支持托管与接管 |
| 内容 | 25 个基础版本＋54 个扩展版本，共 79 个选择项；162 张实体牌 |
| 规则 | 六阶段、逐目标结算、救援、判定、反制、连环、装备和身份奖惩 |
| 连续游玩 | 本机存档、冷启动恢复、终局结算与再开一局 |
| 资源 | 新水墨启动页、真实牌桌第五稿组件；立绘图鉴可看 21 张重绘稿和 4 张 B01 原创稿；保留已有声音与 34 条原创试音文件 |
| 本轮交付目标 | Windows 便携目录与 Web 静态目录；实测状态见交付记录 |

现有 54 个扩展版本使用已经实现的规则、共享机制、AI、回放和 Lean 校验，已经接到实际选将与恢复链。版本项不是不同历史人物的计数。此前的其他模式、93 将无界面实验和 Noname 迁移工具继续保留为开发成果。新局入口已收敛到上述范围，旧档解析保留兼容路径。没有联网匹配或远程对战。

**本地五人局可玩与全部 Noname 技能等价是两个不同的验收结论。** 当前没有宣称完成 Noname 全武将自动导入。后续在这一统一基线上修复游玩问题、补充武将与素材。新扩展需验证实际选将、技能结算、存档和终局；多个扩展版本混搭需要单独完成组合验证。

## 开发与验证

开发验证使用 Node.js 24、NSH 0.9.0 和 Lean 4.19.0，安装和变更检查见 [docs/ci.md](docs/ci.md)。

```powershell
node tools/ci.mjs code proof
nsh test App.test.tsx --target web
nsh test App.test.tsx --target windows
```

源码可按固定工具链打包：

```powershell
nsh build --release
nsh package --target windows --out ../dist/windows
nsh package --target web --out ../dist/web
```

CI 使用同一已提交源码树生成试玩包与源码包。最新验证结果集中在[整合交付记录](docs/milestones/completed-work-integration.md)。历史测试数、独立实验通过或打包成功都不能替代本轮实际交互验证。

修改规则时保持 [Lean 源码](formal/) 与[生成规则](engine/generated.ts)一致。需要再生成时运行 `node tools/verify.mjs --generate`，检查差异后执行常规验证。UI 和 AI 使用[座位视图](engine/view.ts)，完整状态与 Lean 回放供本地检查。

## 从哪里继续开发

| 目录 | 用途 |
| --- | --- |
| [App.tsx](App.tsx)、[ui](ui/) | 五人局入口、选将、牌桌、选择窗口与存档控制 |
| [standard](standard/)、[engine](engine/) | 基础与扩展武将目录、身份规则、卡牌效果、命令校验与提交 |
| [formal](formal/) | 规则规范、证明、生成器及独立回放检查器 |
| [tests](tests/)、[App.test.tsx](App.test.tsx) | 规则回归与应用交互测试 |
| [docs/archive](docs/archive/) | 完整可重建补丁、原始迁移交接和后续工作索引 |

引擎边界见[规则引擎说明](docs/rule-engine.md)，证明适用范围见 [formal/README.md](formal/README.md)。已有美术流程和制作资料见[美术说明](docs/art.md)、[Studio 流程](.agents/skills/opensha-art/references/studio.md)及[素材清单](ASSETS.md)。

## 许可

项目代码、构建脚本及 Lean 源码采用 [GPL-3.0-only](LICENSE)。此前以 MIT 发布的材料保留原 [MIT 许可](LICENSES/MIT.txt)。已登记原创美术与音效的许可见 [CC BY 4.0](LICENSES/CC-BY-4.0.txt)和 [ASSETS.md](ASSETS.md)，第三方素材按各自记录处理。试玩源码包保留这些许可与署名文件。
