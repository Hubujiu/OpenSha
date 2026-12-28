# Noname 静态工具统一入口

本次从交接提交 `f0e21832552530b82dedf38b0250eaac10e9ebfe` 取回源码缓存、接口矩阵、精确调用形状、触发元数据和静态覆盖检查工具。27 个原文件保持原始字节，包括来源锁和历史回执。它们可以在同一份固定源码上运行，不改变产品武将列表或游戏规则。

固定上游为 `libnoname/noname` 的 `8bacf20aa4be118c50b573678a53b12bf7e34280`，tree 为 `295b698d6407be077fbb1d3b25c6d5237e4f1490`。静态形状通过只表示可以进一步研究；输出中的 `HOLD`、`admitted: false` 和 `productionEligible: false` 保留原义。

## 运行条件

- Node 24、Git、Python 3。
- 两个已有 npm 锁文件都固定 `acorn` 8.15.0，不能用 Node 自带的其他 Acorn 版本替代。
- 完整调用形状扫描需要较多内存。本次 Node 默认约 2 GB 堆不足；使用下方显式堆上限命令，避免把内存失败误判为源码不一致。
- 源缓存只取 `source-lock.json` 白名单中的代码及许可文本；不获取音频、图片或视频文件，不执行上游技能。需要企业代理 CA 时，应给执行 Git 的环境配置可信 CA，保持 TLS 验证开启。
- 原始矩阵和生成报告保存在仓库外。`occurrences.csv` 约 133 MB，不能把整套中间数据提交进产品源码。

```sh
npm ci --prefix tools/noname-registry --ignore-scripts --no-audit --no-fund
npm ci --prefix tools/noname-ir --ignore-scripts --no-audit --no-fund
mkdir -p /tmp/opensha-static-report
node tools/noname-source/hydrate.mjs /tmp/opensha-static-source all > /tmp/opensha-static-report/source-receipt.json
```

下文的 `SOURCE_GIT` 与 `SOURCE_VIEW` 分别取这份 receipt 的 `repo` 和 `source` 字段。不要把完整上游 checkout 或另一个版本的局部源码当作该缓存；每个消费者仍核对固定 blob。

## 生成顺序

| 工具 | 输入 | 输出与含义 |
| --- | --- | --- |
| `tools/noname-registry/import.mjs` | 固定 Git 与源码视图 | 角色注册表；静态目录不等于已导入角色 |
| `tools/noname-registry/closure.mjs` | 同一份源码 | 依赖闭包；歧义和动态引用保持待定 |
| `tools/noname-registry/interface-matrix.mjs` | 固定 Git | 全量定义、AST 引用及接口分组 |
| `tools/noname-registry/interface-matrix-breakdown.py` | 原矩阵 | 区分 callable path 与全部 AST member path |
| `tools/noname-registry/interface-call-shapes.mjs` | 固定 Git、原矩阵 | 精确源码范围和受限调用形状 |
| `tools/noname-ir/trigger-metadata-inventory.mjs` | 固定 Git、原矩阵 | 触发声明和条件式静态 envelope |
| `tools/noname-ir/trigger-window-candidates.py` | 元数据、调用形状 | 候选窗口交集，不能自动获得运行资格 |

```sh
GIT_NO_LAZY_FETCH=1 node tools/noname-registry/import.mjs SOURCE_GIT SOURCE_VIEW /tmp/opensha-static-report/registry.json
GIT_NO_LAZY_FETCH=1 node tools/noname-registry/closure.mjs SOURCE_GIT SOURCE_VIEW /tmp/opensha-static-report/closure.json
GIT_NO_LAZY_FETCH=1 node tools/noname-registry/interface-matrix.mjs SOURCE_GIT /tmp/opensha-static-report/matrix
python3 tools/noname-registry/interface-matrix-breakdown.py /tmp/opensha-static-report/matrix /tmp/opensha-static-report/breakdown
GIT_NO_LAZY_FETCH=1 node --max-old-space-size=4096 tools/noname-registry/interface-call-shapes.mjs SOURCE_GIT /tmp/opensha-static-report/matrix /tmp/opensha-static-report/shapes
GIT_NO_LAZY_FETCH=1 node tools/noname-ir/trigger-metadata-inventory.mjs SOURCE_GIT /tmp/opensha-static-report/matrix /tmp/opensha-static-report/metadata
python3 tools/noname-ir/trigger-window-candidates.py /tmp/opensha-static-report/metadata /tmp/opensha-static-report/shapes /tmp/opensha-static-report/windows
```

这些 CLI 的位置参数中，`SOURCE_GIT` 和 `SOURCE_VIEW` 是需替换的路径占位。生成脚本会验证输入摘要；不得修改锁或历史摘要来接受另一套输入。

## 覆盖检查输入

API 覆盖检查见 [coverage 说明](../noname-api-coverage/README.md)，调用形状检查见 [printed-shape 说明](../noname-api-coverage/PRINTED-SHAPE.md)。两者所需原始文件可由上表重新生成，并复用以下保留的元数据，不需要重新获取上游媒体。

| 检查输入名 | 来源 |
| --- | --- |
| `atomic-observed-summary.json` | `tools/noname-api-coverage/atomic-observed-summary.json` |
| `query-observed-summary.json` | `docs/noname-read-query-receipt.json`，原样复制 |
| `shape-actual-receipt.json` | `docs/tasks/noname/Noname-Interface-Call-Shape-Receipt.json`，原样复制 |
| `nhguizhu-source-receipt.json` | `docs/tasks/noname/Native-Global-Dying-Usable-Source-Receipt.json`，原样复制 |
| 其余 registry、closure、matrix、shape 文件 | 使用固定源重建后按各检查器要求组织在输入目录 |

已审核的 API manifest 摘要为 `da4f0145798ed4696b3ba62db22d29867e2e3f9ab99f3dae3a77dafc46af8386`；printed-shape manifest 摘要为 `ce29568322ea5a1b588d4f484ac15247358dd66b7b55344848a06e4c69ea07e8`。这些值绑定本次取回的原始 manifest，并非授权修改后自行重算摘要。

`--require-complete` 在当前材料上应以退出码 2 返回 `HOLD`。这是未满足整技能准入时的正确结果，不能改为成功来表示迁移完成。

## 验证入口

源缓存测试使用全新的 `NONAME_SHARED_CACHE` 目录，会检查冷启动、增量复用、热验证以及每个已取回 blob 的错误字节拒绝。它不能与正在使用或验证同一目录的另一个进程并行运行。

```sh
NONAME_SHARED_CACHE=/tmp/opensha-static-source-test node --test tools/noname-source/hydrate.test.mjs
```

`import.test.mjs`、`closure.test.mjs`、`corpus.test.mjs` 分别读取其文件中声明的 `NONAME_SOURCE_*`、`NONAME_CLOSURE_*`、`NONAME_CODE_ROOT` 环境变量。完整历史目录测试还需要 `448b582906744048d9c25f67551d66cc66980e7b` 的 `docs/tasks/hero-bundles/roster.csv` 原字节；设置 `NONAME_LEGACY_CSV` 指向该文件。

`trigger-metadata.test.mjs` 的 `NONAME_META_REPO` 除静态缓存外，还需要同一上游提交的 `apps/core/noname/library/element/player.js`（blob `4351b4824b6c4b7128d1009d9c981271734c78fe`）及 `content.ts`（blob `b8bbd780a0085f8d6a9ae54787bf9583e8633bc0`）。在独立源码对象库准备这两个固定代码文件；不要向受封存清单约束的共享缓存混入额外 blob。

原测试缺少这些环境时，有的跳过、有的直接失败。只报告实际执行通过的测试，不能把缺输入的跳过计作全量验收。

## 本次整合验证

2026-12-28 在 Node 24.24.0、Acorn 8.15.0 上用上述固定源码实际重建并验证：

| 检查 | 结果 |
| --- | --- |
| 源缓存原测试 | 2/2，通过；232 路径、217 个唯一 blob，逐 blob 错误字节拒绝全部执行 |
| 注册表、闭包、IR corpus、触发元数据原测试 | 19/19，通过 |
| API coverage 与 printed-shape 原测试 | 35/35，通过 |
| 测试完整性 | 共 56 个原测试，0 失败、0 跳过 |
| 固定输入重建 | 10 个 API 覆盖输入摘要、3 个调用形状产物摘要与原审核清单一致 |
| 接口和窗口统计 | 9,936 个定义、297,515 个 AST 引用、11,120 个选定调用、185 个根候选；7 类窗口中 35 个候选全部保持未准入 |

调用形状重建采用 4 GB Node 堆；默认堆曾因内存不足失败，随后以所列参数重跑通过。检查证明这些静态工具在整合后的源码中可用，并保持原始拒绝边界，不证明完整武将、原版运行时或 native importer 已完成。

## 仍保留为决策的内容

原生 read router 固定在旧的 OpenSha native commit/tree；activation、source-damage guard 和 typed importer 还有各自的待完成验证。本次没有把它们接入产品运行链，也没有修改其历史回执中的来源、状态或准入标志。它们的完整历史与后续取舍由仓库的分支整合索引继续保存。
