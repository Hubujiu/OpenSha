# 王甫赵累 · 五人标准身份候选

仅以 52 将 `9e128dde8909271dd65cae3763f6bec0de022b0d` 为基线。只迁入 [王甫赵累经典 570@35257](https://wiki.biligame.com/msgs/王甫赵累) 和 [殉义 612@25344](https://wiki.biligame.com/msgs/殉义)。原 [#150 精确隔离源码](https://github.com/Hubujiu/OpenSha/tree/c11e1306d554ac13d3f5f5fce9437154bd8db74d)、[原 CI](https://github.com/Hubujiu/OpenSha/actions/runs/52199446234/job/161417609594) 及 4/8 人七局证据仍独立有效，但不代表这个五人候选。旧清单逐字保留。

规则接入沿用普通身份选将、真实伤害扣减、选项与回放，不自动开放排位，也不混入已存在的标准 54。五人固定 seed 0 / 1 分别 311 / 318 步；seed 0 实际完成初选、多人回合、摸牌、弃置、死亡改选，并从同一合法询问派生放弃分支；玩家视角不返回内部收据，不向其他席位透出选项。两条五人主轨迹由通用 Lean 核验，同轨迹修改开局行动席与越界选项均被拒绝。独立 Lean 定理不宣称证明 TS 等价。

- `nsh test tests/wz.test.ts` 六组行为；`nsh test tests/h2-jie-dai-pilot.test.ts` 核对完整旧名单、注册与先后位置，以及界马岱身份隔离。
- `cd formal && lake build rules && lean WangFuZhaoLei.lean`；`node tools/compare-preflight/real-wz.mjs 0 --nonlord`、同命令 seed 1。
- 现行未改动的 `real-jie-dai.mjs 32 mount` 与 `legacy51-dai-wire.mjs` 通过；后者本轮运行的是当前真实钱/界马岱轨迹及严格旧格式投影与拒绝矩阵，未重跑历史仓库的可选 cross roots。原52基线已有历史字节比对证据，不混同为本轮结果。
- 本轮比对未验证原服复杂致死/自伤/链传/多技能同窗精确顺序，继续 hold；没有音画、排位、整将或正式合批签收。无专有素材导入。

[候选公开证据清单](deliveries/msgs-570-formal-candidate.json)
