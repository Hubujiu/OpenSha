# SP孙尚香 · 本地历史双人排位

对照[身份 52 版](https://github.com/Hubujiu/OpenSha/actions/runs/52196608643)的 9e128dde8909271dd65cae3763f6bec0de022b0d 和[排位 28 版](https://github.com/Hubujiu/OpenSha/actions/runs/52197697804)的 273bf41f405732bcdaa1fd5322b06210b9327cee。逐项取前者 pilotRoster 的 name 经 pilotRegistry.get 解析，扣除后者 rankedEntries.versionKey。下列数字展开为 `msgs-数字-classic`，共 24 项。

- 排位基线已有身份模块的五项为 3986 马忠、3004 SP孙尚香、4084 杨修、3602 司马朗、2200 SP庞德。
- 其余为 3101 蒯越蒯良、1541 马岱、3345 吴懿、3439 曹昂、2938 周仓、13676 谋夏侯惇、4647 谋曹操、1990 曹仁、12405 谋甄姬、2475 曹纯、2611 郝昭、14396 谋夏侯渊、1642 曹真、3300 满宠、14393 势娄圭、2731 韩浩史涣、3664 杨阜、12848 牵招、1556 界马岱。这些版本不随本次开放。

2026-12-28 核对公开 PR 和远端排位分支，未找到同版排位在制候选。[2026 S12 公告](https://www.sanguosha.cn/pc/news-detail-2438.html)发布于 2026-11-30 16:00:05，[正式双人排位名单](https://www.sanguosha.cn/storage/uploads/images/aofdzET6sdBLNR4y2bC3sMQ3ful9w2Ij87qpe4sR.png)的 SP 区第 1 行第 2 列为 SP孙尚香。原图 SHA-256 为 93741a9fa8a2f182812efa087ca81a3bbd1437bd57ead9e90abda36e70c4967a。仅采用该赛季正式名单，排除体验、巅峰、标准孙尚香和谋孙尚香。公告未提供技能修订号，不证明实时服务器资格。沿用本地 S12 的 18 名标准将交集加一名试点。

[H1 原交付](https://github.com/Hubujiu/OpenSha/blob/b7ac5047c9f04f80c84da2309c3824680e59c969/docs/tasks/hero-bundles/deliveries/msgs-3004.json)与[身份接线记录](integration/msgs-3004-classic.json)的文件摘要一致。复用既有认领 e6e75ab6ed923242fdfba5a50b4cd8f3a1ada545。经典蜀势力 3 体力，版本 41422。良助 sk-3641 @20063，返乡 sk-3642 @35882，觉醒后枭姬 sk-3007 @20060。两个基线的 h108.ts、h108a.ts 和身份决策 tests/sun-pilot.ts 内容一致。
