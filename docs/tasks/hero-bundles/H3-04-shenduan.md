# 韩浩史涣 msgs-2731-classic 独立试点

[慎断](https://wiki.biligame.com/msgs/慎断) 修订 28368，技能 sk-2746。本人黑色基本牌因弃置进入弃牌堆时可立即将这张牌当兵粮寸断使用，忽略距离。标准牌包的无懈窗口在判定时开启。仅测试五人经典身份局，S12 名单未列此版。保持默认关闭。

代码候选 752033ec0f7d898714686f06a19ed4f554c04624。不要单独迁移中间提交 9fdb89c。旧版在种子 0、座位索引 4 先后弃 13 和 42 后才到结束阶段询问。变体 81 从第 40 步开始弃 13，第 41 步即询问，选目标 0，第 42 步继续弃 42，第 43 步只剩目标 1、2、3 和放弃，选目标 1。变体 82 放弃首张，13 留在弃牌堆，无慎断公开事件，第二张仍可选目标 0。两次询问分别检查越权和旧指令失败不变、存档冷恢复后结果一致，发动时校验公开来源和判定区实体牌。

Lean 的弃牌倒计时证明对本版每张应弃牌预留至多一个额外选择，其他版本沿用原预算。验证投影中的选项、本人以外存活目标、重复兵粮、实体牌三次移动和恢复弃牌。篡改询问为继续弃牌、篡改已选目标、把已占用目标塞回菜单、将放弃改作未付款发动，分别在 40、41、42、41 步拒绝。Lean 依赖引擎投影的触发标志及目标表，不独立证明所有禁选规则和菜单完备性。

|种子 / 变体|终局及恢复、Lean 通过步数|轨迹 SHA256|
|---|---:|---|
|0 / 0|166|6909e2240d038fdd259887ee541523aea24258a5dcbba9a73735f116d3e49f75|
|0 / 81|169|38e58fb74de2120d7e6d6e61c40583971b07ae6fa8a3c618f57c8a6fdbbd3207|
|0 / 82|173|bf381cfe61e5a5cc4a9fa29fdc1fece2503c8fdd634aef280aaea2696216d354|

从第四批基线导出补丁，已用临时索引验证应用后的树一致。运行应用测试时使用干净的候选副本。

```sh
git diff --binary a21bfb1b0fb9dcf69e43bc0285b8c89ab22bdcab 752033ec0f7d898714686f06a19ed4f554c04624 > ../sd.patch
# SHA256 febdd8f550b7d5381daaa05f97f725aaa0195c1a2f98e35033feede12223a56a
git show ca47b102604f3be77ea2f1fbee9acf829cf44c53:docs/tasks/hero-bundles/deliveries/msgs-2731.json > ../msgs-2731.json
nsh check
nsh test tests/shenduan.test.ts
nsh test tests/h3-fourth.test.ts
(cd formal && lake build && lake env lean Audit.lean)
node tools/verify-h3-fourth.mjs .. 2731
sed 's/for id in .*; do/for id in 2731; do/' tools/h3-fourth-app.sh > ../sdapp.sh
sh ../sdapp.sh
```

本地 nsh check、lake build、Audit.lean 通过。定向 2 项、第四批回归 12 项、应用 3 项（选将加载、勇略、慎断）通过。逐张选择与取消在引擎复验，应用未单测连续两张。未重跑全仓 code/proof/art，未触发候选 Windows CI。其他来源的弃置、无合法目标、旧版中途存档跨版迁移、正式接入、立绘及声音授权、真实播放、独立签收均待验。本机报告短音效不可播放。
