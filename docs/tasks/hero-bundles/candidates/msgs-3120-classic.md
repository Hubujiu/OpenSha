# 毌丘俭 · 经典五人身份独立候选

仅在 `39ff1cff2ecb3cb184932a857896755369216a5d`（#138）上追加，不含其他并行候选。规则提交 `6118aad7319b25f862c65b631470a0625894a0b1`。本目录 JSON 为该提交的定向回执，未通过整将验收。合批须同时保留双方新增的花名册、注册、白名单、精确列表与驱动，不可整文件替换。

- [公开武将页](https://wiki.biligame.com/msgs/毌丘俭) 页脚 26745，魏、男、4 体力、经典身份。固定历史差异页需登录，改核同修订公开正文。[征荣](https://wiki.biligame.com/msgs/征荣) 43338、[鸿举](https://wiki.biligame.com/msgs/鸿举) 43499、[清侧](https://wiki.biligame.com/msgs/清侧) 43167。沿用 #60 对累计跨回合、单次多目标只计一次、随机取手牌或装备、场上牌为装备或延时牌的解释。未开放排位。
- [#60 原交付](https://github.com/Hubujiu/OpenSha/blob/b27aeb58a7d4739ea328c6764383255095bfa1f3/docs/tasks/hero-bundles/deliveries/msgs-3120.json) 的 SHA256 为 `1a4b65d238578fa7f50aa5e2aaabab76dabc3e00497758e343e8ef52bd8bbd28`。同提交 H4B2-Ibfd17db8.patch 的 SHA256 为 `6e5c8c13379423f8bd65a162fe51f3112d66199ef3c487cd403633e89444dbb2`。只抽取 3120，复用既有权属、阶段、牌区和支付。保留原局存档摘要，50 版环境重新生成轨迹。
- 种子 0，座号 4，283 步主忠胜。征荣 4 次，鸿举 1 次，清侧 4 次。实局鸿举摸三换一，分叉验证不换与换两对。清侧取消不扣荣、不弃牌、不发布。11 个选择点分别错席、越界、过期拒绝且原局不变，恢复后非本人无选项。Lean 在 43、43、256、256、257、258 分别拒绝六种反例。Lean 核查物理路径、觉醒条件、授权和通用账本，未独立证明随机分布或逐步重算征荣累计。
- 印刷事件 5 次缺音。清侧 4 次公开事件实际来源为 sk-3122，当前共享语音路由不支持，单列 blocked。未改 UI，未放宽 trackPilot。本地候选 JSON 不进正式回执目录。后续由共享路由维护者精确放行版本、技能、来源、分支和觉醒标记后，将独立诊断改接 trackPilot / reportPilot 并重跑。台词见交付 voice 地址，授权、立绘、音频、真实播放及独立复核均待验。
- 初始 nsh 单测内重复恢复触发 2000ms 中断。移至 Node 驱动保留多次恢复，未调超时。nsh check 通过，guan-pilot 3/3，hero-pilot 5/5，qingjian-migration 3/3，Guan.test.tsx 默认 1/1。临时归档开启试点并指定 msgs-3120-classic，Chromium 实选、读档发动征荣 2/2。未启动全标准、Windows 或其他模式。

## 复验

在 formal 运行 `lake build`、`lake env lean Audit.lean`、`.lake/build/bin/rules generate ../.nsh/generated.ts` 并与 engine/generated.ts 逐字节比较。回根目录运行 `node tools/verify-guan.mjs`。私有回放留在 .nsh/verify。合批完整验证沿用 tools/verify.mjs，已追加 guan。

以下对比 50 版顺序、场景及选将后存档恢复与投影，不替代 50 版全量实局。基线归档只用于本地复验。

```sh
mkdir -p .nsh/base50
git archive 39ff1cff2ecb3cb184932a857896755369216a5d engine standard content | tar -xf - -C .nsh/base50
node --input-type=module <<'JS'
import assert from "node:assert/strict";
const load=async root=>Object.assign({},...await Promise.all(["standard/hero-pilot.ts","engine/index.ts","engine/kernel.ts","engine/generated.ts"].map(f=>import(root+f))));
const a=await load("./.nsh/base50/"),b=await load("./");
assert.equal(a.pilotKeys.length,50);
assert.deepEqual(b.pilotKeys,[...a.pilotKeys,"msgs-3120-classic"]);
assert.deepEqual(b.pilotRoster.slice(0,50),a.pilotRoster);
for(const key of a.pilotKeys){
  const old=a.pilotIdentity(5,key),mode=b.pilotIdentity(5,key);
  assert.deepEqual(old,mode);
  let m=a.newMatch(old,1);
  while(m.state.draft)m=a.submit(m,a.legalActions(m.state)[0]);
  const saved=a.encode(m),restored=b.restore(mode,saved);
  assert.equal(b.encode(restored),saved);
  assert.deepEqual(b.project(restored.state),a.project(m.state));
  console.log(key,"OK");
}
JS
```
