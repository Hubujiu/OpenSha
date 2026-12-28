# 毌丘俭经典身份候选 · 26745

仅追加到 52 版基线，默认关闭。未授权立绘、录音、实际发声、独立复核和排位均不签收。保留 [来源修订](https://wiki.biligame.com/msgs/index.php?title=毌丘俭&oldid=26745) 和 [逐技清单](integration/msgs-3120-classic.json)。

| 来源 | 固定提交 |
| --- | --- |
| 52 身份，#143 run 52196608643 | 9e128dde8909271dd65cae3763f6bec0de022b0d |
| H4 #60 | b27aeb58a7d4739ea328c6764383255095bfa1f3 |
| 独立 283 步及旧拒绝记录 | a974ce0072bec155f9eb9a7708ec1d212f9d5c0c |
| 清侧授权补丁 | f3a5c8ef1a29f367249851fa97513fa0bd91679b |

五人种子 0，第 4 席。征荣 4、鸿举 1、清侧 4，11 处私有选择，主忠终局。旧清侧 4 次未获路由，现仅允许公开觉醒且技能来源为 sk-3122 的 sk-3123/base。9 次均缺音。实局及 6 个裁决反例由标准驱动追加执行。独立对照另查 7 个缺字段和错代反例。旧 50 独立回放与现行回放仅相差全程空的牵招与界马岱字段，不接受只含其一的毌丘俭回放。没有新增协议字段。

## 定向复验

在含下列历史对象及独立候选对象的仓库根目录运行。旧树仅导出到新的临时测试目录。Lean 采用当前构建。应用测试另在临时归档开启试点并指定此版本，源码保持默认关闭。

```bash
set -e
(cd formal && lake build && lake env lean Audit.lean)
mkdir -p .nsh
formal/.lake/build/bin/rules generate .nsh/guan-generated.ts
cmp engine/generated.ts .nsh/guan-generated.ts
nsh check
for t in tests/{guan-pilot,hero-voice-route,qingjian-migration,hero-pilot}.test.ts Guan.test.tsx; do nsh test "$t"; done
node tools/verify-voice-life.mjs
node tools/verify-guan.mjs
for pair in 49:a566da41e10ad60bc79214d95f7bac5d953d363f 50:39ff1cff2ecb3cb184932a857896755369216a5d 51:c35283f9af954ee51771c16d2d020adb45e77ba1 52:9e128dde8909271dd65cae3763f6bec0de022b0d; do
  out=.nsh/base${pair%:*}
  mkdir "$out"
  git archive "${pair#*:}" engine standard content tools tests docs/tasks/hero-bundles/integration | tar -xf - -C "$out"
done
(cd .nsh/base52 && node tools/compare-preflight/real-jie-dai.mjs 32 mount --host-only)
node tools/verify-h4b-chen.mjs --host-only
node tools/compare-preflight/real-borrow.mjs --host-only
node tools/compare-preflight/real-jie-dai.mjs 32 mount
node tools/compare-preflight/real-qian.mjs --host-only --take-fixed
node tools/compare-preflight/legacy49-wire.mjs --old-root .nsh/base49
node tools/compare-preflight/legacy50-qian-wire.mjs --old-root .nsh/base50
node tools/compare-preflight/legacy51-dai-wire.mjs --old-root .nsh/base51 --old50-root .nsh/base50 --old49-root .nsh/base49
node tools/compare-preflight/legacy52-guan-wire.mjs
```

输出位于 `.nsh/verify/msgs-3120-classic.candidate.json`、`.nsh/ci/reports/hero-pilots/msgs-3120-classic.json`。旧 52 全部检查选将、存档恢复及投影，完整旧局按 49 至 52 各一局核验。基线 CI 不能替代该候选累计验证。
