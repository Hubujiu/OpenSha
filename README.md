# OpenSha · 江山弈

[![OpenSha CI](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml/badge.svg)](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml)

**武将立绘**按 [Studio 制图流程](.agents/skills/opensha-art/references/studio.md)和[孙尚香疾跑定稿](.agents/skills/opensha-art/references/studio-sun.png)制作，统一为平滑低噪点、半写实国风、近 3D 立体感。[逐将任务](https://github.com/Hubujiu/OpenSha/blob/collab/hero-portraits/docs/tasks/hero-portraits.md)按[武将图鉴](https://wiki.biligame.com/msgs/武将图鉴)打开对应版本原画逐图对照，缺图先待核。旧水墨人物方案已停用。下图仅示意纸牌布局和状态分层。

![第五稿中的身份、体力与装备分层](.agents/skills/opensha-art/references/layout/status.webp)

**试玩**用 `nsh run App.tsx`。**审查纸牌样板**用 `nsh run Paper.tsx`。两者完全本地运行，样板不读取或改写对局存档。第五稿覆盖一张纸牌基座、一种雷杀牌面和夏侯惇立绘。原型中的其他美术仍待逐张审查。

[项目交接与验证清单](HANDOFF.md) · [开发分工](docs/workstreams.md) · [人物与纸牌技能](.agents/skills/opensha-art/SKILL.md) · [美术与制版](docs/art.md) · [本地验证及 PR 流程](docs/ci.md) · [授权与署名](ASSETS.md)

本地牌桌提供 6 种身份局配置和 30 种竞技玩法，使用 NSH 展示牌桌，使用 Lean 4 描述和验证规则。[技能实验](docs/extra-skills.md)使用 93 名角色的独立无界面阵容，界面保留原有 25 名角色。游戏不需要登录、连接服务器或安装 Lean。验证源码和重新生成规则时需要开发工具。

## 通用规则引擎

[接口、优先级和证明边界](docs/rule-engine.md) · [技能包](content/muster.rules.json) · [自定义牌桌](content/duel.table.json)

微内核负责提交和恢复，事件总线调度同一时机的候选规则，修改器只做纯查询。技能和卡牌通过本地 JSON 加载。原来的可执行触发器回调已移除。

```powershell
node tools/verify.mjs
node tools/content.mjs run
node tools/content.mjs table
```

## 从哪里看证明

- [任意输入下的安全性](formal/OpenSha/Run.lean) 包含 `Kernel.safe_run` 和 `Kernel.stream_safety`。
- [结束出牌与弃牌上界](formal/OpenSha/EndPlay.lean) 证明同一回合无法重新打开出牌窗口，并给出包含「克己」选择的操作步数上界。
- [终局与击杀奖惩](formal/OpenSha/Death.lean) 证明决定胜负的死亡之后不能再推进调度，并检查奖惩区间的实际移牌。
- [任意回放前缀的保证](formal/OpenSha/Safety.lean) 给出 `Guarantees` 和 `Kernel.game_safety`。
- [形式化验证说明](formal/README.md) 列出假设、已证结论、适用边界和复验方法。
- [实测记录](docs/verification.md) 将数学证明、跨语言检查、对局模拟和界面测试分别列出。

从通过开局检查的状态出发，每次提交先验证操作与候选局面。接受则进入新局面，拒绝则保留上一局面。Lean 证明这条路径在任意有限步之后都满足声明的不变量。每局是否必然结束、全部武将技能与特定版本的逐条等价、宿主实现和图形界面的正确性都不在这一结论内。

## 直接运行

在本目录执行以下命令。本次使用 NSH 0.9.0。

```powershell
nsh run
```

点击「启动游戏」，选择人数和武将。玩家固定在自己的视角，其余座位由本机策略控制。选手牌后按可用目标确认，灵活用法会弹出选择。菜单可查看记录、托管、接管和返回。正式发牌之后，应用将种子和操作序列写入本机存储。下次启动可继续，整局结束会清除该存档。

支持四、五、六、七、八人及八人双内奸。当前采用身份局规则模型。包含 25 名标准武将、162 张实体牌、六阶段、逐目标结算、救援、判定、反制、连环、装备和身份奖惩。选将时主公先选，其他座位的暗选在本机顺序收集，发牌后统一展示。武将池每座三名，候选之间不重复。牌表包含木牛流马，因而在手册列出的四种普通装备槽之外提供宝物槽。详见[牌堆资料](https://gltjk.com/sanguosha/rules/info/role.html)。

## 验证与开发

```powershell
nsh check
nsh test
node tools/verify.mjs
node tools/verify.mjs --save formal/examples/last-wine.json
```

验证脚本使用 Node.js 24 的 TypeScript 支持，无需安装 npm 包。Lean 版本由 [lean-toolchain](formal/lean-toolchain) 固定。Windows 工作区若有 `.nsh/lean-4.19.0-windows/bin`，脚本优先在本进程内使用它。其他环境可使用已安装的 Lean 4.19.0 和 Lake。获取工具链可参考 [Lean 安装说明](https://lean-lang.org/install/)。

修改生成规则后运行 `node tools/verify.mjs --generate`，检查差异，再运行默认校验。请将生成的 [engine/generated.ts](engine/generated.ts) 和对应的 Lean 变更一起保存。普通校验会拒绝过期的生成文件。

### 在代码里提交一步

```ts
import { newMatch, legalActions, trySubmit, encode } from "./engine/index.ts";
import { identity } from "./standard/identity.ts";

const initial = newMatch(identity(5), 393);
const choice = legalActions(initial.state)[0];
const result = trySubmit(initial, choice);
if (result.accepted) {
  const save = encode(result.match);
  // save 是可写入本机存储的 JSON 文本
} else {
  // result.match 与 initial 为同一个对象
  console.error(result.reason);
}
```

`legalActions` 产生带座位和版本号的操作。只通过 `trySubmit`、`submit` 或 `act` 改变对局。`trySubmit` 返回接受或拒绝结果，另外两个入口在错误时抛异常。界面和策略使用 [perspective](engine/view.ts)，完整局面及 Lean 回放含有牌堆和隐藏身份，不能当作公开日志。

### 分层

| 目录 | 用途 |
| --- | --- |
| [formal](formal) | 状态规范、命令判定、调度器、各类证明、生成器和原生复核工具 |
| [standard](standard) | 组装身份模式和卡牌效果，读取生成的牌面与武将数据 |
| [engine](engine) | 执行效果栈、生成候选状态、验证变更并提交 |
| [ui](ui) 与 [App.tsx](App.tsx) | NSH 启动界面、选将、牌桌、决策窗口和存档控制 |
| [tests](tests) 与 [App.test.tsx](App.test.tsx) | 定向规则测试和原生、Web 界面测试 |
| [tools](tools) | 代码生成检查、存档复验与批量对局 |

### 打包和平台测试

```powershell
nsh build --release
nsh test App.test.tsx --target windows
nsh test App.test.tsx --target web
nsh package --target windows --out ../dist/windows
nsh package --target web --out ../dist/web
```

Windows 便携版需保留可执行文件旁边的 `nsh` 目录。Web 产物使用本地静态 HTTP 服务加载。当前验证环境为 Windows 和 Web，窄屏测试仅覆盖布局与交互。Android、iOS、macOS 和 Linux 的原生构建仍需各自工具链验证。

## 项目状态

当前为本地开发原型，正式分发标识尚未确定。代码、构建脚本及 Lean 源码的现行项目许可为 [GNU General Public License v3.0 only（GPL-3.0-only）](LICENSE)。此前已按 MIT 发布的材料仍可按原 [MIT 许可及版权声明](LICENSES/MIT.txt) 使用，其既有授权不因本次变更而撤回。原创美术与音效保留 [CC BY 4.0](LICENSES/CC-BY-4.0.txt)。分发要求、第三方素材与署名示例见 [ASSETS.md](ASSETS.md)。所有更新通过分支和 Pull Request 合入 `main`。
