# OpenSha / Noname 技能迁移交接（2026-12-28）

此分支是交接候选，不是已经合并的产品版本。用户决定接手，自动开发暂停。以 main `b4d4f4d220772b09362a5d91a15752358bebba99` / tree `625874c3a23bdf984891e8ad59e27e9ff52ce360`（#180 工具合批已合并）为基线，保留独立实际通过的工具源码及证据，不改游戏 UI，不接入旧手写54/排位30候选，不部署。固定上游 [libnoname/noname](https://github.com/libnoname/noname/tree/8bacf20aa4be118c50b573678a53b12bf7e34280) commit `8bacf20aa4be118c50b573678a53b12bf7e34280` / tree `295b698d6407be077fbb1d3b25c6d5237e4f1490`。OpenSha 已采用 GPL-3.0；代码许可证不等于美术/声音分发许可。

**当前新 canonical 全技能/整将正式验收：0 / 0。** 2589 个 canonical 角色（26 包），2333 默认静态身份候选、225 可选包候选；身份运行资格仍须验证，排位 unknown；6223 非核心顶层、3644 嵌套、69 core =9936 定义，297515 AST occurrence、3193 callable paths（不是独立语义 API 数）。23 顶层+7 嵌套 syntax IR 不等于可执行。11,120 精确选定 call shape，185 根中 162 有 printed role、161 有 eligible identity printed role；仅 nhguizhu 无其他依赖但没有任何 printed 角色，不能计为可玩。19 bounded read 域有真实组合测试，未全覆盖。当前 one-click **静态清点** 可重现；一键自动导入全部技能尚未实施、尚未运行通过。生产 gate 继续 HOLD。

## 已保存独立已绿映射组件

| PR | exact head 前缀（完整见索引） | 可核实际运行 |
|---|---|---|
| [#177](https://github.com/Hubujiu/OpenSha/pull/177) | `1885ea47329f` | PR 内独立测试记录 |
| [#203](https://github.com/Hubujiu/OpenSha/pull/203) | `bbf32784474b` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52223733582/job/161495410344) |
| [#205](https://github.com/Hubujiu/OpenSha/pull/205) | `7ca65a04ab09` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52225157238/job/161499969165) |
| [#206](https://github.com/Hubujiu/OpenSha/pull/206) | `a082972ad6b3` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52224736257/job/161498609649) |
| [#207](https://github.com/Hubujiu/OpenSha/pull/207) | `641798cc5b6f` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52224681933/job/161498442120) |
| [#208](https://github.com/Hubujiu/OpenSha/pull/208) | `2cf0c29c9f62` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52223191242/job/161493679975) / [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52224267071) / [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52224965936/job/161499349351) |
| [#211](https://github.com/Hubujiu/OpenSha/pull/211) | `2957cf875d2d` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52226480533/job/161504159661) |
| [#212](https://github.com/Hubujiu/OpenSha/pull/212) | `e3aa94dee5f0` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52226288976/job/161503564919) |
| [#214](https://github.com/Hubujiu/OpenSha/pull/214) | `f252ddc5bf3b` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52227064720/job/161506038189) |
| [#215](https://github.com/Hubujiu/OpenSha/pull/215) | `b7e8763a52c7` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52226873359/job/161505429607) / [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52227191870/job/161506441843) |
| [#216](https://github.com/Hubujiu/OpenSha/pull/216) | `5ecd35a27569` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52227824657/job/161508450706) |
| [#217](https://github.com/Hubujiu/OpenSha/pull/217) | `ad158d62d5d3` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52227989565/job/161508993734) |
| [#219](https://github.com/Hubujiu/OpenSha/pull/219) | `b4e6cfdd6266` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52228526682/job/161510702910) |
| [#220](https://github.com/Hubujiu/OpenSha/pull/220) | `43acd4aca2d5` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52228711043/job/161511307145) |
| [#221](https://github.com/Hubujiu/OpenSha/pull/221) | `a37c057c0975` | [CI](https://github.com/Hubujiu/OpenSha/actions/runs/52229477257/job/161513759482) |

#221 还包含 #204/#209/#213/#218 精确 adapter；#219 包含 #210 的严格覆盖门禁；#216/#217 分别保留 #212/#214 同字节。#215 的实际 native portable nhguizhu 三局 +222 Lean journal observation 及8变体拒绝是共用机制边界，不是完整原版 scheduler 或 identity proof。#220 真原源码 reshengxi 18案例356history/101 trigger，仅 sourceDamage/current-turn 原版过滤、计数和 draw2；native 对应 WIP 未绿。独立 PR scope 的实际 green 不等于合并后的完整回归。此组合交接没有重新跑昂贵 CI，Git 文件并集（全为新增、重复 10 路径完全相同、冲突0）在 `docs/tasks/noname/Handoff-Blob-Index.json` 可核；所有原始候选留远端。

## 本机开始（建议 Linux/WSL，Node 24.22.3，Lean 4.19）

```sh
git fetch origin
git switch -c my/noname-import origin/handoff/noname-mapping-20261228
node --version
mkdir -p /tmp/opensha-handoff
node tools/noname-source/hydrate.mjs /tmp/opensha-handoff/cache all > /tmp/opensha-handoff/source-receipt.json
repo=$(node -p 'require(process.argv[1]).repo' /tmp/opensha-handoff/source-receipt.json)
src=$(node -p 'require(process.argv[1]).source' /tmp/opensha-handoff/source-receipt.json)
npm ci --prefix tools/noname-registry --ignore-scripts --no-audit --no-fund
npm ci --prefix tools/noname-ir --ignore-scripts --no-audit --no-fund
GIT_NO_LAZY_FETCH=1 node tools/noname-registry/import.mjs "$repo" "$src" /tmp/opensha-handoff/registry.json
GIT_NO_LAZY_FETCH=1 node tools/noname-registry/closure.mjs "$repo" "$src" /tmp/opensha-handoff/closure.json
node tools/noname-ir/cli.mjs --source-root "$src" --include-nodes --emit-ir > /tmp/opensha-handoff/corpus.private.json
```

仅获取白名单源码 blob，不下载媒体。切勿提交私有完整 corpus/上游音画、游戏私密状态。源缓存 232 path/217 blob，已真实重复使用；registry SHA256 050fcff9694a101857607bb57584b234e1996a1fa40d2c4a154c256dc169ca41, closure db669155c88bff5a63a69fdf521e46f9f9288dfcc122d9e96bfdf7618885d0ee。静态源 IR 不要直接作为生产运行权限。

复用已生成真实 artifacts（登录自有 GitHub gh CLI，用具体 run/name，校验 SHA）：

```sh
gh run download 52229638987 --repo Hubujiu/OpenSha --name noname-verified-registry-closure --dir /tmp/opensha-handoff/registry-artifact
gh run download 52223191242 --repo Hubujiu/OpenSha --name noname-interface-matrix --dir /tmp/opensha-handoff/matrix
gh run download 52224965936 --repo Hubujiu/OpenSha --name noname-narrow-call-shapes --dir /tmp/opensha-handoff/shapes
```

若 artifact 过期，按 #208 的两份 receipt 与工具在固定 source cache 中重建，不用未钉住的新 HEAD。入口文档 `tools/noname-registry/README.md`、`tools/noname-ir/README.md`、`tools/noname-api-coverage/README.md` 和 `PRINTED-SHAPE.md`（生产门禁 require-complete exit2 是正确结果）；原始 source/shape receipt 已在独立 PR 记录。读能力路由 `tools/noname-native/read-capabilities.json` 与 `read-router.md`，实际统一只读 API 19 域。验证原工程全量：先按项目 CI 安装固定 NSH/Lean，再运行 `node tools/ci.mjs code proof`。接口/工具完整组合回归尚待执行。

## 未完成的工作（原分支均保留；不要盲 merge）

- [#222 sourceDamage native guard](https://github.com/Hubujiu/OpenSha/pull/222)，`dot/noname-native-source-damage-guard` exact `02825d36e1a85ab57c57c5b686ecb6a12670a147`，tree `301bf661c1de42d2b93beb9fa0bb993b6785a26c`。专项 [52230053395](https://github.com/Hubujiu/OpenSha/actions/runs/52230053395/job/161515584209) 实际失败 `tools/noname-source-damage/kernel.mjs:68 assert(end)`；当前菜单不存在 end，先核 pending 选择授权动作，不将其当成已定位产品 guard。Node24.22.3 `node tools/noname-source-damage/kernel.mjs`，Lean4.19 `node tools/verify.mjs`；标准52230053337 已发、截止状态未确认。
- [通用可选一次 activation](https://github.com/Hubujiu/OpenSha/tree/7d8346e956934663da916bcdc0925942fcbead7d) `coord/noname-native-activation` head `7d8346e956934663da916bcdc0925942fcbead7d` tree `c45068d434ce618b312713e2cd73c6970fc0a05e`。实际 [host 52229617651](https://github.com/Hubujiu/OpenSha/actions/runs/52229617651/job/161514207139) 82步/12stage/346 observations/86frames 绿，Lean 尚未编；[audit WIP](https://github.com/Hubujiu/OpenSha/tree/435cf9fbd62476518199c1012ccac4ef37bdf08d) `coord/noname-native-activation-audit` exact `435cf9fbd62476518199c1012ccac4ef37bdf08d`，52230043450 失败于 scoped checkout 缺 engine/tsconfig.json，须正确完整 checkout、lake build、generator compare、activation-audit+mutants。 [旧兼容](https://github.com/Hubujiu/OpenSha/tree/e61f48dc777426791adc5deaf04681396d0f93f7) exact `e61f48dc777426791adc5deaf04681396d0f93f7`， [52230170466](https://github.com/Hubujiu/OpenSha/actions/runs/52230170466/job/161515936108) 一真17步旧 fixture save/trace hash 逐字同，并非全回归。
- [角色依赖优先排序与 typed importer WIP](https://github.com/Hubujiu/OpenSha/tree/c55480f6f87068e05d10eb3e8d2158e141e3ab2c) `coord/noname-eligible-closure-rank` exact `c55480f6f87068e05d10eb3e8d2158e141e3ab2c` tree `305cf72dbe1900c5f9668425fb741aa4395d48e6`；`docs/tasks/noname/Noname-Eligible-Closure-Rank-Receipt.json`、`Noname-Typed-Importer-Handoff.md`。get.type 必须第三参 false（旧误配第二参），此最小纠正尚未复验；旧 rank [52229638987](https://github.com/Hubujiu/OpenSha/actions/runs/52229638987/job/161514274384) artifact18022639830 真实绿，metadata artifact18023023024，wn_chengyi 仍有 viewAs 虚拟决斗/Infinity target 未覆盖，不算近完成。typed importer 目前仅 schema/机制交接，未实施/运行。

下一目标：先完善通用 API contract（source 精确 callshape、receiver/context 证明、源行为/原生/Lean 证据绑定、状态与事件顺序 composition、所有传递依赖），未知动态/任意状态写/歧义必须 HOLD。然后用同一套可复用契约和 source compiler 一次性导入符合条件技能；不逐武将重复手写或降低媒体/整局验收。不要按显示名合并版本，身份/排位分别真实核验。

## 独立媒体及原版运行参考

声音路由/本地授权和播放门禁 [#167](https://github.com/Hubujiu/OpenSha/pull/167)、[#175](https://github.com/Hubujiu/OpenSha/pull/175) 已在 main 工具合批；真实武将播放、物理扬声器、每语音、发布许可均未完成。立绘 [#179](https://github.com/Hubujiu/OpenSha/pull/179)、[#181](https://github.com/Hubujiu/OpenSha/pull/181)、[#184](https://github.com/Hubujiu/OpenSha/pull/184) 独立参考，静态原图路径/几何不替代真人逐版独立视觉验收。原版 scheduler/observer 与 replay 边界 [#178](https://github.com/Hubujiu/OpenSha/pull/178)、[#183](https://github.com/Hubujiu/OpenSha/pull/183)、[#185](https://github.com/Hubujiu/OpenSha/pull/185)；严格全局 source App admission [#202](https://github.com/Hubujiu/OpenSha/pull/202) 133/133 测试但 production exit2，10轮原版 App 实验分阶段真实失败，终局观察非严格重放；不接入原版 JS 任意执行，不把局尾当完整证明。五人/历史排位/当前排位、完整状态及原生守恒/formal、音画均仍需真实证据。旧手写身份54/历史排位30程序候选不是新 Noname canonical 进度。
