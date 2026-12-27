# 并行分工

## 两项逐版制作与四项已合入的工具

立绘从 [C11 何进](https://github.com/Hubujiu/OpenSha/blob/collab/hero-portraits/docs/tasks/hero-portraits/batches/C11.csv) 起由 Hubujiu / Codex 认领后续 33 批的制作或核对工作。武将语音按独立清单推进。四项工具已通过 CI 合入 `main`。后续修改从最新 `main` 建分支。

| 任务书与合入记录 | 交付目标 | 独立目录 |
| --- | --- | --- |
| [collab/hero-portraits](https://github.com/Hubujiu/OpenSha/blob/collab/hero-portraits/docs/tasks/hero-portraits.md) | 打开[武将图鉴](https://wiki.biligame.com/msgs/武将图鉴)对应版本的原画，按 Studio 流程逐图核对，交付无字人物立绘、分层稿、卡位预览和来源记录 | `style-review/masters/portraits/` |
| [collab/hero-voices](https://github.com/Hubujiu/OpenSha/blob/collab/hero-voices/docs/tasks/hero-voices.md) | 按图鉴逐将逐版交付技能与衍生技、出场、阵亡及胜负等语音，含原创台本、录音、字幕、触发和权利记录 | `art/voice/hero/` |
| [replay-summary](tasks/replay-summary.md) · [#9](https://github.com/Hubujiu/OpenSha/pull/9) | 本地验算身份局存档，导出不含手牌、牌序和身份的进度摘要 | `tools/replay-summary/` |
| [portrait-margins](tasks/portrait-margins.md) · [#10](https://github.com/Hubujiu/OpenSha/pull/10) | 批量检查透明 PNG 四边留白，区分轮廓触边和不足 3% | `tools/art/margins/` |
| [voice-sheet](tasks/voice-sheet.md) · [#11](https://github.com/Hubujiu/OpenSha/pull/11) | 生成并校验非装备牌的台词、读音和授权进度清单 | `tools/voice-sheet/` |
| [device-report](tasks/device-report.md) · [#12](https://github.com/Hubujiu/OpenSha/pull/12) | 统一设备采样口径，离线汇总帧耗时、内存和安装体积 | `tools/device-report/` |

### 武将立绘和技能语音的范围

[图鉴](https://wiki.biligame.com/msgs/武将图鉴)首页的 770 个页面按版本展开为 1,009 项。另把武将分类中的吕虔列作补充，合计 1,010 个版本键，分成 45 批。含集合页、器械和待核项目。皮肤独立核对。两条分支都从零统计本次交付，文字草案、试稿、台词字段和音效都不能自动抵扣成品。

| 对应批次 | 立绘任务 | 语音任务 |
| --- | --- | --- |
| A01 · 现有 25 将 | [人物方向与母稿](https://github.com/Hubujiu/OpenSha/blob/collab/hero-portraits/docs/tasks/hero-portraits/batches/A01.csv) | [40 项技能和 75 项情境](https://github.com/Hubujiu/OpenSha/blob/collab/hero-voices/docs/tasks/hero-voices/batches/A01.csv) |
| B01 · 四名神将 | [四个版本的构图和辨识](https://github.com/Hubujiu/OpenSha/blob/collab/hero-portraits/docs/tasks/hero-portraits/batches/B01.csv) | [19 项技能及衍生技和 12 项情境](https://github.com/Hubujiu/OpenSha/blob/collab/hero-voices/docs/tasks/hero-voices/batches/B01.csv) |
| 其余 43 批 | [逐版索引](https://github.com/Hubujiu/OpenSha/blob/collab/hero-portraits/docs/tasks/hero-portraits/roster.csv) | [技能和事件索引](https://github.com/Hubujiu/OpenSha/blob/collab/hero-voices/docs/tasks/hero-voices/roster.csv) |

语音表共 2,137 个技能关联，含两项页面列出但版本字段不一致的待核项，另有每版的出场、阵亡和胜利，合计 5,167 项待核或待做。一个技能可以有多个分支和录次。其余状态、终局语音按适用性补登。未确认的音频来源、说话人或公开事件均不能用于播放。

### 如何认领

立绘和武将语音用相同的页面编号与版本键，各自在自己的清单里登记负责人，按批次提交。先选同一批可并行验收的武将，例如神张辽的立绘与「夺锐」「止啼」的技能语音。画师无需等待音频，配音也不依赖立绘或规则接入。逐版打开图鉴原画，制图时将其放在第一张，孙尚香定稿放在第二张。无原画时记为待核。正式作品须为原创或具备明确的使用与分发授权。集合页、版本冲突和皮肤另列，不能以一张通用图或一段无来源音频抵扣。

`portrait-margins` 只开发验图工具，`voice-sheet` 只处理牌面配音。接手实际武将绘制或录音请选表格第一或第二条。四项工具的专项测试已接入[常规 CI](ci.md)。

从其他克隆接手时，把下例中的分支和文件名换成自己认领的任务。若本地已有同名分支，直接切换并快进同步，避免覆盖未提交的改动。

```sh
git fetch origin refs/heads/collab/hero-portraits:refs/remotes/origin/collab/hero-portraits
git switch --track origin/collab/hero-portraits
git show HEAD:docs/tasks/hero-portraits.md
```

用各自的任务书核对交付物与边界。需要接入大厅、共享脚本或正式素材时，单独协调入口，避免多个分支争改同一文件。提交流程见 [AGENTS.md](../AGENTS.md) 和 [CI 说明](ci.md)。

## 已随 [#6](https://github.com/Hubujiu/OpenSha/pull/6) 合入的五条开发分支

下表保留各分支相对 [#4 的 01ae6de](https://github.com/Hubujiu/OpenSha/commit/01ae6de636fe96a7bd26266fdabdec24c816a038) 的开发范围与独立复核方式。

| 分支与增量 | 范围 | 本地复核 |
| --- | --- | --- |
| [codex/extra-skills](https://github.com/Hubujiu/OpenSha/compare/01ae6de636fe96a7bd26266fdabdec24c816a038...codex/extra-skills) | [四名神将](extra-skills.md)的十二个初始技能、极略和回放守恒检查 | `node tools/ci.mjs code proof` 后执行 `node tools/strain-extra.mjs` |
| [codex/identity-audit](https://github.com/Hubujiu/OpenSha/compare/01ae6de636fe96a7bd26266fdabdec24c816a038...codex/identity-audit) | [六种身份配置及三项暗身份玩法](modes/identity.md)，明忠信息与旧档处理 | `nsh test tests/identity-modes.test.ts` |
| [codex/teams-mode-audit](https://github.com/Hubujiu/OpenSha/compare/01ae6de636fe96a7bd26266fdabdec24c816a038...codex/teams-mode-audit) | [十三项对决与军阵](modes/teams.md)，剑阁座次、护甲与交替行动 | `nsh test tests/teams.test.ts` |
| [codex/modes-factions](https://github.com/Hubujiu/OpenSha/compare/01ae6de636fe96a7bd26266fdabdec24c816a038...codex/modes-factions) | [八项阵营与战棋玩法](modes/factions.md)，私有选将及派生数值 | `nsh test tests/draft-view.test.ts` 和 `nsh test tests/factions.test.ts` |
| [codex/modes-coalition](https://github.com/Hubujiu/OpenSha/compare/01ae6de636fe96a7bd26266fdabdec24c816a038...codex/modes-coalition) | [六项合战与叫阵](modes/coalition.md)，开局、奖励和特殊终局 | `nsh test tests/coalition.test.ts` |

技能与军阵两条分支都产生 `engine/generated.ts` 的变化。前者导出可借用技能清单，后者更新剑阁席位。合并时保留两处 Lean 源码，执行 `node tools/verify.mjs --generate` 并核对差异，不能以一边的整份生成文件覆盖另一边。所有分支的共同验收命令为 `node tools/ci.mjs code proof art`。
