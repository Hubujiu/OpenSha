# 武将与技能如何进入五人局

唯一维护入口为[五人身份局武将准入表](roster.md)。按精确版本键和完整的初始技能组判断，不能按同名角色互换版本。表内一行对应一个安装版本。处理状态、Noname 绑定和待核事项都在该行维护。

## 从安装到启用

[安装目录](../engine/skill-dsl/catalog.ts)保存历史程序。编译成功后还需行为核对。已安装 79 个版本、133 个初始技能绑定。当前启用 10 个版本、12 个绑定。原有固定对照指出的 15 个问题技能分属 13 个版本，均已暂停。其余 56 个版本因证据不足暂停，连同同一版本内的其他技能一并隔离。

1. 按精确标识核实人物属性、初始和派生技能、费用、时点、目标、次数、失败与死亡语义。先修复规则和存档边界。遇到同名异版或不可达输入，保留差异说明。
2. 补齐 [Noname 行为对照](../tools/roster/noname.mjs)、[交互测试](../tools/roster/play.test.mjs)和[入口拒绝测试](../tools/roster/release.test.mjs)。有争议或测试暂未覆盖时维持暂缓。
3. 只改[准入表](roster.md)的该版本行。用 `node tools/roster/index.mjs --write` 同步生成 [TypeScript 名单](../content/compiled/release.ts)、[Lean 名单](../formal/OpenSha/Release.lean)和[产品素材引用](../art/released.ts)。编译器核对版本顺序、精确技能集合、来源状态和势力。印刷顺序可以与归档绑定顺序不同。
4. 先运行 `node tools/skill-materials/installed.mjs --require-aligned`。再运行 `node tools/ci.mjs code proof` 检查真实选将、五席、四身份、两两同桌、冷恢复和完整终局。变更可玩顺序或语义前先规划保存格式，防止旧局被错误解释。

## 共用边界

[产品目录](../content/identity-pool.ts)仅接受当前全名单或其完整排列。指定武将用交换方式把该版本放入本席首选。已发出的能力凭证不可变，删去一个版本不会保留该版本专有的能力。扩展试编沿用[历史回归](../standard/archive-session.ts)，不得修改当前玩家入口。

不要手工同步第二份名单。历史技能映射、来源材料、分支索引和工具生成的覆盖报告只作证据。更早、尚未安装的候选按[原提交](consolidation/README.md)取回。
