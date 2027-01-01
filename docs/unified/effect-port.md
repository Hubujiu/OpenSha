# P1 · 统一原子能力与宿主调度

## 盘点依据

本分支从 main 的 `ab1611c3` 继续，采用 #229 的 `c860daa7` 已重构规则。这个版本的 [P0 清单](p0/README.md) 含 278 个运行时键、149 类 Effect、312 个结构、297 个登记操作和 2,648 个资料版本。未经解释的「窥目」仍留在资料索引。它没有安装程序。

[主线对照表](https://github.com/Hubujiu/OpenSha/blob/ab02fc27f5a2ac485314a70bf81324f8765c5be6/docs/p0/reference.md)区分了两个版本。#230 的[主线运行观察](https://github.com/Hubujiu/OpenSha/blob/ab02fc27f5a2ac485314a70bf81324f8765c5be6/docs/p0/observations.md)记录 158 类 Effect，包含后来被合并的执行入口。它是历史证据，不能填入本分支的运行覆盖。新增规则时需要重新生成当前清单。

## 从内容到状态更新

1. 便携内容由 `bindOperation` 绑定角色与规则权限，使用 `lowerIntent` 产生已解析命令。安装程序也可以在完成选牌、费用和时机校验后调用同一组 [atom 工厂](../../engine/atomic/commands.ts)。标记和信号保留专有的规则编号与嵌套事件作用域。
2. [同步提交](../../engine/atomic/apply.ts)在摸牌、回复、体力损失、赠予、取得、公告或标记第一次写入前经过 `requireImmediate`。排程走 [stack.ts](../../engine/atomic/stack.ts)。批次按栈底到栈顶传入，按相反顺序执行。指定深度的插入不会压过已经排队的响应。
3. 两种提交先用[生成的结构检查器](../../engine/atomic/effect-schema.ts)核对参数，再经 [authorizeEffect](../../engine/atomic/effect-contracts.ts) 检查场景、席位、实体牌范围和相关已安装程序。结构从 TypeScript 联合成员逐个生成，保留联合分支之间的字段关联。选项、费用续体、事件游标都按嵌套类型校验。以一整组参数为单位拒绝，不留下半批入栈的工作。
4. `advance` 在观察响应前检查栈顶，`popEffect` 在移除前重新检查。终局 `unwind` 通过相同入口撤栈，只接续已打开的总线窗口。宿主按当前局面裁决所有权、生命状态、过期、可见信息和计次。例子是处理区最后一张牌已被取走时，后一个领取者过期，必付费用则拒绝。
5. 队列保留对象身份。替换只改指定位置，取消保持幸存者次序。伤害拦截可继续引用同一笔命中，两个使用相同支付材料的目标仍能单独取消。公开 API 只提交玩家合法动作，存档依旧通过逐步重放构造队列。

分配、延时和判定奖励的摸牌指令带有来源程序。提交前检查该程序能否发出这一类奖励和所声明的固定张数。分配凭据还在排队和出队时复核。即使牌堆为空，也不能把其他技能的普通摸牌当成分配。延时未命中、付费判定和状态变化奖励在首次移牌或洗牌前还要匹配原目标与账本。状态变化还须有本回合对应的事件、已接受的标记与声明的摸牌数。损失体力决定的数量沿用最终判定时已经锁定的值。

## 权限与构造是两个维度

| 权限 | 可提交的工作 |
| --- | --- |
| command | 有公开参数签名的 15 类已绑定命令 |
| scheduler | 回合、阶段、跳过、恢复和订阅游标 |
| host | 用牌、判定、救援、应答等宿主续体 |
| installed | 只接受指定程序族的有界解释步骤 |
| training | 训练场专属状态机 |
| contest | 其他模式专属状态机，按支持的模式检查 |

[逐类表](p0/effects.md)列出构造方法、权限、适用场景及唯一分发分支。原有的 7 个 `suspend` 工厂和其他宿主结构均受调度接口约束。没有把宿主续体变成允许自定义内容发起的新命令。每项 `contract.obligation` 记录分发时仍须履行的条件，`operations` 只列关联的能力，完整读写、暂停和定理见[能力目录](../../engine/atomic/registry.ts)。

## 复验

```sh
npm ci --prefix tools/ability-inventory --ignore-scripts --no-audit --no-fund
node tools/compile-effect-schema.mjs --check
node --test tools/effect-*.test.mjs tools/atomic-commands.test.mjs
node tools/ability-inventory/atomic-hosts.mjs --json
node tools/ability-inventory/index.mjs --check
node tools/capability-map/index.mjs --check
```

修改 Effect 后先运行 `node tools/compile-effect-schema.mjs --write`，再审核契约和结构正反例。涉及引擎源码时还需更新能力清单、P0 和 79 将的源码摘要。存取、技能与回放的验收条件继续独立执行。

`auditEffectPort` 扫描 engine、standard 和 content 下的生产 TypeScript，以实际导入解析到的方法登记站点，拒绝直接改写栈、取得数组别名、跨层消费和规则内容直接调用排程。独立测试夹具可自行构造不合法的局面。静态检查不对任意 JavaScript 反射给出保证，批次准入也不替代结算后内核校验或整个对局的一致性证明。
