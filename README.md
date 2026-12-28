# OpenSha · 江山弈

[![OpenSha CI](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml/badge.svg)](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml)

**本地五人身份局 MVP：你控制一席，另外四席由本机 AI 控制。** 同一产品入口已经接入 **25 个基础武将版本＋54 个扩展版本，共 79 个选择项**，使用 162 张实体牌。支持选将、出牌、技能与响应选择、托管接管、本机存档、冷启动恢复和终局结算。

当前开发围绕这个可玩闭环。Noname 迁移方向已取消，相关工具、实验和工作流已从当前源码树移除。已有独立武将规则、微内核、AI 和 Lean 校验继续保留。

[项目完整现状](docs/mvp-status.md) · [79 个武将版本与接入边界](docs/mvp-heroes.md) · [当前决策](docs/consolidation/decisions.md) · [项目交接](HANDOFF.md) · [历史恢复](docs/consolidation/README.md)

## 先玩起来

### 下载开发试玩构建

打开 [OpenSha CI](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml)，选择本次清理后通过的构建，在 Artifacts 下载对应产物。每包的 `build.json` 记录准确提交、文件树、武将数量和构建运行链接，以该清单确认版本。

| 产物 | 用途 |
| --- | --- |
| `opensha-five-player-windows` | Windows 便携目录；完整解压后运行 `OpenSha.exe`，保留程序旁的 `nsh` 目录 |
| `opensha-five-player-web` | Web 静态目录；解压后通过本地静态 HTTP 服务打开 |
| `opensha-five-player-source` | 与该次构建对应的完整源码 ZIP、许可和构建信息 |

Windows 已打包程序无需安装 Node、NSH 或 Lean。Web 可在解压目录运行 `python -m http.server 8080`，然后访问 `http://localhost:8080`；直接双击 HTML 不属于支持的启动方式。

Actions 产物需要登录 GitHub 下载，保留 14 天；有仓库权限时可手动重建。这是开发试玩交付，没有新增正式 GitHub Release，内置旧版本号仍沿用项目配置。

### 从源码运行

安装项目固定的 **NSH 0.9.0**，在仓库根目录执行：

```powershell
nsh run App.tsx
```

水墨启动页进入宴席大厅后，可以使用基础随机选将，或直接选择已接入的 79 个精确版本。**随机选将使用基础 25 将；选择扩展版本时，真人使用该版本，其余四席使用基础武将 AI。** 当前没有开放多个扩展版本同局混搭。

选中手牌、选择合法目标并确认；需要转换牌、支付或响应时按当前窗口操作。牌桌提供记录、托管、接管和返回大厅。发牌后保存种子与操作序列，下次启动可继续。新局首次保存成功才会替换旧档，取消选将保留旧档，终局后清除当前对局存档。

## 已确定的 MVP 范围

| 项目 | 当前采用 |
| --- | --- |
| 模式 | 五人身份局：1 主公、1 忠臣、2 反贼、1 内奸 |
| 玩家 | 1 真人＋4 本机 AI，支持托管和接管 |
| 武将 | 已完成并接入的 79 个精确版本，继续共用一个产品入口 |
| 卡牌与规则 | 162 张实体牌；六阶段、逐目标结算、救援、判定、反制、连环、装备和身份奖惩 |
| UI | 当前主线水墨启动页、宴席大厅和第五稿纸牌牌桌，作为唯一产品基线 |
| 连续游玩 | 本机存档、冷启动恢复、终局结算和再开一局 |
| 交付 | 同一源码树生成 Windows 便携目录、Web 静态目录和源码包 |

79 是精确版本数量，不是独立历史人物数。额外历史武将模型按完成情况逐批接入，不能仅把文件放进名单就视为完成。联网匹配、远程对战、多扩展混搭和其他模式没有作为当前产品入口开放。

## 美术与声音的实际状态

当前对局保留已有基础人物资源和纸牌组件。图鉴另可查看 **21 张 Studio 重绘评审稿＋4 张 B01 原创候审稿**，它们保留精确版别、来源与原审核状态，尚未整体替换对局立绘。人物后续制作继续采用仓库现行的孙尚香疾跑定稿规范。

普通音效、装备报牌和既有配乐已接入。4 个扩展版本的 **34 条原创试音**仍待听审，未作为已批准武将语音启用。素材记录见 [ASSETS.md](ASSETS.md)；缺失原图的选稿记录不能当作已交付图片。

## 开发与验证

统一原子能力、技能 DSL 和形式化对应的实现范围见 [P0–P8 状态](docs/unified/README.md)。
其中明确区分已运行的能力、旧原生技能迁移缺口、有限模型/差分证据与全量材料库状态。

开发验证使用 Node.js 24、NSH 0.9.0 和 Lean 4.19.0，安装说明见 [docs/ci.md](docs/ci.md)。

```powershell
node tools/ci.mjs code proof art
nsh test App.test.tsx --target web
nsh test App.test.tsx --target windows
```

CI 检查类型、规则回归、本地技能覆盖、声音、Lean、素材与分支历史，再执行 Windows/Web 基础局及指定扩展武将的实际流程，并生成试玩包。合并通过必需的 `OpenSha CI`，不绕过检查。

修改规则时保持 [Lean 源码](formal/)与[生成规则](engine/generated.ts)一致；需要再生成时运行 `node tools/verify.mjs --generate`，检查差异后验证。UI 和 AI 使用[座位视图](engine/view.ts)，完整状态用于引擎与独立回放检查。

| 目录 | 用途 |
| --- | --- |
| [App.tsx](App.tsx)、[ui](ui/) | 产品入口、选将、牌桌、选择窗口与存档控制 |
| [standard](standard/)、[engine](engine/) | 武将目录、卡牌与身份规则、AI、命令校验和状态推进 |
| [formal](formal/) | 规则规范、证明、生成器及独立回放检查器 |
| [tests](tests/) | 规则、公开视图、保存恢复与武将回归 |
| [docs/consolidation](docs/consolidation/) | 历史提交索引、恢复位置和当前决策 |

## 许可

项目代码、构建脚本和 Lean 源码继续采用 [GPL-3.0-only](LICENSE)。此前以 MIT 发布的材料保留 [MIT 许可](LICENSES/MIT.txt)。原创美术和音效的许可见 [CC BY 4.0](LICENSES/CC-BY-4.0.txt)与 [ASSETS.md](ASSETS.md)，第三方素材按各自记录处理。删除一个研发方向不改变项目现行许可和素材署名。
