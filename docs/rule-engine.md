# 规则引擎与扩展方式

## 三个模块和一个入口

| 部分 | 职责 | 可执行定义 |
| --- | --- | --- |
| 微内核 | 持有当前结算、响应人、版本和恢复点。每次接受输入只前进一步 | [Engine](../formal/OpenSha/Ruleset/Engine.lean) · [Port](../formal/OpenSha/Ruleset/Port.lean) |
| 事件总线 | 在时机开启时生成有序候选表，执行前复查，完整处理子事件 | [Order](../formal/OpenSha/Ruleset/Order.lean) · [Agenda](../formal/OpenSha/Ruleset/Agenda.lean) · [客户端](../engine/triggers.ts) |
| 修改器 | 从同一份公开状态读取所有适用的数值规则，没有修改状态或发事件的能力 | [Modifiers](../formal/OpenSha/Ruleset/Modifiers.lean) · [客户端](../engine/ruleset/core.ts) |
| 扩展语言 | 技能、装备和卡牌共用程序。文字只用于显示，加载入口只接受本地 JSON | [Language](../formal/OpenSha/Ruleset/Language.lean) · [Contract](../formal/OpenSha/Ruleset/Contract.lean) · [读取器](../engine/ruleset/pack.ts) |

设计按项目提供的规则手册处理冲突、逆时针响应和插入。事件间的父子关系与触发队列参考了[无名杀事件关系](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/docs/game-event/relationships.md)和[触发机制](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/docs/game-event/trigger.md)。实现独立，运行时不下载代码。

## 先跑一次

在项目根目录运行。首次构建需要 Lean 4.19.0、Lake 和 Node.js 24，游戏运行时无需这些工具。

```powershell
node tools/verify.mjs
node tools/content.mjs check content/muster.rules.json
node tools/content.mjs run content/muster.run.json
node tools/content.mjs table content/duel.table.json
```

[点兵示例](../content/muster.run.json)由 Lean 直接解释。将 choices 改成空数组会停在鸣鼓询问，改成 [false] 会放弃。原文件选了同意，因此甲剩 3 点体力，获得 3 张牌。输出 labels 是完整顺序，waiting 为 null 表示已经返回。

[试锋牌桌](../content/duel.table.json)是可直接改写的双人规则，有独立武将、实体牌、目标范围和效果。试锋先询问目标，待其回答后才结算伤害。表格模式由客户端运行，Lean 核对公开事件记录。它不采用身份局的固定牌堆和胜负证明。

若要在 NSH 身份局里试玩点兵，先启用可选包。下列第一行会写入本机项目的 [selected.ts](../content/selected.ts)，重新构建时生效。当前默认配置保留标准玩法。切换可执行规则前请先保留原有存档。

```powershell
node tools/content.mjs enable content/muster.rules.json
nsh run
node tools/content.mjs disable
```

## 怎样定义新技能或新牌

可以直接改 [JSON](../content/muster.rules.json)，也可以使用下面的构造器。完整生成示例见 [examples.mjs](../content/examples.mjs)。构造器在作者侧生成普通数据。运行时不会执行扩展提供的函数。

```ts
import { definePack, sequence, actOn, askOwner, newMatch } from "../engine/index.ts";
import { identity } from "../standard/identity.ts";

const rulePack = definePack([
  { id: 101, title: "点兵", point: "主动发动", bindTo: "current",
    body: sequence(actOn({draw:{who:"owner",n:1}}),
      actOn({mark:{n:101}}),actOn({signal:{name:"集合"}})) },
  { id: 102, title: "应令", point: "signal/集合", bindTo: "actor",
    body: askOwner(actOn({draw:{who:"owner",n:1}})) },
  { id: 103, title: "疾行", point: "@distance", bindTo: "actor",
    requireAll: [{marked:{n:101}}], replace: {add:{n:-1}} },
]);
const game = newMatch({...identity(5),rulePack}, 1);
```

- 每条规则有唯一正整数 ID。身份局的 1 至 8 已占用。文案可改，ID 和执行内容用于存档校验。规则声明顺序和 JSON 字段顺序不影响回放。
- 绑定范围可为 every、actor、target、current、seat、general、equipment 或 card。owner 指绑定后的拥有者，actor 指当前时机的发起座位，target 允许为空，current 指当前回合角色。伤害前、扣减体力后、伤害后沿用项目原语义，actor 为受伤者，target 为来源。@damage 数值查询以来源为 actor，受伤者为 target。
- 新牌在独立牌桌声明牌名、aim 和 copies，并提供同名 card 绑定的卡牌效果程序。aim 支持 self、other、any 和 allOthers。身份模式固定 162 张实体牌，允许添加效果与技能。变更身份局牌表需要相应修改牌表证明。
- 程序只有 skip、act、seq、branch、ask。when 生成 branch，askOwner 生成 ask。条件只读公开信息。动作包括摸牌、回复、伤害、失去体力或上限、插入额外回合、取得本次判定牌、写本回合标记、显示技能名、发送自定义信号。不能跳转、修改栈、指定任意实体牌编号或伪造原生时机。
- 内置的闭月、集智、连营、枭姬、英姿、马术和无中生有已经由同一语言定义。其他原生技能仍在逐步迁移。新增原语要定义状态变化并补齐对应保持性证明。

## 固定的结算约定

1. 事件以当前回合角色为起点，按座位递增绕回。先普通队列，再处理显式 later 队列。同座位内按武将、装备、牌、通则分层。再按 priority 降序、ID 升序消除歧义。后两项和 later 属于本项目明确补充的约定。
2. 窗口冻结候选键 (owner, id)。每个键最多出现一次，轮到时复查。失效的键被跳过，新满足条件的键等到下次开窗。响应未完成时父事件保持暂停。嵌套信号只能使用 signal/ 命名空间。
3. 子调用继承排除中的所有活动键。子事件完成后恢复父程序的下一条指令。兄弟事件可再次触发已返回的规则。额外回合后入先出。当前扩展约定只在普通回合排入额外回合，避免跨回合自我复制。
4. 修改器的冲突顺序为来源层、显式优先级、座次、ID。首条 set 替换基值，所有 add 求和。floor、ceiling、fix 从强到弱收窄许可区间，最后夹取。弱规则不能打开强规则已关闭的范围。目标查询只接受 0 或 1 的 set 或 fix，仅可取消已选目标。
5. @distance 范围 1 至 65535，@drawCount 范围 0 至牌组大小，@damage 范围 0 至 255，@target 范围 0 至 1。伤害数值先查询，再经过护盾和防具。主动发动每回合一次。弃牌阶段入口仅允许不改变手牌、体力和控制权的标记或展示。取得判定牌仅允许判定牌生效后。
6. 每包至多 1024 条规则，每条最多 32 个前置条件、256 个程序节点、48 层语法嵌套。客户端仍有单次连续推进的资源保护。该保护独立于下述结构递减证明。

## 数学保证的准确范围

| 问题 | Lean 命题及证明思路 |
| --- | --- |
| 规则换顺序会改变分支吗 | [program_canonical](../formal/OpenSha/Ruleset/Canonical.lean) 对可用键数归纳。唯一 ID 和相同宿主下，任意重排得到相同的整棵交互树 |
| 插入会丢失父任务吗 | [runs_bind](../formal/OpenSha/Ruleset/Process.lean) 把任意执行精确分解成前后两段。[well_bracketed](../formal/OpenSha/Ruleset/Discipline.lean) 证明所有完成路径均可被独立栈检查器接受 |
| 任意扩展如何保持不变量 | [extension_safe](../formal/OpenSha/Ruleset/Engine.lean) 对程序结构和剩余键数归纳。宿主原语若逐一保持 I，则任意组合、嵌套和选择都保持 I。[protected_execution](../formal/OpenSha/Ruleset/Prefix.lean) 覆盖含拒绝和中途暂停的输入前缀 |
| 自定义内容能否生成未声明操作 | [executable_authority、cannot_forge_mark](../formal/OpenSha/Ruleset/Authority.lean) 将执行的操作追溯到绑定规则的程序。合规包只能写本规则 ID 的标记 |
| 单次事件会无限递归吗 | 子事件严格删去一个活动键。程序没有任意循环。每个被接受的输入严格降低有限交互树的高度。玩家不回答可以一直等待，整局没有强制终止证明 |
| 是否有具体模型满足前提 | [primitives_safe、sandbox_safe、one_location](../formal/OpenSha/Ruleset/Arena.lean) 证明可执行资源模型中的座位、体力上界和每张牌的唯一位置。资源模型不负责整场身份局的死亡裁定 |
| 客户端如何连接证明 | [order_wire](../formal/OpenSha/Ruleset/Portable.lean) 将座位、层级、优先级和 ID 编译为客户端运行的指令。[Replay](../formal/OpenSha/Ruleset/Replay.lean) 逐步重算已报告的窗口、指令、回答和修改器。[complete_contract](../formal/OpenSha/Extension.lean) 将回放栈、不可换包、终局状态和实体牌守恒联合起来 |

使用 `node tools/verify.mjs --save FILE --pack content/muster.rules.json` 可在本机重放带扩展的存档。身份局完整记录含隐藏信息。不要公开分享未结束对局的完整记录。

**证明边界**  上述结论量化任意合规程序和输入。它们不保证技能设计符合自然语言、所有对局都必然结束或整个客户端零缺陷。Lean 独立检查已提交的轨迹，能重算简单动作的精确结果。复杂伤害、死亡和奖惩仍依赖原生操作与分类账。尚未证明宿主必然报告每个应有时机，也没有对全部 TypeScript、NSH 或编译器建立端到端等价证明。
