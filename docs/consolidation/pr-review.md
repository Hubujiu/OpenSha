# OpenSha：开放 PR、CI 与非草稿成果审计

本次只读快照的主干：`664943022a85cec87dc468b43997a206e8ea4045`。GitHub 逐页读取 199 个开放 PR 与全部 936 次 Actions 运行。下面的“覆盖”区分文件树实现与 Git 提交祖先；15 个非草稿 PR 的 head 均尚非该 main 的祖先，不能仅据“功能已有”直接认定历史已保全。

## 数量与检查约束

- 199 个开放 PR：184 个草稿、15 个非草稿；114 个直接指向 main，85 个指向其他分支。
- 145 个当前 PR head 有 OpenSha CI：141 成功、4 失败；54 个无该检查，全部为堆叠 PR。专项工作流另有 #197 失败。
- main 受保护，required_status_checks 为 OpenSha CI（everyone，app_id 15368）。完整保护读取返回 403，不能推断没有其他规则。
- OpenSha 工作流 active；仅触发 pull_request(main)、workflow_dispatch、merge_group，因此 main 的 push 查询没有运行并不表示 CI 关闭。
- #225 的 `db02d9966315ac472d72ccd99b726d1ab0a9b011` 在 [52247829468](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468) 的 code/proof/art、Windows/Web 五人完整局、扩展武将保存/冷恢复/终局及打包均通过。
- #226 的 [52250254986](https://github.com/Hubujiu/OpenSha/actions/runs/52250254986) 是文档检查成功，其他套件按路径计划跳过；不得把它当作新的全量功能运行。
- 所有历史绿色结果均不能替代新整合树的 CI。

## 15 个非草稿 PR 的具体覆盖

文件级明细见同目录 `non-draft-pr-diff.json`；PR 正文、固定 SHA、工作流 URL 见 `pr-ci-audit.json`。

| PR | 原成果 | main 文件树对照与具体证据 | 本次建议 |
| --- | --- | --- | --- |
| [#17](https://github.com/Hubujiu/OpenSha/pull/17) | 稳定武将版本注册表 | 4 个变化文件全部与 main blob 相同 | 保留原提交历史，无需覆盖当前代码 |
| [#18](https://github.com/Hubujiu/OpenSha/pull/18) | 语音队列基础 | 1 文件相同；`ui/hero-voice.ts`、`docs/hero-voice-foundation.md` 在 main 已扩展为精确公开事件和新武将检查 | 保留 main 的更新实现及原提交历史 |
| [#19](https://github.com/Hubujiu/OpenSha/pull/19) | 立绘批次交接 | 17 个 CSV/文档在 main 仍为旧基线，3 个 handoff 文件缺；内容为当时任务分配与待确认状态 | 按历史交接保存，不直接将旧状态写成当前已批准状态 |
| [#20](https://github.com/Hubujiu/OpenSha/pull/20) | 武将技能 bundle 基础 | 4 个变化文件全部与 main blob 相同 | 保留原提交历史 |
| [#23](https://github.com/Hubujiu/OpenSha/pull/23) | 离线图集精确分层工具 | `tools/art/atlas/` 7 文件尚未进入 main；5 个原有文件仍与原分叉点相同，`layers.mjs`/`split.mjs` 缺失 | 现已按根代理授权接回原始7文件并通过完整art门禁；不得据此批准任何现有图像。详见下一节 |
| [#24](https://github.com/Hubujiu/OpenSha/pull/24) | 身份试点与原生整局 | 199 文件与 main 相同，47 个共享 engine/standard/UI/Lean 文件已被后续54版与产品整合更新，无仅在此 head 新增而 main 缺失的文件 | 保留 main 更新版本与原提交，不倒灌旧 App/UI |
| [#43](https://github.com/Hubujiu/OpenSha/pull/43) | C11 复核 | 25 份 delivery JSON 缺；4 个批次/评审文档仍为旧基线 | 保存历史评审，当前不可取得原图的状态仍按现有 unavailable-selections.csv |
| [#46](https://github.com/Hubujiu/OpenSha/pull/46) | C12 复核 | 26 份 delivery 文件缺，C12.csv 仍为旧基线 | 保存历史，不提升未完成素材状态 |
| [#54](https://github.com/Hubujiu/OpenSha/pull/54) | 生命周期语音路由 | 148 文件相同，51 文件已演进，仅旧 `tests/hero-voice-lifecycle.test.ts` 缺；main 使用 `tools/verify-voice-life.mjs`，已注册 `tools/verify.mjs` 全量回放，route 测试增加 awakening 条件与精确 Qingce 来源 | 当前实现覆盖并加强旧路由；保存历史，不还原旧条件 |
| [#57](https://github.com/Hubujiu/OpenSha/pull/57) | H4 首批三个界将 | 4 个核心代码/测试/证明文件相同；7 份旧报告、patch、delivery JSON 缺 | 实现已有，历史证据保全 |
| [#59](https://github.com/Hubujiu/OpenSha/pull/59) | C13 复核 | 26 份 delivery 文件缺，C13.csv 仍为旧基线 | 保存历史，不将“待修”当成成图交付 |
| [#60](https://github.com/Hubujiu/OpenSha/pull/60) | 界王基、蒯越蒯良、毌丘俭独立模块 | 本 branch 的10文件均不在 main；蒯越蒯良与毌丘俭已由后续专门模块/回放接入，界王基未启用。H4-02.md 明确40396固定源、跨蓄力角色规则等仍待核 | 原候选保全，界王基正式启用保留为待定；不重复导入已经演进的两个实现 |
| [#65](https://github.com/Hubujiu/OpenSha/pull/65) | 原子弃牌批次与有限返回预算 | 4 个实现/验证文件相同；2份 docs 证据缺；main 的 `formal/OpenSha.lean` 已导入 DiscardBudget，`tools/verify.mjs` 已执行 verify-discard-budget；聚合 Audit 已演进 | 当前能力已有，保留原历史证据 |
| [#72](https://github.com/Hubujiu/OpenSha/pull/72) | 固定 Git 对象只读生产交接 | 6 个工具、测试、README、manifest 均为独立新增；不修改 engine、UI、正式批准状态 | 已按根代理授权接回原始6文件，固定字节和来源见 handoff-import-receipt.json |
| [#15](https://github.com/Hubujiu/OpenSha/pull/15) | 历史纵切任务账本 | 122个独有提交，7个最终文件缺，包括 README/roster、固定CI签收、旧 next-resume 预案 | 历史保全并明确不再作为当前任务派发依据 |

## #23 与当前 Studio 管线兼容性

这 7 个文件只扩展 `tools/art/atlas` 离线评审工具，不改应用 UI、运行素材或角色生成样式。输入仍为当前 Studio 使用的 `reference/<batch>.json`、`studio-review/<version>.png`、版本原画摘要及孙尚香风格定稿；分层为可选 `layers/<version>/review.json` 或 `split/review.json`。没有新记录的旧评审目录仍按原有行为编译。

新增规则：原画/选稿/两层摘要必须绑定当前版本；蒙版必须二值灰度；RGBA逐像素互补并保留全透明像素下RGB；输出目录必须不存在；独立复核只能记录“待复核/需修改”，不能自动变成批准。现有测试新增误配版本、过期摘要、蒙版、位深、透明RGB、分层覆盖/漏失、旧目录兼容等检查。工具级合并无需选择新的美术风格。仍待人工决策的是哪些缺原图或待修稿可正式采用，以及是否采用后续 #58 的可选前景层，这些不应由工具合并自动决定。

后续按根代理授权已将#23固定4afd893的7文件接回：5个原有文件的当前blob与分叉基线719c756逐字节一致，2个新增路径原不存在，因此无main后续演进被覆盖。7个结果blob全部等于原PR。node tools/ci.mjs art完整通过（59.2秒），30/30工具测试包含9个原始无layers图集回归、12个新增分层用例与9个透明边用例；素材核对和启动贴图重印--check通过。未修改现有图像、规范、名单，也未启用#58。详见atlas-layers-import-receipt.json。

## 失败原因与是否已在后续修复

| PR | 原失败的准确证据 | 当前判断 |
| --- | --- | --- |
| [#81](https://github.com/Hubujiu/OpenSha/pull/81) | [52139112072](https://github.com/Hubujiu/OpenSha/actions/runs/52139112072) 的4项失败；历史[诊断52139727964](https://github.com/Hubujiu/OpenSha/actions/runs/52139727964)从 headless.xml 读出：caoang-pilot:12、h110-cohort:11、zhou-classic-pilot:15 将36个版本断言为35；qingjian-migration:9 将最后一项仍断言为 msgs-13676-classic，实际追加 msgs-4647-classic | 原head f299dfd 没有新运行；后续340148b修成精确前缀/顺序与统一 roster contract，main包含修复并通过#225全量。应标“后续实现已修复并集成”，不是“当前旧head通过” |
| [#80](https://github.com/Hubujiu/OpenSha/pull/80) | 原[52138547480](https://github.com/Hubujiu/OpenSha/actions/runs/52138547480)的一项失败由[诊断52139524031](https://github.com/Hubujiu/OpenSha/actions/runs/52139524031)读取：h4b-zhen.test.ts 的谋洛神实际 reveal/material/discard/decline组合案例为 interrupted。后续该分支只改诊断workflow，当前e61f5c2的52139727906仍1失败 | cdd78a3随后拆分有界测试，并将完整隐私整局检查纳入verify-h4b-zhen；main包含后续实现且#225通过。原PR固定失败记录保留，不视为未解决的当前main故障 |
| [#204](https://github.com/Hubujiu/OpenSha/pull/204) | [52224728173](https://github.com/Hubujiu/OpenSha/actions/runs/52224728173)的NSH类型检查报 tools/noname-native/read-query.ts:2 TS2591 Cannot find name node:crypto | 最新下游#221仍是同一read-query.ts，Node专项通过不覆盖NSH全库检查；未修复。需要确定Node-only工具隔离方式并重新验证整合树 |
| [#222](https://github.com/Hubujiu/OpenSha/pull/222) | [52230053337](https://github.com/Hubujiu/OpenSha/actions/runs/52230053337) Lean Match.lean:51的Frame构造40/41参数；[52230053395](https://github.com/Hubujiu/OpenSha/actions/runs/52230053395) tools/noname-source-damage/kernel.mjs:68 assert(end)失败 | 尚需补齐状态构造与实际测试终局证据，暂不启用 |
| [#197](https://github.com/Hubujiu/OpenSha/pull/197) | [52219120751](https://github.com/Hubujiu/OpenSha/actions/runs/52219120751) Vite无法解析browser-replay-adapter.mjs的 ./controlled-host-microtask.mjs，浏览器只返回错误覆盖层 | 是交付/复制缺文件，尚不能据此认为调度语义失败或已经正确；修复后重跑 |

## 历史保全和删除的边界

仅让原head成为main可达祖先，可以保全原提交与文件；它不证明这些原实现已经激活，也不证明旧证据已通过当前树。删除前应检查固定分支head与当时远端相同、全部提交对象可达且完整、整合PR绿色且真实进入main、未决内容有固定SHA与恢复路径、堆叠PR不会误指已删除基线。完整Git对象检查尤其必要：本次隔离副本最初拥有部分树/提交但缺历史blob，旧库可懒加载读到，不应以仅有commit SHA当作完整离线备份。
