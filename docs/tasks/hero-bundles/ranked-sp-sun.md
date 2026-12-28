# SP孙尚香 · 本地历史双人排位

对照[身份 52 版](https://github.com/Hubujiu/OpenSha/actions/runs/52196608643)的 9e128dde8909271dd65cae3763f6bec0de022b0d 和[排位 28 版](https://github.com/Hubujiu/OpenSha/actions/runs/52197697804)的 273bf41f405732bcdaa1fd5322b06210b9327cee。逐项取前者 pilotRoster 的 name 经 pilotRegistry.get 解析，扣除后者 rankedEntries.versionKey。下列数字展开为 `msgs-数字-classic`，共 24 项。

- 排位基线已有身份模块的五项为 3986 马忠、3004 SP孙尚香、4084 杨修、3602 司马朗、2200 SP庞德。
- 其余为 3101 蒯越蒯良、1541 马岱、3345 吴懿、3439 曹昂、2938 周仓、13676 谋夏侯惇、4647 谋曹操、1990 曹仁、12405 谋甄姬、2475 曹纯、2611 郝昭、14396 谋夏侯渊、1642 曹真、3300 满宠、14393 势娄圭、2731 韩浩史涣、3664 杨阜、12848 牵招、1556 界马岱。这些版本不随本次开放。

2026-12-28 核对公开 PR 和远端排位分支，未找到同版排位在制候选。[2026 S12 公告](https://www.sanguosha.cn/pc/news-detail-2438.html)发布于 2026-11-30 16:00:05，[正式双人排位名单](https://www.sanguosha.cn/storage/uploads/images/aofdzET6sdBLNR4y2bC3sMQ3ful9w2Ij87qpe4sR.png)的 SP 区第 1 行第 2 列为 SP孙尚香。原图 SHA-256 为 93741a9fa8a2f182812efa087ca81a3bbd1437bd57ead9e90abda36e70c4967a。仅采用该赛季正式名单，排除体验、巅峰、标准孙尚香和谋孙尚香。公告未提供技能修订号，不证明实时服务器资格。沿用本地 S12 的 18 名标准将交集加一名试点。

[H1 原交付](https://github.com/Hubujiu/OpenSha/blob/b7ac5047c9f04f80c84da2309c3824680e59c969/docs/tasks/hero-bundles/deliveries/msgs-3004.json)与[身份接线记录](integration/msgs-3004-classic.json)的文件摘要一致。复用既有认领 e6e75ab6ed923242fdfba5a50b4cd8f3a1ada545。经典蜀势力 3 体力，版本 41422。良助 sk-3641 @20063，返乡 sk-3642 @35882，觉醒后枭姬 sk-3007 @20060。两个基线的 h108.ts、h108a.ts 和身份决策 tests/sun-pilot.ts 内容一致。

## 游戏入口与可重复选择

默认排位开关保持关闭。程序入口为 `rankedPairs("msgs-3004-classic")`。已登记场景 `contest-pairs-pilot-1-msgs-3004-classic-41422`。独立副本启用 content/ranked.ts 的试点开关并指定该键后，可用 RankedPilot.test.tsx 中的 mode 10 私选用例复查大厅。RankedSpSun.test.tsx 用真实对局的存档在 App.tsx 继续游戏，分别操作良助和枭姬。

| 种子 | 目标席 | 终局步数 | 团队赛果 | 公开结算序号 |
| --- | --- | --- | --- | --- |
| 5 | 1 | 249 | 胜 | 647 |
| 18 | 0 | 171 | 负 | 351 |
| 7 | 0 | 175 | 负 | 419 |

席号从 0 起算。三局均真实选中 SP孙尚香、触发良助、返乡和派生枭姬。种子 5 另从第 42 步分别自摸或放弃良助，第 83 步放弃枭姬。种子 7 首轮试验在第 39 步误拒绝增长，返乡结算后自动推进到下一席。现按准备阶段记录和一次性受助者账本裁定，保留该失败路径的完整复验。

## 验证范围

原 28 版的 [冻结对照](../../../tools/ranked-result-reference.json)不变。仅追加[本版独立对照](../../../tools/ranked-sp-sun-reference.json)。运行以下定向命令，完整局与分支使用同一真实决策。两条驱动的重复样本不得累加。

```sh
(cd formal && lake build rules && lake env lean -DautoImplicit=false -DwarningAsError=true Audit.lean)
nsh check
nsh test tests/ranked-sp-sun.test.ts
nsh test RankedSpSun.test.tsx
node tools/verify-ranked.mjs
node tools/verify-ranked-results.mjs
```

Lean 在双人排位核对受助者、体力变化、发牌数、时序、装备离区及选择。额外拒绝删除良助窗口、遗漏受助者、自摸两张、放弃仍摸牌、伪造觉醒标记、删除准备阶段、错误上限增量、删除失装选项和放弃枭姬仍摸牌。证据针对已重放窗口，未穷举同一指令中连续多次失装或濒死、判定与觉醒交错的所有组合。私有牌、候选与投影不随公开报告提交。详见本地 .nsh/ci/reports/ranked-results/msgs-3004-classic.json。

语音按原始交付核对台词和地址，枭姬仅在公开觉醒后使用 derived 来源。未获批录音、实际播放、同步字幕、听审、立绘授权、分层与卡位、Windows 原生、独立审核和标准合批 CI 均待验收。历史资格不作当前服务器资格使用。

[本版事件与台词记录](ranked/msgs-3004-classic.json)由 ad14a27 的定向回放生成，后续由原驱动逐字节核对。该阶段新增应用测试在运行时通过，但类型检查发现读取 origin 前缺少技能类型判断，后续提交已补上。试点共 595 步完整对局，另有 170 步分支。三局合计 18 次公开技能和 8 次生命周期地址，分支另有 9 次技能及 3 次登场。除九个技能反例外，原驱动还拒绝错赛季名单、错误版本和越界菜单。结果驱动另外逐局拒绝两类平局和错胜队。
