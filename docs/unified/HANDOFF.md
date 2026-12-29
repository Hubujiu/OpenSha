# OpenSha 工作区交接 · 2026-12-28 UTC

> 以下保留交接当时的记录。最新 P0 统计和验证入口见[技能与 Effect 映射](p0/README.md)，各阶段现状见[里程碑](README.md)。原记录中的 160 类 Effect、37 个未解析项以及材料采集进度均已过时。

## 接续记录

`263af199` 的首个反例已定位并修复。种子 324 的前 79 步通过，原第 80 步在忠纯窗口把进入结束阶段误作回合结束。明伐未胜限制现在贯穿结束阶段的暂停和恢复。TS 和 Lean 均拒绝对第 79–83 步逐一翻转限制位。独立 Lean 混搭回放 34 局 8,860 步通过。以下为原始交接记录，保留以便用旧提交复核。

## 可直接复制到新会话的 prompt

> 请接续 [Hubujiu/OpenSha 草稿 PR #229](https://github.com/Hubujiu/OpenSha/pull/229)，在 `feat/unified-ability-dsl` 远端最新提交上继续，把 P0–P8 全部做完。先读本分支的 `AGENTS.md`、`docs/unified/HANDOFF.md`、`docs/unified/README.md` 和 `docs/consolidation/decisions.md`。先复现并修复混搭种子 324 的 Lean 回放失败，保留反例。继续提升 DSL、引擎和形式验证，同时把 [BWiki 武将图鉴](https://wiki.biligame.com/msgs/武将图鉴) 除废将和 NPC 外的所有武将与技能版本当作材料库。用户没有离线导出，请自行处理来源和缺口。
>
> I saved OPENAI_API_KEY as a network secret in my personal vault. Use the environment variable if available without printing its value. 必要时用 API 有限并发地逐版解析公开武将材料，结构化记录来源、修订号、触发条件、目标、成本、状态、交互、时序、原子能力与待核项。不要输出密钥或把它写进文件、日志、提示词或提交。模型结果须经确定性校验，不能直接作为已证明的技能。API 不可用时继续做本地工作。
>
> 保留本地五人局、1 真人和 4 AI、旧档恢复及既有 UI。不要恢复废弃的 Noname 路线，不要用原生回调包装来冒充 DSL 迁移。运行完整代码和证明检查，持续推送到同一 PR，解决 CI 问题，达到验收后再标记可审查。不要合并或直推 main。请用中文报告真实进度、测试证据及剩余缺口。

## 新工作区第一步

在仓库根目录核对 `git status`、`gh pr view 229` 和当前提交。新检出可用 `gh pr checkout 229`。工具版本参考 CI，Node 24+、NSH 0.9.0、TypeScript 7.0.2、Lean 4.19.0。库存工具另有固定依赖。

```sh
npm ci --prefix tools/ability-inventory --ignore-scripts
(cd formal && lake build)
node tools/verify-pool.mjs --proof 324
```

本轮 Lean 构建通过。上述回放在 TS 完成 379 步后由 `formal/Main.lean` 报 `invalid pilot continuation`。379 是总步数，首个违规步尚未定位。参赛者为孙尚香、牵招、许褚、谋郭攸之、羊祜。检查 `.nsh/verify/mixed/324.ndjson`、`PilotReplay.check`、`formal/OpenSha/Pilot.lean`、`engine/kernel.ts` 和所涉技能的状态投影，逐步找出首次分歧。不得删除种子或跳过验证。修复后跑完 `node tools/verify-pool.mjs --proof`，再将混搭验证纳入常规 CI。

## 交接时的已知状态

- P0 有 160 种 Effect、328 个结构形态、278 个已知运行时技能键。37 个映射仍有未解析项，22 个未定位可执行入口。见 [生成清单](ability-inventory.md)。
- P1/P4/P6 当前 12 项能力目录和 v2 DSL。79 版共 133 个初始技能绑定，10 个完整 DSL、1 个混合、122 个原生。仅张飞完整迁移。继续提取原子操作，覆盖实体牌选择、动态目标、费用与撤销、视为、历史、授予、使命等，再逐批迁移，清除核心的具体武将分支。
- P2/P3/P5 需把新增原子、暂停恢复和竞争路径纳入 Lean 契约、TLA+ 调度模型、TS 与独立 Lean 的差分和负控。现有有限检查范围见 [形式化说明](../../formal/unified-contracts.md)。本轮没有重跑全部证明 CI。
- P7 五人产品场景共用 79 版，保留旧布局入口。详见 `content/identity-pool.ts`、`standard/unified-identity.ts`、`ui/session.ts`。新增阶段游标、伤害中断与代管牌等跨技能处理。检查剩余旧分类依赖、组合边界与旧档。
- P8 已有闭合 DSL 的编译和准入。仍需扩展至全部合规版本自动接入统一池，保留命名空间、身份、规则内容和伪造凭证负控。

## 可复核的检查

- `node tools/verify-unified-heroes.mjs --write` 通过。79 局、17,571 步、158 次冷恢复、719 项负控，另有历史布局和同局测试。普通验证去掉 `--write`。
- `node tools/verify-pool.mjs` 通过。395 局覆盖全部 3,081 对版本，共 79,330 步，检查 358,863 个可选动作和 44 次冷恢复。这只证明抽样对局的运行结果。
- `nsh check`、App 14 项、HeroSelection 5 项通过。整库 `nsh test --jobs 3` 遇到 2,000 ms JS 执行预算错误，切换工作区前已停止。两处旧场景编号断言已修正，单独复跑 Arena 8 项和 identity-modes 16 项均通过。整库仍需复跑。
- 改动后刷新并审阅 `node tools/ability-inventory/index.mjs --write` 及武将验证报告。运行 `node tools/ci.mjs code`、`node tools/ci.mjs proof`，检查 PR 最新提交的 GitHub Checks。不要以旧提交的绿灯替代本次结果。

## 材料续采

图鉴修订 43539，图鉴列出 770 页，武将分类枚举 771 页。已解析 300 页，纳入 268、排除 32，技能页入库 0。HTTP 567 后停止，已提交快照标记为 `incomplete`。请核对范围与差异，包括吕虔。可用仓库自身历史 `git show edf693c9:docs/tasks/hero-voices/roster.csv` 与同目录 batches 索引核对页面、版本和技能 ID，元数据不能替代机制描述。

若有随交接提供的私有断点包，解压至仓库外，让 `../bwiki-checkpoint` 直接包含 9 个按请求哈希命名的 JSON。若无断点包，以下命令从头采集，仓库已有的解析结果仍可查阅。间隔仅为保守示例。遵守站点访问限制，勿把原文、密钥或原始缓存提交到 GitHub。

```sh
node tools/skill-materials/import.mjs --checkpoint ../bwiki-checkpoint --interval-ms 1200000 --output ../bwiki-attempt
node tools/skill-materials/verify.mjs ../bwiki-attempt --require-complete
```

导入退出码 2 表示不完整。逐项处理缺页、分类、同名异版、归属和能力标签，再发布已核验的派生材料。见 [材料说明](../skill-materials.md)。
