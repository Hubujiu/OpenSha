# 许靖经典版 · 恶荐最后一张牌在强制弃牌时离手

独立短验基线为 `1d2091aa6613452bef2146b9fc6d7f0d92054416`，树为 `5bc0c1a43c780fc359f64a077776f0ee08623da0`。固定版本为 msgs-2584-classic@36611，博名 2689@43286，恶荐 2690@43088。仅五人身份试点。首次零交集、黑桃池抽样权重、标记转手仍待裁定。未做累计合批、全标准、媒体授权或声音实播验收。

## 定位与复现

在冻结树运行 `node tools/compare-preflight/xj-discard-diagnostic.mjs` 得到[六条失败](I52-XuJing-boundary.json)的 rejectedOnly。读档后同一合法弃牌仍被拒。为观察提案，在冻结树临时副本的 kernel.ts 调用 closePhase(before,next,c) 前，仅在 before.prompt 为 4、当前席仅剩的标记恰为 c.costs[0] 时记录 JSON.stringify({action:c,next})。未改变判定或提交失败状态。把这一条追加到对应已接受前缀的 moves，按 JSON.stringify 加换行写入。原 rules prefix 在表中 r 处均拒绝 actor 对应的 action 5，新 rules prefix 均接受 r+1 步。新驱动逐条断言冻结存档、前缀及含提案的 SHA-256。下表席位从 0 起算。

|种子|r|弃牌席 / 牌|原计数|实际后续|终局步数|
|---|---:|---|---:|---|---:|
|28|108|2 / 2|2|许靖失去最后体力并阵亡|515|
|29|96|1 / 140|3|许靖失体力再摸牌，仍弃 4|270|
|30|80|3 / 37|2|他人失体力，许靖摸牌，仍弃 2|240|
|32|84|0 / 138|1|席 4 放弃救援，患者阵亡，许靖摸 43|102|
|32-aid|84|0 / 138|1|同前缀，席 4 支付 71 救活，许靖摸 43|109|
|44|88|2 / 39|3|他人失体力，许靖摸牌，仍弃 3|177|
|49|49|3 / 128|1|许靖失体力再摸牌，仍弃 2|125|

游戏调度与权限无需改动。原 TS 和 Lean 结算检查要求体力不变、弃牌数减一或最后一张后离开，无法表示恶荐插入的失体力、濒死或摸牌。新分支只处理最后标记离手及弃牌中对应的救援，检查实物、体力账本、应答席位后缀、摸牌去向及应弃数。未离开时总剩余量严格下降，普通弃牌保持旧检查。no_xu_end_play 和 xu_absent_exact 验证无许靖时的原上界。

## 短验

- 在 formal 下运行 `lake build` 和 `lake env lean Audit.lean`，rules generate 输出与 engine/generated.ts 一致。未引入 sorryAx。
- `node tools/verify-xj.mjs` 含原三局和边界两局，五份轨迹共 999 步与冻结树逐字节相同。单独运行 `node tools/verify-xj-discard.mjs` 可重建[新增回执](I52-XuJing-discard.json)，输出位于 .nsh/verify/xj-discard-fixed。七条路径均经过合法选将和 Lean 完整回放，共 1538 步，仅 32-aid 为反贼胜，其余主忠胜。含共享前缀的 29 次 TS 与 Lean 同步拒绝，21 次中途读档、42 次越权或陈旧请求拒绝、七次终局读档。126 个公开技能事件均缺音，读档不重播。
- 按 [I52-XuJing](I52-XuJing.md) 准备旧生产者后，legacy52-xj-wire 核对 52 份选将存档及 49 至 52 版真实回放。另跑 `node tools/verify-qingjian-closing.mjs` 四局七反例和界马岱 mount-32。未改注册顺序、协议字段、UI 或媒体。
