# MVP 武将范围与接入状态

当前 MVP 采用最新主线已有的 **79 个精确武将版本：25 个基础版本、54 个扩展版本**。所有版本集中在同一个「指定武将」入口；本轮统一继续保留全部已接入版本。

名单由 [productHeroes](../standard/product-heroes.ts)、[基础注册表](../standard/hero-registry.ts)和[扩展注册表](../standard/hero-pilot.ts)共同定义。界、谋、SP、势等前缀属于精确版本名称；不能去掉前缀后将不同版本合并。`msgs-*` 是图鉴精确版别标识，现有武将采用仓库内规则实现。

[P0 执行映射](p0/README.md)按版本列出每个初始与派生技能的实际执行顺序、读写、Effect 分支、源码和测试索引。实验桌与隔离试验另列。

## 玩家现在能做什么

| 项目 | 当前行为 | 实现与检查 |
| --- | --- | --- |
| 指定武将 | 从 79 个版本选择一个，显示技能后直接开局 | [选将界面](../ui/hero-picker.tsx) |
| 随机选将 | 从 25 个基础版本抽取候选 | [开局与保存](../ui/session.ts)的 `startProductTable` |
| 五人身份局 | 1 主公、1 忠臣、2 反贼、1 内奸；身份随机分配 | [身份规则](../standard/identity.ts) |
| 扩展武将对局 | 玩家使用所选扩展版，其他四席由基础武将 AI 组成；每个扩展版使用“25 基础 + 本版”的精确场景 | [pilotIdentity](../standard/hero-pilot.ts)、[startChosenProductTable](../ui/session.ts) |
| AI | 根据当前席位可见的合法动作和启发式评分决策，不读取对手私有手牌 | [机器人策略](../engine/bot.ts)、[玩家视图](../engine/view.ts) |
| 保存与恢复 | 按场景标识恢复同一规则场景，并从动作记录重放；支持产品指定版别 | [存档入口](../ui/session.ts)、[对局记录](../engine/match.ts) |
| 累计注册 | 独立冻结 54 个扩展版的完整属性、技能和顺序，防止新增内容覆盖旧版本 | [名单契约](../tests/pilot-roster-contract.ts) |

**当前还没有开放多个扩展版本同桌混编。** 这是一项真实的运行范围限制：场景构造限制单一扩展版本，部分技能状态也按单一持有者保存。扩大到任意组合，需要相应状态、交互时序和旧档兼容验证，不能只把 54 个版本全部塞进同一候选数组。

指定武将开局仍经过普通有效选将流程：最多尝试 256 个相邻 seed 寻找包含指定将的合法候选，然后正常提交选择，不在对局建立后替换武将。

## 已接入的验证范围

[产品武将测试](../tests/product-heroes.test.ts)为全部 79 版逐一检查五席开局、指定武将、身份配比、其他席位范围与序列化恢复；对全部 54 个扩展版本，还逐一运行普通自动策略到终局，并检查异步冷恢复。对应技能另有 [定向测试](../tests/)及 [Lean 源码](../formal/README.md)。

这些检查支持当前五人、单扩展场景的验收，不能自动推导任意武将组合或全部玩法正确。每次改动是否通过，以该提交实际完成的 CI 为准；不把历史分支的绿色结果替代当前累计树验证。

当前名单包含 40 个基础初始技能绑定、93 个扩展初始技能绑定，共 133 个角色与初始技能的绑定。这不是整个引擎机制数，也不包括局中获得的衍生技能。

## 基础 25 版

| 名称 | 版本键 | 势力 | 初始技能 |
| --- | --- | --- | --- |
| 曹操 | `msgs-458-classic` | 魏 | 奸雄、护驾 |
| 司马懿 | `msgs-1166-classic` | 魏 | 反馈、鬼才 |
| 夏侯惇 | `msgs-2017-classic` | 魏 | 刚烈 |
| 张辽 | `msgs-1931-classic` | 魏 | 突袭 |
| 许褚 | `msgs-679-classic` | 魏 | 裸衣 |
| 郭嘉 | `msgs-2047-classic` | 魏 | 天妒、遗计 |
| 甄姬 | `msgs-2027-classic` | 魏 | 倾国、洛神 |
| 刘备 | `msgs-141-classic` | 蜀 | 仁德、激将 |
| 关羽 | `msgs-228-classic` | 蜀 | 武圣 |
| 张飞 | `msgs-351-classic` | 蜀 | 咆哮 |
| 诸葛亮 | `msgs-359-classic` | 蜀 | 观星、空城 |
| 赵云 | `msgs-355-classic` | 蜀 | 龙胆 |
| 马超 | `msgs-363-classic` | 蜀 | 马术、铁骑 |
| 黄月英 | `msgs-367-classic` | 蜀 | 集智、奇才 |
| 孙权 | `msgs-2122-classic` | 吴 | 制衡、救援 |
| 甘宁 | `msgs-1016-classic` | 吴 | 奇袭 |
| 吕蒙 | `msgs-1932-classic` | 吴 | 克己 |
| 黄盖 | `msgs-1536-classic` | 吴 | 苦肉 |
| 周瑜 | `msgs-1416-classic` | 吴 | 英姿、反间 |
| 大乔 | `msgs-1379-classic` | 吴 | 国色、流离 |
| 陆逊 | `msgs-561-classic` | 吴 | 谦逊、连营 |
| 孙尚香 | `msgs-1602-classic` | 吴 | 结姻、枭姬 |
| 华佗 | `msgs-2136-classic` | 群 | 急救、青囊 |
| 吕布 | `msgs-2078-classic` | 群 | 无双 |
| 貂蝉 | `msgs-2086-classic` | 群 | 离间、闭月 |

## 扩展 54 版

| 名称 | 版本键 | 势力 | 初始技能 |
| --- | --- | --- | --- |
| 毛玠 | `msgs-2828-classic` | 魏 | 秉清 |
| 糜竺 | `msgs-2762-classic` | 蜀 | 资援、巨贾 |
| 马忠 | `msgs-3986-classic` | 蜀 | 抚蛮 |
| 界郭嘉 | `msgs-2048-classic` | 魏 | 天妒、遗计 |
| 界典韦 | `msgs-1065-classic` | 魏 | 强袭 |
| 界荀彧 | `msgs-2153-classic` | 魏 | 驱虎、节命 |
| 蒯越蒯良 | `msgs-3101-classic` | 魏 | 荐降、审时 |
| SP孙尚香 | `msgs-3004-classic` | 蜀 | 良助、返乡 |
| 邓芝 | `msgs-2797-classic` | 蜀 | 急盟、率言 |
| 赵统赵广 | `msgs-2468-classic` | 蜀 | 翊赞、龙渊 |
| 吴班 | `msgs-13406-classic` | 蜀 | 进讨 |
| 界吴懿 | `msgs-12409-classic` | 蜀 | 奔袭 |
| 谋郭攸之 | `msgs-17464-classic` | 蜀 | 裨阙、忠纯 |
| 界周仓 | `msgs-2973-classic` | 蜀 | 忠勇 |
| 羊祜 | `msgs-3670-classic` | 群 | 明伐、戎备 |
| 李通 | `msgs-3990-classic` | 魏 | 推锋 |
| 程昱 | `msgs-3998-classic` | 魏 | 设伏、贲育 |
| 戏志才 | `msgs-3956-classic` | 魏 | 天妒、先辅、筹策 |
| 杨修 | `msgs-4084-classic` | 魏 | 啖酪、鸡肋 |
| 杜畿 | `msgs-3776-classic` | 魏 | 安东、应势 |
| 钟会 | `msgs-263-classic` | 魏 | 权计、自立 |
| 谋马超 | `msgs-3521-classic` | 蜀 | 马术、铁骑 |
| 谋黄忠 | `msgs-3525-classic` | 蜀 | 烈弓 |
| 司马朗 | `msgs-3602-classic` | 魏 | 郡兵、去疾 |
| SP曹仁 | `msgs-3833-classic` | 魏 | 伪溃、励战 |
| SP蔡文姬 | `msgs-3807-classic` | 魏 | 陈情、默识 |
| SP庞德 | `msgs-2200-classic` | 魏 | 马术、决死 |
| 界张嶷 | `msgs-13237-classic` | 蜀 | 怃戎、矢志 |
| 裴秀 | `msgs-4367-classic` | 群 | 行图、爵制 |
| 王濬 | `msgs-4743-classic` | 群 | 筑舰、断索 |
| 马岱 | `msgs-1541-classic` | 蜀 | 马术、潜袭 |
| 吴懿 | `msgs-3345-classic` | 蜀 | 奔袭 |
| 曹昂 | `msgs-3439-classic` | 魏 | 慷忾 |
| 周仓 | `msgs-2938-classic` | 蜀 | 忠勇 |
| 谋夏侯惇 | `msgs-13676-classic` | 魏 | 刚烈、清俭 |
| 谋曹操 | `msgs-4647-classic` | 魏 | 奸雄、清正、护驾 |
| 曹仁 | `msgs-1990-classic` | 魏 | 据守 |
| 谋甄姬 | `msgs-12405-classic` | 魏 | 洛神、倾国 |
| 曹纯 | `msgs-2475-classic` | 魏 | 缮甲 |
| 郝昭 | `msgs-2611-classic` | 魏 | 镇骨 |
| 谋夏侯渊 | `msgs-14396-classic` | 魏 | 神速、整辎 |
| 郭淮 | `msgs-2846-classic` | 魏 | 精策 |
| 曹真 | `msgs-1642-classic` | 魏 | 司敌 |
| 满宠 | `msgs-3300-classic` | 魏 | 峻刑、御策 |
| 曹休 | `msgs-3170-classic` | 魏 | 千驹、倾袭 |
| 势娄圭 | `msgs-14393-classic` | 魏 | 灌沙、急御 |
| 韩浩史涣 | `msgs-2731-classic` | 魏 | 慎断、勇略 |
| 孙资刘放 | `msgs-1532-classic` | 魏 | 瑰藻、讥谀 |
| 陈群 | `msgs-3338-classic` | 魏 | 定品、法恩 |
| 杨阜 | `msgs-3664-classic` | 魏 | 借兵、扞难 |
| 牵招 | `msgs-12848-classic` | 魏 | 势吓、镇抚 |
| 界马岱 | `msgs-1556-classic` | 蜀 | 马术、潜袭 |
| 乐进 | `msgs-2224-classic` | 魏 | 骁果 |
| 毌丘俭 | `msgs-3120-classic` | 魏 | 征荣、鸿举 |

## 历史实现如何保留和继续接入

[候选源码索引](consolidation/pending-heroes.json)记录了 **97 个旧分支武将规则或局部模型、6 个主线私有模型、10 个 PVE 敌人**，均不在上述 79 版名单中。这些记录用于恢复和继续开发，不能相加当作当前可玩数量。完整保留的方法见[分支整合说明](consolidation/README.md)。

这些候选不是同一完成度。有的只有局部动作模型，有的已有独立整局，有的完成了特定来源或时序的证明。以下是已查阅原始证据的代表性例子；本节不表示重新运行了全部候选的历史测试。

| 候选 | 已有成果 | 进入当前 MVP 前的实际缺口 | 原始证据 |
| --- | --- | --- | --- |
| 王甫赵累 `msgs-570-classic` | 五人身份候选；两个完整局 311 / 318 步，选项及恢复有证据 | 旧 52 版基线；复杂致死、自伤、链传和同窗顺序未验；须迁入当前累计树并补产品入口、恢复、规则验证 | [五人候选说明](https://github.com/Hubujiu/OpenSha/blob/c866a40125ac759bfe25299c437447be23822ca8/docs/tasks/hero-bundles/msgs-570-formal-candidate.md) |
| SP贾诩 `msgs-1190-classic` | 三项部分机制组合试验、两种先后顺序 | 反向顺序缺 Lean；闪电转移、其他拥嫡授予及救援后来源等仍未闭环；尚非整将注册 | [组合回执](https://github.com/Hubujiu/OpenSha/blob/750882f101b5ce53e8f09cb36b6d7e89bf91d843/docs/tasks/sp-jiaxu-combined-host-receipt.json) |
| 钟繇 `msgs-2593-classic` | 52 份特定范围的运行与 Lean 回放兼容证据 | 独立未注册试验；窄来源、代理支付的通过不代表通用合法性或累计身份接入 | [局部兼容回执](https://github.com/Hubujiu/OpenSha/blob/dd6efdffc168623c6e2824da29724bee36902073/docs/tasks/hero-bundles/Zhong-Integrated-52-Replay-Green-Partial-Receipt.json) |
| 向宠 `msgs-2890-classic` | 指定装备来源、真实整局 1,180 步增量证据 | 冰剑多牌损失、宝物载荷、代理响应和复杂时序仍缺；没有当前标准累计 CI | [装备来源回执](https://github.com/Hubujiu/OpenSha/blob/a739a320915bdb466cab65220614f81a808ae57b/docs/tasks/xiangchong-native-gear-targeted-verification.json) |
| 经典张嶷 `msgs-3369-classic` | 矢志、怃戎及青龙偃月刀多个真实分支 | 窄直接路径证据之外的交互、正式注册和当前累计兼容未闭环 | [青龙分支回执](https://github.com/Hubujiu/OpenSha/blob/da5e5e123ae669b2e9e553660cf05ba3117c722b/tools/classic-zhangni-shizhi-preflight/blade-typed-receipt.md) |
| 司马师 `msgs-2211-classic` | 景略与非主公目标败移试验 | 涉及主公目标的败移未实现，不能宣称完整角色 | [非主公目标回执](https://github.com/Hubujiu/OpenSha/blob/25a9ac87099c63b28ab3cfe88897052570d7c2be/docs/tasks/baiyi-nonlord-host-receipt.json) |
| 马钧 `msgs-2457-classic` | 精械多装备、救援等局部机制 | 候选仍有实际身份回归失败对比；多项独立装备试验不等于完整武将累计接入 | [候选提交](https://github.com/Hubujiu/OpenSha/commit/b64c4f58f57f9f4dc72a40e7ab89a9cb10ea8865) |
| 界王基 `msgs-17025-classic` | 隔离五人局、合法菜单和恢复证据 | 旧 50 版基线；多人蓄力分配、看手牌后能否弃装备的规则边界未闭环；没有混合蓄力角色验证 | [菜单边界记录](https://github.com/Hubujiu/OpenSha/blob/9f5d04a954d15af51fc56da2fea9ecbfd383fdf9/docs/tasks/hero-bundles/candidates/wang-menu.md) |

即使 MVP 暂时复用通用画面和非语音反馈，这些实际规则、时序与累计兼容缺口仍需解决。是否采用界面和美术方案，以当前主线和最新产品决策为准；旧候选不重新引入多套产品方向。

### 六个主线私有模型

| 模型 | 所在模块 | 同模块已开放版本 |
| --- | --- | --- |
| 胡金定、诸葛果 | [h108c.ts](../engine/abilities/h108c.ts) | 赵统赵广 |
| 傅佥、谯周 | [h108b.ts](../engine/abilities/h108b.ts) | 邓芝 |
| 周群、傅肜 | [h108a.ts](../engine/abilities/h108a.ts) | SP孙尚香 |

这些模块已经有独立绑定函数、状态与定向测试，但六个未开放版本尚未进入正式 `pilotKeys` 与 Lean `pilotRoster`。其部分保存辅助函数依赖已经可信的私有对局快照，不能等同产品普通读档的完整接线。这些文件同时承载已开放角色，不能整文件删除。

## MVP 采用范围与后续顺序

本轮采用：**最新主线 UI、五人单机身份局、25 基础 + 54 扩展的统一指定选将、四席 AI、本地保存恢复和终局，验证 Windows 与 Web 交付**。基础随机选将继续可用。

后续新增分为两个独立目标：

1. **多个扩展同桌。** 扩展当前单版本场景及单持有者状态，处理真实组合交互与旧档兼容，再开放对应选将。
2. **更多历史候选进入产品。** 优先迁入已有真实五人局证据的候选，在当前累计树补齐明确缺口，追加正式注册并运行产品与规则验证。

其他模式、联网对战和全部历史候选不阻塞当前最小 MVP。保留其源码索引，按后续产品目标继续；已有 79 个正式接入版本持续留在 MVP。
