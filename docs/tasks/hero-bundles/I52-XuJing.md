# 许靖经典 · 五人身份试点

独立追加于 9e128dde8909271dd65cae3763f6bec0de022b0d，树 f050c1971d1f78152cc6434f11a1f87c9933a024。默认关闭，排位未开放。对应[逐项清单](integration/msgs-2584-classic.json)。

[H1 原交付](https://github.com/Hubujiu/OpenSha/blob/0b38110b424e7120df4b262db4a6329d79fb845f/docs/tasks/hero-bundles/deliveries/msgs-2584.json)及[原八局说明](https://github.com/Hubujiu/OpenSha/blob/0b38110b424e7120df4b262db4a6329d79fb845f/docs/tasks/hero-bundles/H1-16.md)保持冻结，含 dcb3450e7ecc97175021d09284b471fa147349d2 的四人和八人隔离记录。未计入下表。复取[许靖](https://wiki.biligame.com/msgs/许靖) 36611、[博名](https://wiki.biligame.com/msgs/博名) 43286、[恶荐](https://wiki.biligame.com/msgs/恶荐) 43088，三页原始 HTML SHA-256 均与交付一致。只取当前经典规则，排除旧赠牌和同类弃置。

| 五人种子 | 座位，从 0 起 | 终局 | 步数 | 私有选择恢复 | 展示 / 摸牌 / 使用 / 授牌 / 失去 |
|---|---:|---|---:|---:|---|
| 1 | 0 | 反贼 | 219 | 38 | 10 / 6 / 7 / 11 / 6 |
| 2 | 2 | 主忠 | 255 | 49 | 14 / 11 / 5 / 11 / 8 |
| 18 | 3 | 主忠 | 246 | 24 | 11 / 5 / 5 / 3 / 3 |

种子 1 第 14、93 步分别从牌堆、弃牌堆取得黑桃。第 18 步两张恶荐并存，第 26 步第一张离手无体力变化，第 27 步最后一张离手失去体力并令许靖摸牌。种子 18 第 174 步博名用酒。每局检验非法席位、过期、越界、取消分支、旁观者不可见、保存恢复、技能事件及恢复不重播。TS 与 Lean 对相同的十个损坏前缀逐步定位，另由 Lean 拒绝去掉整组界马岱字段的伪旧协议。

无许靖的旧局不增加投影字段。选将期间已经选中许靖时只投影空账本，开局后才在宿主绑定。私有 xj 记录博名用牌候选、恶荐目标与随机状态、各席标记。Lean 复核实体支付、抽样与剩余牌序、标记首次离手清除。普通回放保留原牌堆定理，另有 xuOrder_legacy。宿主提供合法菜单与目标，Lean 不独立推导所有触发时机。整表合同仍检查精确顺序，旧界马岱测试固定检查第 51、52 位，消除追加后相对末位漂移。

## 待核

沿用 H1 的试验解释，首次零交集可使用手牌、两堆黑桃合池等概率、标记不随转手继承。上述细节缺独立裁定。额外回合、转化牌、非直接转移、长链目标和多席同时失牌未穷尽。禁止据此放行正式版本。116 次公开技能地址均缺音，未获授权音画、未验真实发声、未独立签收。

## 复验

在带历史对象的干净目录运行。临时 Chromium 试验只在另一个导出的工作目录将 content/hero-pilot.ts 开关打开并指定 msgs-2584-classic，再运行 nsh test XuJing.test.tsx --target web --browser 指定的 Chromium 路径。

```bash
set -e
mkdir -p .nsh
(cd formal && lake build && lake env lean Audit.lean)
formal/.lake/build/bin/rules generate .nsh/xgen.ts
cmp engine/generated.ts .nsh/xgen.ts
for pair in 49:a566da41e10ad60bc79214d95f7bac5d953d363f 50:39ff1cff2ecb3cb184932a857896755369216a5d 51:c35283f9af954ee51771c16d2d020adb45e77ba1 52:9e128dde8909271dd65cae3763f6bec0de022b0d; do
  out=.nsh/base${pair%:*}
  mkdir "$out"
  git archive "${pair#*:}" engine standard content tools tests docs/tasks/hero-bundles/integration | tar -xf - -C "$out"
done
(cd .nsh/base52 && node tools/compare-preflight/real-jie-dai.mjs 32 mount --host-only)
node tools/verify-h4b-chen.mjs --host-only
node tools/compare-preflight/real-borrow.mjs --host-only
node tools/compare-preflight/real-qian.mjs --host-only --take-fixed
node tools/compare-preflight/legacy49-wire.mjs --old-root .nsh/base49
node tools/compare-preflight/legacy50-qian-wire.mjs --old-root .nsh/base50
node tools/compare-preflight/legacy51-dai-wire.mjs --old-root .nsh/base51 --old50-root .nsh/base50 --old49-root .nsh/base49
nsh check
for f in tests/{xj-boming,xj-ejian,hero-pilot,qingjian-migration,hero-voice-route,h2-jie-dai-pilot}.test.ts XuJing.test.tsx;do nsh test "$f";done
node tools/verify-voice-life.mjs
lean formal/XuJing.lean
node tools/verify-xj.mjs
node tools/compare-preflight/real-jie-dai.mjs 32 mount
node tools/compare-preflight/legacy52-xj-wire.mjs
```

回执见 `.nsh/verify/xj/` 与 `.nsh/ci/reports/hero-pilots/msgs-2584-classic.json`。远端标准验证留待累计合批。
