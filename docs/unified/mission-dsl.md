# P4 有界编排、数量与跨回合使命

现有内容可直接复编。v2 源程序的便携语法仍落入可序列化的 v1 规则包，v3 数量表达式降到各安装程序原有的操作数。两条路径在进入宿主前都要通过各自的权限和类型检查。

## 用一个规则表达一次选择

下例从三个候选者中找出第一个仍存活且受伤的角色，由技能持有者决定是否发动。发动时先显示技能名，再按该角色当前手牌数加一回复，最多三点。没有适合的对象时不弹窗。

```json
{
  "firstSeat": {
    "seats": [2, 0, 1],
    "test": {"injured": {"who": "target"}},
    "body": {
      "invoke": {
        "body": {
          "scale": {
            "from": {"hand": {"who": "target"}},
            "offset": 1,
            "cap": 3,
            "op": "heal",
            "who": "target"
          }
        }
      }
    },
    "otherwise": "skip"
  }
}
```

| 写法 | 语义和限制 |
| --- | --- |
| `invoke` | 拒绝时没有公告和费用。接受后按原有应答流程先公告再执行。持有者、窗口和操作仍须合法。 |
| `forCards` | 在技能的 `rules` 数组中为 1 到 32 个不同牌名各生成一条规则。每项提供显式 ID 和牌名，在共同的前置条件末尾加上 `isCard`。示例见[进讨](../../content/wu-skill-library.ts)。 |
| `choose` | 按顺序检查 1 到 32 个 `{test,body}`，执行第一个满足条件的分支，否则执行 `otherwise`。 |
| `firstSeat` | 枚举 1 到 10 个不重复席号。条件和正文中的 `target` 都绑定当前候选，回退路径保留外层绑定。候选者的存活条件只在已由 `living`、`injured` 或 `hasSkill` 保证时省略。 |
| `scale` | 来源为事件 `amount`、公开手牌张数或体力。来源席位不存在或已死亡时不执行。加上 −16 至 16 的偏移后截到零与声明的上限之间，上限为 1 至 16。正数只发出一次摸牌、回复、失去体力或失去体力上限的指令。 |

上述语法复用原有动作、顺序、判断和应答，闭月、集智、连营、枭姬、英姿、进讨均已采用新语法。每个源程序最多遍历 16,384 个节点，全库最多遍历 65,536 个节点。计数含重复展开的模板、空循环及逻辑上不可达的分支。展开后的单条程序不得超过 256 个节点或 48 层。多条件列表可能复制失败分支，复杂的组合会更早达到上限。编译器拒绝超限输入。

## 跨回合使命

[可运行示例](../../tools/mission-scenario.mjs)为两个持有者绑定同一个技能键。下列字段可以和常规 `rules` 同时出现。

```json
{
  "mission": {
    "order": "sequence",
    "precedence": "success",
    "steps": [
      {"id": 31, "point": "prepare", "when": {"isActor": {"who": "owner"}}},
      {"id": 32, "point": "prepare", "when": {"isActor": {"who": "owner"}}}
    ],
    "success": {
      "id": 33,
      "point": "prepare",
      "when": {"isActor": {"who": "owner"}},
      "body": {"invoke": {"body": {"act": {"effect": {"draw": {"who": "owner", "n": 2}}}}}}
    },
    "failure": {
      "id": 34,
      "point": "prepare",
      "when": {"all": {"items": [{"isActor": {"who": "owner"}}, {"turnIs": {"n": 3}}]}},
      "body": {"act": {"effect": "announce"}}
    }
  }
}
```

1. 每个步骤与两个结局均有全包唯一的 ID。进度按持有者和规则 ID 隔离。同席失去技能后进度保留，重新取得相同绑定时继续。步骤数为 1 至 16，只能绑定事件时机。
2. `sequence` 在窗口打开时以已完成的前置步骤确定资格，每次最多推进一步。`any` 可在同一窗口完成多步。能一起执行时按声明顺序排优先级，与 ID 大小无关。
3. 结局在步骤之后检查。成功需要全部步骤和成功条件，失败只需要失败条件。两者同场满足时按 `precedence` 选先检查的结局。结局标记先于奖励写入，拒绝奖励、嵌套反应或读档均不会再次结算。其他规则仍可在各步骤之间改变公开状态，谓词读取执行时的视图。
4. 旧规则省略 `markScope`，继续使用 `mark.write` 并在换回合时清空。显式 `"markScope":"match"` 需要能写入自身 ID 的正文，并单独登记 `mark.persist`。该标记是布尔值，不提供通用数值计数器、他人标记写入或主动清除。旧规则的序列化和身份摘要保持原样。
5. 选将尚未结束时不允许出现规则日志和标记。命令核验对照先前标记、每次写入、期间所有公开视图和最终有序标记。便携整局日志也从空账本开始校验。保存的命令要在相同规则包下重放。

## v3 数量表达式

`add`、`subtract`、`min` 和 `max` 接受两个操作数，表达式最多 31 个节点，深度至多为 6，整数字面量范围为 0 至 255。绑定只在对应条款可用。

| 上下文 | 可读数量 |
| --- | --- |
| 已选择或已支付的牌 | `{"count":"paidCards"}`，固定张数可折叠成常数 |
| 按伤势选牌 | `{"lostHp":"owner"}` |
| 摸牌阶段或受伤事件 | `{"base":"normal","offset":0}` 或 `{"base":"amount","offset":0}` |
| 手牌补至目标值 | `{"stat":"hp","who":"recipient"}` 或同一主体的 `maxHp` |

制衡、峻刑、去疾、裸衣、节命采用这些表达式。编译时先核对每次读取的作用域，包括最终会相消的读取。只有能无损降为目标操作数的表达式才能准入。例如正常摸牌数减一能保留到摸牌事件结算，费用牌数和不同主体的体力之和会被拒绝。各目的操作数另有取值限制。

## 验证范围

- [SourcePrograms](../../formal/OpenSha/SourcePrograms.lean) 证明判断、首个命中、存活条件优化、发动和分段数量降低保持整个交互过程，包括暂停和子信号。证明从已完成席位代换的叶项开始。
- [Mission](../../formal/OpenSha/Mission.lean) 在给定时机与谓词结果、合法顺序前缀的条件下验证进度归属、顺序、完成和结局互斥。[MissionOrder](../../formal/OpenSha/MissionOrder.lean) 证明从空标记起，每步只查前置标记与选择首个未完成步骤等价，合法回执保持顺序前缀。抽象窗口不推断自然语言条件或其他技能产生的事件。
- [MarkLedger](../../formal/OpenSha/Ruleset/MarkLedger.lean) 和 [Replay](../../formal/OpenSha/Ruleset/Replay.lean) 证明持久标记的写入依据，宿主及身份局检查覆盖中间视图。原有回合标记、牌权、应答及费用仍受各自契约约束。
- 运行 `node --test tools/skill-{templates,quantities,missions,opening}.test.mjs`、`node tools/compile-skills.mjs --check` 和 `node tools/ci.mjs proof`。使命示例在独立便携牌桌运行，不向产品池增加武将。
