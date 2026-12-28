# 技能与底层能力库存

> 由 `node tools/ability-inventory/index.mjs --write` 生成。完整逐技能、逐 Effect、声明位置、生产位置与分派引用位于同目录的 `ability-inventory.json`。

## 可重跑核验

```sh
npm ci --prefix tools/ability-inventory --ignore-scripts
node tools/ability-inventory/index.mjs --check
node --test tools/ability-inventory/index.test.mjs
```

`--check` 重新解析实际 TypeScript 图并比较快照，任何来源、类型、映射或未解析项变化均需重新生成并审阅。不会执行仓库模块或使用正则替代类型求解。

## 当前库存

| 项目 | 数量 |
| --- | ---: |
| 运行时/内容源文件 | 252 |
| Effect kind | 160 |
| Effect 结构形态（按 kind 分组后） | 328 |
| 统一原子目录 | 12 |
| 产品武将版本 | 79 |
| 产品初始技能槽位 | 133 |
| 已声明 DSL / 混合 / 原生技能 | 10 / 1 / 122 |
| 训练武将 / 其中 probes | 93 / 60 |
| probes 精确绑定键 | 126 |
| 训练初始技能槽位 | 178 |
| 衍生授予边 / 唯一衍生键 | 15 / 15 |
| 原生查询中的未分类候选值（不计为技能） | 21 |
| 已知运行时技能键合计 | 278 |
| 未定位类型化分派引用的 Effect | 0 |
| 没有静态可达 Effect 构造的技能键 | 83 |
| 含原生宿主调用证据的技能键 | 236 |
| 含状态/容器修改候选的技能键 | 232 |
| 有未解析映射事项 / 未定位可执行入口 | 37 / 22 |

技能槽位、精确绑定键、同名技能和武将版本是不同计数单位，不能相加。训练内容不是产品选将池。原生 has(p, e.name) 一类查询参数的联合类型可能同时含“发动”“补牌”等内部步骤名；这些值列为未分类候选，不冒充新增技能。

## 原子目录到原生后端

| 能力 | DSL 操作 | 直接降级到 Effect | 边界 |
| --- | --- | --- | --- |
| card.draw | draw | draw | Native draw, shuffle, and resulting windows remain host obligations. |
| health.recover | heal | heal | Exact accepted health deltas; rescue and reactions are separate windows. |
| health.damage | damage | damage | Damage modifiers, prevention, and source meaning require their own contracts. |
| health.lose | loseHp | loseHp | Direct HP loss is distinct from damage and does not invent damage triggers. |
| health.max | loseMaxHp | loseMaxHp | Only max-HP loss is expressible by this operation. |
| turn.extra | extraTurn | extraTurn | The existing host suppresses extra turns requested during an extra turn. |
| card.takeJudgement | takeJudgement | gain | Only the current resolved judgement card, while still in processing. |
| mark.write | mark | 由解释器控制或纯查询实现 | Owner-scoped Boolean mark with the current rule ID, reset by the host turn boundary. |
| event.announce | announce | logSkill | Caption-only skill event; it does not grant a skill. |
| event.signal | signal | 由解释器控制或纯查询实现 | Closed signal namespace; active owner/rule keys cannot re-enter. |
| choice.request | ask | 由解释器控制或纯查询实现 | Binary owner choice; card selection and simultaneous hidden choices are not included. |
| rule.modify | modifier | 由解释器控制或纯查询实现 | Enumerated pure queries and validated edits; an unlimited quota is distinct from every finite bound, and an explicit upper bound still applies. |

上述对应来自 `engine/atomic/lower.ts` 的 AST 分支。它只说明某个已检查 DSL 操作可以调用既有后端，所有 Effect 仍标记为 `legacy/native`。原子能力目录数量不代表这些原生实现已被通用契约取代。

## 产品技能到 Effect 的映射

| 武将版本 | 技能键 | 实现声明 | Effect / 宿主调用 / 修改候选数 |
| --- | --- | --- | ---: |
| 曹操 (msgs-458-classic) | 奸雄 | legacy/native | 9 / 9 / 17 |
| 曹操 (msgs-458-classic) | 护驾 | legacy/native | 2 / 4 / 1 |
| 司马懿 (msgs-1166-classic) | 反馈 | legacy/native | 7 / 9 / 17 |
| 司马懿 (msgs-1166-classic) | 鬼才 | legacy/native | 4 / 14 / 6 |
| 夏侯惇 (msgs-2017-classic) | 刚烈 | legacy/native | 12 / 12 / 20 |
| 张辽 (msgs-1931-classic) | 突袭 | legacy/native | 9 / 17 / 10 |
| 许褚 (msgs-679-classic) | 裸衣 | legacy/native | 13 / 21 / 18 |
| 郭嘉 (msgs-2047-classic) | 天妒 | legacy/native | 1 / 2 / 0 |
| 郭嘉 (msgs-2047-classic) | 遗计 | legacy/native | 9 / 8 / 18 |
| 甄姬 (msgs-2027-classic) | 倾国 | legacy/native | 0 / 3 / 1 |
| 甄姬 (msgs-2027-classic) | 洛神 | legacy/native | 6 / 3 / 6 |
| 刘备 (msgs-141-classic) | 仁德 | legacy/native | 29 / 104 / 51 |
| 刘备 (msgs-141-classic) | 激将 | legacy/native | 5 / 8 / 3 |
| 关羽 (msgs-228-classic) | 武圣 | legacy/native | 0 / 1 / 1 |
| 张飞 (msgs-351-classic) | 咆哮 | dsl | 0 / 0 / 0 |
| 诸葛亮 (msgs-359-classic) | 观星 | legacy/native | 6 / 16 / 12 |
| 诸葛亮 (msgs-359-classic) | 空城 | legacy/native | 4 / 23 / 3 |
| 赵云 (msgs-355-classic) | 龙胆 | legacy/native | 0 / 3 / 2 |
| 马超 (msgs-363-classic) | 马术 | dsl | 0 / 2 / 2 |
| 马超 (msgs-363-classic) | 铁骑 | legacy/native | 4 / 11 / 17 |
| 黄月英 (msgs-367-classic) | 集智 | dsl | 4 / 2 / 3 |
| 黄月英 (msgs-367-classic) | 奇才 | legacy/native | 0 / 21 / 0 |
| 孙权 (msgs-2122-classic) | 制衡 | legacy/native | 30 / 110 / 58 |
| 孙权 (msgs-2122-classic) | 救援 | legacy/native | 0 / 2 / 0 |
| 甘宁 (msgs-1016-classic) | 奇袭 | legacy/native | 2 / 3 / 6 |
| 吕蒙 (msgs-1932-classic) | 克己 | legacy/native | 3 / 0 / 1 |
| 黄盖 (msgs-1536-classic) | 苦肉 | legacy/native | 29 / 102 / 51 |
| 周瑜 (msgs-1416-classic) | 英姿 | dsl | 0 / 0 / 0 |
| 周瑜 (msgs-1416-classic) | 反间 | legacy/native | 29 / 102 / 51 |
| 大乔 (msgs-1379-classic) | 国色 | legacy/native | 0 / 1 / 1 |
| 大乔 (msgs-1379-classic) | 流离 | legacy/native | 3 / 5 / 1 |
| 陆逊 (msgs-561-classic) | 谦逊 | legacy/native | 0 / 21 / 0 |
| 陆逊 (msgs-561-classic) | 连营 | dsl | 0 / 0 / 0 |
| 孙尚香 (msgs-1602-classic) | 结姻 | legacy/native | 29 / 102 / 51 |
| 孙尚香 (msgs-1602-classic) | 枭姬 | dsl | 1 / 4 / 2 |
| 华佗 (msgs-2136-classic) | 急救 | legacy/native | 0 / 1 / 1 |
| 华佗 (msgs-2136-classic) | 青囊 | legacy/native | 1 / 20 / 3 |
| 吕布 (msgs-2078-classic) | 无双 | legacy/native | 4 / 4 / 8 |
| 貂蝉 (msgs-2086-classic) | 离间 | legacy/native | 29 / 102 / 51 |
| 貂蝉 (msgs-2086-classic) | 闭月 | dsl | 0 / 0 / 0 |
| 毛玠 (msgs-2828-classic) | msgs-2828-classic/sk-2829 | legacy/native | 0 / 0 / 0 |
| 糜竺 (msgs-2762-classic) | msgs-2762-classic/sk-2772 | legacy/native | 0 / 8 / 2 |
| 糜竺 (msgs-2762-classic) | msgs-2762-classic/sk-2773 | legacy/native | 0 / 0 / 0 |
| 马忠 (msgs-3986-classic) | msgs-3986-classic/sk-3987 | legacy/native | 0 / 7 / 3 |
| 界郭嘉 (msgs-2048-classic) | msgs-2048-classic/sk-3570 | legacy/native | 1 / 1 / 1 |
| 界郭嘉 (msgs-2048-classic) | msgs-2048-classic/sk-3572 | legacy/native | 3 / 6 / 5 |
| 界典韦 (msgs-1065-classic) | msgs-1065-classic/sk-4656 | legacy/native | 4 / 6 / 4 |
| 界荀彧 (msgs-2153-classic) | msgs-2153-classic/sk-4658 | legacy/native | 4 / 14 / 6 |
| 界荀彧 (msgs-2153-classic) | msgs-2153-classic/sk-4660 | legacy/native | 2 / 3 / 5 |
| 蒯越蒯良 (msgs-3101-classic) | msgs-3101-classic/sk-3102 | legacy/native | 3 / 3 / 2 |
| 蒯越蒯良 (msgs-3101-classic) | msgs-3101-classic/sk-3103 | legacy/native | 4 / 6 / 10 |
| SP孙尚香 (msgs-3004-classic) | msgs-3004-classic/sk-3641 | legacy/native | 0 / 0 / 1 |
| SP孙尚香 (msgs-3004-classic) | msgs-3004-classic/sk-3642 | legacy/native | 0 / 9 / 1 |
| 邓芝 (msgs-2797-classic) | msgs-2797-classic/sk-2833 | legacy/native | 0 / 0 / 0 |
| 邓芝 (msgs-2797-classic) | msgs-2797-classic/sk-2834 | legacy/native | 0 / 0 / 0 |
| 赵统赵广 (msgs-2468-classic) | msgs-2468-classic/sk-2469 | legacy/native | 0 / 3 / 1 |
| 赵统赵广 (msgs-2468-classic) | msgs-2468-classic/sk-2470 | legacy/native | 0 / 0 / 0 |
| 吴班 (msgs-13406-classic) | msgs-13406-classic/sk-13408 | hybrid | 0 / 0 / 3 |
| 界吴懿 (msgs-12409-classic) | msgs-12409-classic/sk-12410 | legacy/native | 6 / 14 / 24 |
| 谋郭攸之 (msgs-17464-classic) | msgs-17464-classic/sk-17496 | legacy/native | 1 / 7 / 6 |
| 谋郭攸之 (msgs-17464-classic) | msgs-17464-classic/sk-17498 | legacy/native | 0 / 0 / 0 |
| 界周仓 (msgs-2973-classic) | msgs-2973-classic/sk-4835 | legacy/native | 2 / 9 / 17 |
| 羊祜 (msgs-3670-classic) | msgs-3670-classic/sk-3674 | legacy/native | 8 / 26 / 29 |
| 羊祜 (msgs-3670-classic) | msgs-3670-classic/sk-3676 | legacy/native | 1 / 12 / 2 |
| 李通 (msgs-3990-classic) | msgs-3990-classic/sk-3991 | legacy/native | 0 / 0 / 0 |
| 程昱 (msgs-3998-classic) | msgs-3998-classic/sk-3999 | legacy/native | 0 / 0 / 0 |
| 程昱 (msgs-3998-classic) | msgs-3998-classic/sk-4000 | legacy/native | 0 / 0 / 0 |
| 戏志才 (msgs-3956-classic) | msgs-3956-classic/sk-3962 | legacy/native | 3 / 1 / 5 |
| 戏志才 (msgs-3956-classic) | msgs-3956-classic/sk-3963 | legacy/native | 3 / 1 / 5 |
| 戏志才 (msgs-3956-classic) | msgs-3956-classic/sk-3964 | legacy/native | 3 / 1 / 5 |
| 杨修 (msgs-4084-classic) | msgs-4084-classic/sk-4085 | legacy/native | 0 / 1 / 2 |
| 杨修 (msgs-4084-classic) | msgs-4084-classic/sk-4086 | legacy/native | 0 / 1 / 2 |
| 杜畿 (msgs-3776-classic) | msgs-3776-classic/sk-3777 | legacy/native | 0 / 0 / 0 |
| 杜畿 (msgs-3776-classic) | msgs-3776-classic/sk-3778 | legacy/native | 0 / 6 / 3 |
| 钟会 (msgs-263-classic) | msgs-263-classic/sk-264 | legacy/native | 0 / 2 / 2 |
| 钟会 (msgs-263-classic) | msgs-263-classic/sk-265 | legacy/native | 2 / 11 / 3 |
| 谋马超 (msgs-3521-classic) | msgs-3521-classic/sk-3522 | dsl | 0 / 0 / 0 |
| 谋马超 (msgs-3521-classic) | msgs-3521-classic/sk-3523 | legacy/native | 0 / 0 / 0 |
| 谋黄忠 (msgs-3525-classic) | msgs-3525-classic/sk-3527 | legacy/native | 0 / 0 / 0 |
| 司马朗 (msgs-3602-classic) | msgs-3602-classic/sk-3609 | legacy/native | 2 / 2 / 2 |
| 司马朗 (msgs-3602-classic) | msgs-3602-classic/sk-3610 | legacy/native | 4 / 12 / 8 |
| SP曹仁 (msgs-3833-classic) | msgs-3833-classic/sk-3845 | legacy/native | 2 / 14 / 8 |
| SP曹仁 (msgs-3833-classic) | msgs-3833-classic/sk-3848 | legacy/native | 3 / 15 / 9 |
| SP蔡文姬 (msgs-3807-classic) | msgs-3807-classic/sk-3808 | legacy/native | 1 / 1 / 1 |
| SP蔡文姬 (msgs-3807-classic) | msgs-3807-classic/sk-3809 | legacy/native | 0 / 0 / 0 |
| SP庞德 (msgs-2200-classic) | msgs-2200-classic/sk-2201 | dsl | 0 / 0 / 0 |
| SP庞德 (msgs-2200-classic) | msgs-2200-classic/sk-2202 | legacy/native | 2 / 11 / 2 |
| 界张嶷 (msgs-13237-classic) | msgs-13237-classic/sk-13244 | legacy/native | 4 / 10 / 11 |
| 界张嶷 (msgs-13237-classic) | msgs-13237-classic/sk-13241 | legacy/native | 0 / 1 / 0 |
| 裴秀 (msgs-4367-classic) | msgs-4367-classic/sk-4369 | legacy/native | 1 / 1 / 4 |
| 裴秀 (msgs-4367-classic) | msgs-4367-classic/sk-4368 | legacy/native | 1 / 8 / 2 |
| 王濬 (msgs-4743-classic) | msgs-4743-classic/sk-4744 | legacy/native | 3 / 24 / 5 |
| 王濬 (msgs-4743-classic) | msgs-4743-classic/sk-4745 | legacy/native | 3 / 24 / 5 |
| 马岱 (msgs-1541-classic) | msgs-1541-classic/sk-1539 | dsl | 0 / 0 / 0 |
| 马岱 (msgs-1541-classic) | msgs-1541-classic/sk-1540 | legacy/native | 0 / 2 / 2 |
| 吴懿 (msgs-3345-classic) | msgs-3345-classic/sk-3346 | legacy/native | 0 / 3 / 3 |
| 曹昂 (msgs-3439-classic) | msgs-3439-classic/sk-3440 | legacy/native | 0 / 1 / 2 |
| 周仓 (msgs-2938-classic) | msgs-2938-classic/sk-2971 | legacy/native | 0 / 1 / 2 |
| 谋夏侯惇 (msgs-13676-classic) | msgs-13676-classic/sk-13702 | legacy/native | 0 / 0 / 0 |
| 谋夏侯惇 (msgs-13676-classic) | msgs-13676-classic/sk-13704 | legacy/native | 0 / 0 / 0 |
| 谋曹操 (msgs-4647-classic) | msgs-4647-classic/sk-4644 | legacy/native | 3 / 14 / 12 |
| 谋曹操 (msgs-4647-classic) | msgs-4647-classic/sk-4645 | legacy/native | 4 / 14 / 13 |
| 谋曹操 (msgs-4647-classic) | msgs-4647-classic/sk-4646 | legacy/native | 2 / 2 / 3 |
| 曹仁 (msgs-1990-classic) | msgs-1990-classic/sk-1991 | legacy/native | 2 / 4 / 1 |
| 谋甄姬 (msgs-12405-classic) | msgs-12405-classic/sk-12406 | legacy/native | 1 / 9 / 4 |
| 谋甄姬 (msgs-12405-classic) | msgs-12405-classic/sk-12407 | legacy/native | 0 / 2 / 0 |
| 曹纯 (msgs-2475-classic) | msgs-2475-classic/sk-2476 | legacy/native | 3 / 13 / 6 |
| 郝昭 (msgs-2611-classic) | msgs-2611-classic/sk-2649 | legacy/native | 1 / 2 / 1 |
| 谋夏侯渊 (msgs-14396-classic) | msgs-14396-classic/sk-14402 | legacy/native | 2 / 9 / 7 |
| 谋夏侯渊 (msgs-14396-classic) | msgs-14396-classic/sk-14401 | legacy/native | 1 / 5 / 0 |
| 郭淮 (msgs-2846-classic) | msgs-2846-classic/sk-2847 | legacy/native | 0 / 5 / 3 |
| 曹真 (msgs-1642-classic) | msgs-1642-classic/sk-1664 | legacy/native | 0 / 0 / 0 |
| 满宠 (msgs-3300-classic) | msgs-3300-classic/sk-3301 | legacy/native | 4 / 35 / 18 |
| 满宠 (msgs-3300-classic) | msgs-3300-classic/sk-3302 | legacy/native | 0 / 1 / 2 |
| 曹休 (msgs-3170-classic) | msgs-3170-classic/sk-3173 | legacy/native | 0 / 0 / 0 |
| 曹休 (msgs-3170-classic) | msgs-3170-classic/sk-3174 | legacy/native | 0 / 0 / 0 |
| 势娄圭 (msgs-14393-classic) | msgs-14393-classic/sk-14394 | legacy/native | 0 / 21 / 5 |
| 势娄圭 (msgs-14393-classic) | msgs-14393-classic/sk-14395 | legacy/native | 1 / 15 / 10 |
| 韩浩史涣 (msgs-2731-classic) | msgs-2731-classic/sk-2746 | legacy/native | 0 / 0 / 0 |
| 韩浩史涣 (msgs-2731-classic) | msgs-2731-classic/sk-2747 | legacy/native | 0 / 0 / 0 |
| 孙资刘放 (msgs-1532-classic) | msgs-1532-classic/sk-1549 | legacy/native | 2 / 1 / 2 |
| 孙资刘放 (msgs-1532-classic) | msgs-1532-classic/sk-1550 | legacy/native | 2 / 12 / 4 |
| 陈群 (msgs-3338-classic) | msgs-3338-classic/sk-3339 | legacy/native | 3 / 25 / 14 |
| 陈群 (msgs-3338-classic) | msgs-3338-classic/sk-3340 | legacy/native | 2 / 2 / 3 |
| 杨阜 (msgs-3664-classic) | msgs-3664-classic/sk-3667 | legacy/native | 0 / 12 / 6 |
| 杨阜 (msgs-3664-classic) | msgs-3664-classic/sk-3668 | legacy/native | 1 / 6 / 5 |
| 牵招 (msgs-12848-classic) | msgs-12848-classic/sk-12853 | legacy/native | 1 / 9 / 8 |
| 牵招 (msgs-12848-classic) | msgs-12848-classic/sk-12854 | legacy/native | 0 / 4 / 4 |
| 界马岱 (msgs-1556-classic) | msgs-1556-classic/sk-4778 | legacy/native | 0 / 2 / 2 |
| 界马岱 (msgs-1556-classic) | msgs-1556-classic/sk-4780 | legacy/native | 0 / 2 / 2 |
| 乐进 (msgs-2224-classic) | msgs-2224-classic/sk-2227 | legacy/native | 5 / 3 / 4 |
| 毌丘俭 (msgs-3120-classic) | msgs-3120-classic/sk-3121 | legacy/native | 1 / 9 / 3 |
| 毌丘俭 (msgs-3120-classic) | msgs-3120-classic/sk-3122 | legacy/native | 3 / 19 / 6 |

逐技能的候选 Effect 列表、绑定引用、可执行入口、宿主调用和状态修改位置保留在 JSON。解析覆盖导入常量、绑定对象 key、数组 map、解构及有限纯数据工厂；宽泛联合类型中的所有字符串不会自动视为技能入口。

映射选取最近的 if/case 语法区域并跟随可解析的局部/能力辅助函数；通用引擎函数保留为宿主调用边界，以免把整个调度器的 Effect 集合归到一个技能上。分支内部仍不做路径或参数求值，成员写入也可能是局部容器，因此这些都是可审阅候选。数据工厂的验证分支不会执行，提取键不代表通过运行时准入。

### 代表性追踪

| 精确技能键 | Effect 候选 | 代表性原生证据 |
| --- | --- | --- |
| msgs-13406-classic/sk-13408 | 0（并不等于无行为） | g.turn.flags, u.unanswerable, u.bonus |
| msgs-2846-classic/sk-2847 | 0（并不等于无行为） | engine/zones.ts:draw, engine/triggers.ts:dispatch |
| msgs-1990-classic/sk-1991 | draw, pilot | engine/status.ts:statusChange |

## Effect 类型总表

| kind | 声明模块 | 生产位置数 | 分派引用数 | 状态 |
| --- | --- | ---: | ---: | --- |
| ability | engine/abilities/jobs.ts | 19 | 1 | dispatch-reference-found |
| afterDamage | engine/model.ts | 1 | 4 | dispatch-reference-found |
| apply | engine/model.ts | 1 | 1 | dispatch-reference-found |
| applyDamage | engine/model.ts | 11 | 1 | dispatch-reference-found |
| assist | engine/model.ts | 1 | 1 | dispatch-reference-found |
| attack | engine/model.ts | 4 | 1 | dispatch-reference-found |
| authority | engine/abilities/authority.ts | 7 | 1 | dispatch-reference-found |
| bequeath | engine/model.ts | 2 | 1 | dispatch-reference-found |
| bingqing | engine/abilities/msgs-2828.ts | 1 | 1 | dispatch-reference-found |
| blackPair | engine/model.ts | 2 | 1 | dispatch-reference-found |
| bluff | engine/abilities/bluff.ts | 5 | 3 | dispatch-reference-found |
| borrow | engine/model.ts | 6 | 1 | dispatch-reference-found |
| bus | engine/model.ts | 1 | 3 | dispatch-reference-found |
| cai | engine/abilities/cai-pilot.ts | 7 | 3 | dispatch-reference-found |
| camp | engine/abilities/camp.ts | 2 | 1 | dispatch-reference-found |
| cancel | engine/model.ts | 2 | 1 | dispatch-reference-found |
| cao | engine/abilities/cao-pilot.ts | 4 | 2 | dispatch-reference-found |
| caoAng | engine/abilities/caoang.ts | 5 | 1 | dispatch-reference-found |
| caoXiu | engine/abilities/h4b-cao-xiu.ts | 1 | 2 | dispatch-reference-found |
| chain | engine/abilities/chain.ts | 5 | 1 | dispatch-reference-found |
| charge | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| chen | engine/abilities/h4b-chen.ts | 2 | 1 | dispatch-reference-found |
| chun | engine/abilities/h4b-chun.ts | 4 | 2 | dispatch-reference-found |
| clearDelay | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| closeDrink | engine/model.ts | 1 | 1 | dispatch-reference-found |
| closeOrders | engine/model.ts | 1 | 2 | dispatch-reference-found |
| cohortAmbush | engine/model.ts | 1 | 2 | dispatch-reference-found |
| collectSlash | engine/abilities/loyalty-window.ts | 1 | 2 | dispatch-reference-found |
| commitPlay | engine/model.ts | 2 | 1 | dispatch-reference-found |
| control | engine/abilities/control.ts | 11 | 1 | dispatch-reference-found |
| counsel | engine/abilities/counsel.ts | 5 | 1 | dispatch-reference-found |
| counter | engine/model.ts | 5 | 2 | dispatch-reference-found |
| damage | engine/model.ts | 21 | 3 | dispatch-reference-found |
| deathChoice | engine/abilities/pang-pilot.ts | 1 | 2 | dispatch-reference-found |
| defiance | engine/abilities/defiance.ts | 2 | 1 | dispatch-reference-found |
| deng | engine/abilities/deng.ts | 3 | 1 | dispatch-reference-found |
| discard | engine/model.ts | 14 | 1 | dispatch-reference-found |
| distress | engine/model.ts | 3 | 3 | dispatch-reference-found |
| draw | engine/model.ts | 19 | 1 | dispatch-reference-found |
| duel | engine/model.ts | 6 | 1 | dispatch-reference-found |
| dz | engine/abilities/du-zhong.ts | 5 | 2 | dispatch-reference-found |
| economy | engine/abilities/economy.ts | 8 | 1 | dispatch-reference-found |
| endurance | engine/abilities/endurance.ts | 8 | 2 | dispatch-reference-found |
| evade | engine/model.ts | 5 | 1 | dispatch-reference-found |
| execution | engine/abilities/sentence.ts | 1 | 1 | dispatch-reference-found |
| extraTurn | engine/model.ts | 3 | 2 | dispatch-reference-found |
| flag | engine/model.ts | 6 | 1 | dispatch-reference-found |
| fleetCommit | engine/model.ts | 1 | 1 | dispatch-reference-found |
| forecast | engine/abilities/weather.ts | 1 | 1 | dispatch-reference-found |
| four | engine/abilities/four.ts | 9 | 1 | dispatch-reference-found |
| gain | engine/model.ts | 12 | 3 | dispatch-reference-found |
| gift | engine/model.ts | 17 | 1 | dispatch-reference-found |
| grantCommit | engine/model.ts | 1 | 1 | dispatch-reference-found |
| guan | engine/abilities/guan.ts | 1 | 1 | dispatch-reference-found |
| guess | engine/model.ts | 1 | 1 | dispatch-reference-found |
| guo | engine/abilities/guo-pilot.ts | 9 | 2 | dispatch-reference-found |
| h207 | engine/abilities/h207.ts | 3 | 1 | dispatch-reference-found |
| h4 | engine/abilities/h4-pilot.ts | 1 | 1 | dispatch-reference-found |
| h4a | engine/abilities/h4a.ts | 2 | 1 | dispatch-reference-found |
| h4b2 | engine/abilities/kuai.ts | 2 | 1 | dispatch-reference-found |
| han | engine/abilities/h4b-han.ts | 6 | 1 | dispatch-reference-found |
| hao | engine/abilities/h4b-hao.ts | 4 | 1 | dispatch-reference-found |
| heal | engine/model.ts | 10 | 1 | dispatch-reference-found |
| helped | engine/model.ts | 2 | 1 | dispatch-reference-found |
| hit | engine/model.ts | 4 | 1 | dispatch-reference-found |
| honor | engine/abilities/honor.ts | 6 | 1 | dispatch-reference-found |
| ice | engine/model.ts | 1 | 1 | dispatch-reference-found |
| inquiry | engine/abilities/inquiry.ts | 3 | 1 | dispatch-reference-found |
| insight | engine/model.ts | 2 | 1 | dispatch-reference-found |
| insist | engine/abilities/vows.ts | 1 | 1 | dispatch-reference-found |
| inspection | engine/abilities/inspection.ts | 4 | 1 | dispatch-reference-found |
| invasionEnd | engine/abilities/invasion.ts | 1 | 3 | dispatch-reference-found |
| jieDai | engine/abilities/h2-jie-dai.ts | 3 | 2 | dispatch-reference-found |
| judge | engine/model.ts | 1 | 2 | dispatch-reference-found |
| judgeResult | engine/model.ts | 1 | 1 | dispatch-reference-found |
| judgeReward | engine/model.ts | 1 | 1 | dispatch-reference-found |
| judgeStart | engine/model.ts | 15 | 1 | dispatch-reference-found |
| launch | engine/model.ts | 9 | 2 | dispatch-reference-found |
| lc | engine/abilities/li-cheng.ts | 4 | 1 | dispatch-reference-found |
| legacy | engine/abilities/awakening.ts | 12 | 1 | dispatch-reference-found |
| logSkill | engine/model.ts | 13 | 2 | dispatch-reference-found |
| loseHp | engine/model.ts | 10 | 1 | dispatch-reference-found |
| loseMaxHp | engine/model.ts | 12 | 2 | dispatch-reference-found |
| lou | engine/abilities/lou-runtime.ts | 1 | 2 | dispatch-reference-found |
| loyalty | engine/abilities/loyalty-window.ts | 5 | 2 | dispatch-reference-found |
| maneuver | engine/abilities/maneuvers.ts | 4 | 1 | dispatch-reference-found |
| march | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| market | engine/model.ts | 1 | 2 | dispatch-reference-found |
| mask | engine/abilities/masks.ts | 7 | 1 | dispatch-reference-found |
| matching | engine/abilities/deposits.ts | 1 | 1 | dispatch-reference-found |
| miss | engine/model.ts | 2 | 2 | dispatch-reference-found |
| mission | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| mouCao | engine/abilities/h4b-mou-cao.ts | 14 | 3 | dispatch-reference-found |
| next | engine/model.ts | 1 | 2 | dispatch-reference-found |
| payment | engine/abilities/payment.ts | 1 | 1 | dispatch-reference-found |
| perform | engine/model.ts | 2 | 1 | dispatch-reference-found |
| phase | engine/model.ts | 7 | 2 | dispatch-reference-found |
| phaseBody | engine/model.ts | 1 | 3 | dispatch-reference-found |
| phaseHooks | engine/phase-hooks.ts | 1 | 1 | dispatch-reference-found |
| pilot | engine/abilities/pilot-windows.ts | 2 | 2 | dispatch-reference-found |
| privateCompare | engine/abilities/h2-yang-compare.ts | 2 | 1 | dispatch-reference-found |
| provision | engine/abilities/provisions.ts | 11 | 2 | dispatch-reference-found |
| qianCompare | engine/abilities/h2-qian.ts | 2 | 1 | dispatch-reference-found |
| qianShield | engine/abilities/h2-qian.ts | 1 | 2 | dispatch-reference-found |
| rage | engine/abilities/rage.ts | 5 | 1 | dispatch-reference-found |
| raidAim | engine/abilities/raid-window.ts | 3 | 2 | dispatch-reference-found |
| raidFinish | engine/abilities/raid-window.ts | 1 | 2 | dispatch-reference-found |
| raidPay | engine/abilities/raid-window.ts | 3 | 3 | dispatch-reference-found |
| recon | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| redraw | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| replaceJudge | engine/model.ts | 3 | 1 | dispatch-reference-found |
| request | engine/model.ts | 4 | 1 | dispatch-reference-found |
| rescue | engine/model.ts | 5 | 9 | dispatch-reference-found |
| resolveReply | engine/model.ts | 1 | 1 | dispatch-reference-found |
| resume | engine/model.ts | 9 | 2 | dispatch-reference-found |
| retaliate | engine/model.ts | 1 | 1 | dispatch-reference-found |
| rong | engine/abilities/rong.ts | 1 | 1 | dispatch-reference-found |
| seizure | engine/abilities/seizure.ts | 5 | 4 | dispatch-reference-found |
| selectSkill | engine/model.ts | 1 | 1 | dispatch-reference-found |
| sentence | engine/abilities/sentence.ts | 1 | 2 | dispatch-reference-found |
| settle | engine/model.ts | 6 | 2 | dispatch-reference-found |
| show | engine/model.ts | 1 | 1 | dispatch-reference-found |
| silver | engine/model.ts | 2 | 1 | dispatch-reference-found |
| sima | engine/abilities/sima-pilot.ts | 2 | 1 | dispatch-reference-found |
| skill | engine/model.ts | 13 | 1 | dispatch-reference-found |
| skip | engine/model.ts | 6 | 1 | dispatch-reference-found |
| slots | engine/abilities/slots.ts | 8 | 1 | dispatch-reference-found |
| stance | engine/abilities/vows.ts | 1 | 1 | dispatch-reference-found |
| stars | engine/model.ts | 3 | 1 | dispatch-reference-found |
| start | engine/model.ts | 5 | 1 | dispatch-reference-found |
| store | engine/model.ts | 1 | 1 | dispatch-reference-found |
| strategy | engine/abilities/strategy.ts | 10 | 2 | dispatch-reference-found |
| strings | engine/abilities/strings.ts | 10 | 1 | dispatch-reference-found |
| study | engine/abilities/study.ts | 4 | 1 | dispatch-reference-found |
| sun | engine/model.ts | 1 | 1 | dispatch-reference-found |
| sunLiu | engine/abilities/h4c-sun-liu.ts | 2 | 1 | dispatch-reference-found |
| supply | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| support | engine/contest/types.ts | 2 | 2 | dispatch-reference-found |
| swapJudge | engine/model.ts | 2 | 2 | dispatch-reference-found |
| take | engine/model.ts | 12 | 4 | dispatch-reference-found |
| talent | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| target | engine/model.ts | 17 | 10 | dispatch-reference-found |
| targetCheck | engine/model.ts | 1 | 1 | dispatch-reference-found |
| time | engine/model.ts | 13 | 8 | dispatch-reference-found |
| trade | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| trait | engine/traits.ts | 8 | 1 | dispatch-reference-found |
| transfer | engine/model.ts | 1 | 1 | dispatch-reference-found |
| tribute | engine/abilities/tribute.ts | 2 | 1 | dispatch-reference-found |
| twin | engine/model.ts | 1 | 1 | dispatch-reference-found |
| unveil | engine/contest/types.ts | 3 | 2 | dispatch-reference-found |
| validate | engine/model.ts | 1 | 1 | dispatch-reference-found |
| ward | engine/contest/types.ts | 1 | 2 | dispatch-reference-found |
| writ | engine/abilities/writ.ts | 7 | 1 | dispatch-reference-found |
| xia | engine/abilities/h4b-xia.ts | 5 | 3 | dispatch-reference-found |
| xiaClosing | engine/abilities/xia-closing-pilot.ts | 1 | 1 | dispatch-reference-found |
| xy | engine/abilities/xi-yang.ts | 9 | 1 | dispatch-reference-found |
| yangBorrow | engine/abilities/h2-yang-borrow.ts | 1 | 2 | dispatch-reference-found |
| yue | engine/abilities/h3-yue.ts | 5 | 2 | dispatch-reference-found |
| zhen | engine/abilities/h4b-zhen.ts | 4 | 2 | dispatch-reference-found |
| zhouClassic | engine/abilities/zhou-classic.ts | 1 | 1 | dispatch-reference-found |

## 尚未静态闭合的部分

未定位分派引用：无。

没有静态可达 Effect 构造的技能共 83 个，逐项列于 JSON。它们可能只有宿主调用、状态修改或查询规则，0 个 Effect 不自动判成缺失技能。

有未解析映射事项的技能：msgs-12409-classic/sk-12410（indirect-call-targets-remain）、msgs-13676-classic/sk-13702（no-static-behavior-evidence）、msgs-13676-classic/sk-13704（no-static-behavior-evidence）、msgs-1541-classic/sk-1539（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-1642-classic/sk-1664（no-static-behavior-evidence）、msgs-17464-classic/sk-17498（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-2200-classic/sk-2201（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-2468-classic/sk-2470（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-2731-classic/sk-2746（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-2731-classic/sk-2747（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-2762-classic/sk-2773（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-2797-classic/sk-2833（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-2797-classic/sk-2834（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-2828-classic/sk-2829（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3004-classic/sk-3007（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3170-classic/sk-3173（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3170-classic/sk-3174（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3521-classic/sk-3522（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3521-classic/sk-3523（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3525-classic/sk-3527（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3776-classic/sk-3777（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3807-classic/sk-3809（no-resolved-executable-entrypoint, no-static-behavior-evidence）、msgs-3990-classic/sk-3991（no-static-behavior-evidence）、msgs-3998-classic/sk-3999（no-static-behavior-evidence）、msgs-3998-classic/sk-4000（no-resolved-executable-entrypoint, no-static-behavior-evidence）、义从（no-resolved-executable-entrypoint, no-static-behavior-evidence）、八阵（no-static-behavior-evidence）、咆哮（no-static-behavior-evidence）、固政（indirect-call-targets-remain）、悲歌（indirect-call-targets-remain）、截辎（indirect-call-targets-remain）、暴虐（indirect-call-targets-remain）、肉林（no-static-behavior-evidence）、英姿（no-static-behavior-evidence）、连营（no-static-behavior-evidence）、闭月（no-resolved-executable-entrypoint, no-static-behavior-evidence）、飞影（no-resolved-executable-entrypoint, no-static-behavior-evidence）。无未解析事项也只说明找到了本工具支持的静态证据，不代表技能语义已被完整识别。

动态技能获得位置 5 处，动态能力查询 44 处，动态 Effect 判别值 0 处，全部保留于 JSON。化身、夺取、组合将等动态技能域尚未作为语义等价证明展开。

类型求解完整列举 Effect 的有限判别值；技能映射不承担事件顺序、选择窗口、宿主行为或技能文字等价的证明。P0 库存完成也不等于 P1–P8 的所有迁移完成。
