# 五人身份局开局与恢复

产品目录来源只有[准入表](../roster.md)。真人固定在第 0 席，AI 使用另外四席。所有人从同一个不可变目录获得合法候选。

## 范围与权限

- [selectCatalog](../../engine/skill-dsl/catalog.ts) 从已校验的安装目录投影完整技能组，验证来源、顺序、重复项和权限。每次生成新的冻结凭证，并重算可用能力。外部对象、复制的凭证和自行拼接的技能不能扩大授权。
- [产品入口](../../standard/product-table.ts) 使用 `productionCatalog`。新场景 `identity-pool-4-5-` 携带完整精确版本顺序。只允许当前目录或其完整排列。每个版本的能力与程序由本地编译结果确定，不能通过存档更改。
- [共享开局工厂](../../standard/five-seat-table.ts)负责随机选将、指定选将、AI 推进和失败回滚。指定武将时只交换首选与目标的版本位置。非主公等主公先选后才读取本席首选。界面和机器人均通过 [perspective](../../engine/view.ts) 取得座位可见信息。
- [产品恢复](../../ui/session.ts)只接受当前五人名单的完整排列。旧场景、自定义规则、试点版本和缩短的候选名单都无法进入正式局。
- [测试场景](../../tests/fixture-session.ts)用单独的测试存储键和场景解析器验证安装目录、试点、组合与多种人数。它们与正式局共用同一套存档校验，不能恢复退役的旧五人池。

## 保存与恢复

发牌后自动保存，终局只清除 `opensha.identity.v4`。升级后需要重新开局。程序不会探测、迁移、覆盖或删除其他版本的存储键。

[存档模块](../../engine/match.ts)只接受 v4。JSON 对象必须恰有 `version`、`seed`、`scenario`、`rules`、`moves` 五个字段。引擎在查找场景前检查版本、32 位无符号种子和输入上限。它从本地场景重建规则，核对规则标识后再执行指令。存档不能提供可执行规则、回调或局面快照。规则标识用于核对玩法配置，不能证明文件来源。

每条指令是含修订号、操作席位与动作编码的紧凑数组。恢复时逐步重算合法动作，核对执行后的规范编码。任何一步不合法，整局恢复失败。同步读取、分批读取和[本机验档](../../tools/replay-summary/README.md)共用这个入口。当前键中的异常数据会触发覆盖确认，取消或退出选将不会写入新局。

形式验证使用单独的第 3 版回放证据。它包含命令和结算检查所需的字段，不能作为玩家存档加载。各场景使用同一套结算规则，回放字段不能指定另一套行为。

## 随机流与选将

身份先洗牌。主公先选，真人随后选，其他 AI 按座位顺序选择。主公和真人共用初始排序，其余座位各有独立洗牌的排序。每次选定即从全部排序移除该武将。当前座位看到的候选数量取剩余人数与该身份上限的较小值。选将过程中不再取随机数，指定武将与随机模式在同一种子下给出相同身份和开始牌序。

[实体牌目录](../../formal/OpenSha/Physical.lean)维持历史卡号稳定。现行牌堆只将标准与军争包的 161 张牌交给洗牌和发牌。SP 银月枪占用的旧编号 147 在新局一直位于局外，不能进入游戏内任一牌区。牌堆和选将配置绑定在同一个局面版本上。

## 形式模型与回归

[LocalDraft](../../formal/OpenSha/LocalDraft.lean) 定义选将顺序与身份上限，后者导出供 TS 使用。[ReleasedDraft](../../formal/OpenSha/ReleasedDraft.lean) 仅接收授权集合、初始顺序、种子、场景编号、指定版本与选择命令，独立还原候选、随机状态、五个版本和牌序。

- `ordered_perm` 证明指定版本保持初始版本集合。
- `select_valid` 证明每次成功选择来自核对过的名单、不能重复已选武将、也不与之前的选择冲突。
- `released_selection` 证明成功结果含五个不同的获准版本，牌序为标准与军争牌堆的排列。
- `Frame.reviewed_scope` 限定候选和已选武将，并排除旧 SP 牌。 `Kernel.reject_changed_deck` 拒绝中途切换配置。
- [IdentityPool](../../formal/OpenSha/IdentityPool.lean) 独立核对测试目录的分堆和选将。正式局的授权由 `ReleasedDraft` 核对。`Kernel.proposals_preserve_deck` 证明连续提交不会中途改变牌堆配置。

```sh
node tools/roster/index.mjs --check
node --test tools/roster/release.test.mjs tools/roster/play.test.mjs
node tools/verify.mjs --kernel-only
node tools/verify-identity-pool.mjs
node tools/verify-pool.mjs --released --proof
node tools/verify-rule-replay.mjs --proof
node tools/verify-pool.mjs --matrix-proof
```

[开局差分](../../tools/verify-identity-pool.mjs)覆盖主公五个座位、真人四种身份、逐将指定、藏起的候选、错序输入、伪造结果和退役布局的拒绝。完整对局通过产品入口采样，核对所有武将对、座位、身份、动作菜单和冷恢复。测试场景分别检查安装目录。形式化结论限于写明的前提和性质，AI 策略与所有可能的整局终止性不在这些定理内。
