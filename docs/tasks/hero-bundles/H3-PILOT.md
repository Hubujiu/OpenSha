# SP庞德经典五人局复验

隔离副本从 I #24 的 9aaa6ab 开出，规则与试点接线提交 4a1d898。主任务 #34 独占版以 e7bdc4e 提供相同的 msgs-2200.ts。接入时只保留一份。不要把隔离分支整体合并到 main。

## 应用

在本地副本将 content/hero-pilot.ts 的 enableHeroPilot 改为 true，pilotVersion 设为 "msgs-2200-classic"。启动应用，选择 5 人试点。正常洗牌不保证抽到。以下用例以时钟 1 启动新局，选第三张 SP庞德，支付方块十杀，指定第一名其他角色，读回公开决死事件，退出重进。另一用例直接从第 5 步恢复。运行后还原本地开关。

- nsh test PangPilot.test.tsx
- nsh test PangPilot.test.tsx --target web

默认开关关闭时只运行恢复用例。Windows 原生尚未验证。应用仍用既有姓名回退，无音频、立绘或新增布局，未挂载简介和字幕。

## I 接线

1. 沿用标准规则包，以精确技能键绑定现有距离查询。只允许五人默认身份试点，不接附加包。在正式入口还需校验外部场景是否携带对应距离规则。
2. 复用 Roster、Intent 和真实命令边界。重新生成 engine/generated.ts，不复制旧版本生成物。将 engine/abilities/pang-pilot.ts 的选择、弃置续步注册至 model、skills、effects、rules。按当前 I 的版本注册和存档策略合并 standard/hero-pilot.ts、ui/session.ts 和技能显示名。
3. 决死先私选杀及目标，确认以后目标自选弃牌且不能取消。弃牌触发结束再检查双方体力和空城。虚拟决斗以已公开的成本作为显示索引，材料为空，走通用 commit 和无懈流程。集成人需复核虚拟牌的显示、花色和其他技能引用该索引的组合。马术查询静默。仅公开结算发出决死来源。
4. node tools/verify.mjs --generate 后执行 node tools/verify-pang.mjs。种子 0、1 两局 472 与 236 步均重放同态，覆盖弃杀、体力较高、决斗，篡改第 5 步动作键被 Lean 拒绝。Lean 检查选将、发动、公共规则和账本。没有证明所有私选续步和自定义技能组合。nsh test tests/pang-pilot.test.ts 覆盖取消、过期、隐私、中途存档和公开地址。node tools/strain-extra.mjs 另验旧实验阵容 72 局 16159 步。
