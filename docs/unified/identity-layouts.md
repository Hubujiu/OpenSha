# P7 · 统一身份局开局与恢复

五人产品使用 25 个基础版本和 54 个扩展版本。人类玩家固定在第 0 席，另外四席由本机机器人操作。新局、指定武将、带限制的目录、旧档恢复和本机回放摘要都从[同一个配置构造器](../../standard/unified-identity.ts)取得场景。

## 调用入口

| 需求 | 入口 | 约束 |
| --- | --- | --- |
| 大厅与随机开局 | [startProductTable](../../standard/product-table.ts) 或 [startTable](../../ui/session.ts) 的索引 1 | 同一个不可变的 79 版默认场景 |
| 指定武将 | `startChosenProductTable(versionKey,seed)` | 等到本席合法选将，使用公开候选的第一项定位换位。只交换两项并重新开局，仍提交普通选将命令 |
| 指定顺序或子集 | `unifiedIdentity(keys)` | 有序、密集、至少五个、不可重复、全部已准入。所需规则包按目录顺序组合，候选顺序不改变规则优先级 |
| 受限准入 | `admittedIdentity(receipt,keys)` | 校验本进程生成的准入凭证。缺省使用凭证的全部条目，不能传入无效名单回退到全量 |
| 同步与异步恢复 | `heroScenarioById`、`load`、`loadAsync` | 先重构场景，再由引擎核对规则并逐条重放。不从存档接受可执行规则或局面 |
| 旧布局 | `identity`、`heroIdentity`、`pilotIdentity`、`heroPoolIdentity` | 只重建其历史语义。25 将五人存档保留旧池，双内奸档保留两席内奸 |
| [本机摘要](../../tools/replay-summary/README.md) | `node tools/replay-summary/index.mjs --json FILE` | 内置布局。只输出人数、双内、轮次、步数和是否终局 |

### 身份与权限

[版本解析](../../content/identity-profiles.ts)同时核对完整档案、初始技能顺序与修订号。旧基础档案仍可用原来的姓名字段，新目录都使用完整版本键。不能靠同名、相同技能标题或伪造的版本键取得资格。部署的必要规则包、组合条款和单将自定义权限各自核对。只有明确允许本地规则的历史配置才接受新的覆盖。

自定义身份场景可另取局号并重新排列基础池的子集。每份档案要完整匹配初始技能、势力、体力和性别。引擎复制角色顺序并复用已冻结的基础档案，避免存档和动作检查读取到不同技能。固定试点开局不接受外部规则参数，恢复存档时可以核对原有规则字节。

工厂内部把冻结后的场景与布局索引、规则版本、适用的历史或产品能力范围关联。旧试点的能力授权要求五席、版本本人及原有规则条件。已登记的历史组合不额外获得试点能力。普通局部测试、训练与竞赛不能借用保留的 `identity-` 编号。

外部传入等值对象时逐字段校验，包括顺序、阵营、牌堆、座位、生命、角色组、费用和起始参数。对象字段顺序可以不同，数组顺序必须相同。匹配后引擎持有自己重建的冻结配置，调用方修改浅冻结对象中的数组不影响已开局的状态。失败时不执行访问器或 `toJSON`。未认证的副本无法取得可缓存的权限。

### 形式模型与复验

[IdentityPool.lean](../../formal/OpenSha/IdentityPool.lean)读取名册生成器提供的版本与历史规则名对应表。这个表按产品顺序排列，原有历史名册索引另行保持原序。模型从种子独立重算 32 位随机数流、五席身份、候选排列、主公起始座次、每席选择和 162 张牌的初始次序。每席先得到 `min(3, floor(池大小 / 5))` 名候选，按座位连续分组。

- `catalog_bound` 和 `rule_projection` 验证两种命名方式的对应关系与无重复性。
- `admitted_pool`、`select_iff` 和 `admitted_selection` 保证五席候选来自获准集合，成功选择要有正确的行动者和索引，五个所选版本互不相同。
- `authorized_order` 和 `promoted_opening` 证明指定版本调换只改变排列。角色、行动顺序、牌序和规则包优先级不变。第 0 席选首项时，`promoted_selection` 给出实际选中版本。
- `wire_unique` 验证通过双向编解码的场景编号只对应一种规则版本和有序名单。`run_sound` 和 `check_iff` 约束报告的来源与完整性。

```sh
node --test tools/identity-boundary.test.mjs tools/product-table.test.mjs tools/replay-summary/index.test.mjs
node tools/compile-roster.mjs --check
node tools/verify.mjs --kernel-only
node tools/verify-identity-pool.mjs
node tools/verify-rule-editions.mjs --proof
node tools/verify-pool.mjs --matrix-proof
```

[开局基线](../../tools/fixtures/unified/layouts-v3.json)来自迁移前的 `9a8eb38d`。6 种基础布局、78 种单将扩展、1 种历史组合和 2 代完整池共 87 个编号。对比每个选将步骤的存档字节、角色、最终武将与初始牌序，并在选将后冷恢复。另有 79 版全部两两换位、合法候选、不可见信息、额外字段、稀疏数组、冒名档案、规则错配和过期命令测试。

[真实开局差分](../../tools/verify-identity-pool.mjs)比较 232 局、1,160 个选将命令，包括每种 5 到 79 人的候选池大小和两个规则版本、全部 79 个指定开局和受限目录。20 个非法请求与 15 个观测篡改均被拒绝。另验一份完整正例，共 268 项。

开局证明覆盖声明的排列、选将与身份投影。后续选项是否符合技能语义、机器人决策好坏和全局游戏终止性由其他检查分别处理。395 局混搭覆盖全部 3,081 对产品版本，仍然只是五人组合的有限样本。
