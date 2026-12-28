# 历史双人排位 · 曹仁

从 #154 03abe9bb8f588e877a1348d014ed77c68a30ef00 树 b771326de21eefbc9eb9fddc745e1d98d776384f 分出。在身份 52 版 9e128dde8909271dd65cae3763f6bec0de022b0d（52196608643）减历史 29 版余下的 23 版中，仅选 H4B 已认领的曹仁。检查开放 PR 与排位分支未发现同版在制排位。#61 65f039742f8de9929302607dd711c85a4a1025d7 原交付原样保留。

[移动版公告](https://www.sanguosha.cn/pc/news-detail-2438.html) 2026-11-30 16:00:05 发布的 2026 S12 双人排位[正式将池](https://www.sanguosha.cn/storage/uploads/images/aofdzET6sdBLNR4y2bC3sMQ3ful9w2Ij87qpe4sR.png) 神话再临区第 2 行第 1 列明列曹仁，图片 SHA256 为 93741a9fa8a2f182812efa087ca81a3bbd1437bd57ead9e90abda36e70c4967a。仅据此确认该季入池。规则取身份路径已验证的[曹仁](https://wiki.biligame.com/msgs/曹仁?oldid=34822) 魏男 4，唯一印刷技[据守](https://wiki.biligame.com/msgs/据守/曹仁?oldid=20562) sk-1991，结束阶段可摸三张牌然后翻面。公告本身未给技能修订号。排除 SP 曹仁 msgs-3833-classic、谋及界版本。

仅本地历史规则交集。现行资格、联网积分、授权音画、实播及独立整将审核均待验。交付台词为原创草案。

## 复跑路径

从登记表进入 `rankedPairs("msgs-1990-classic")`，使用 S12 的 18 位基础将加本版，沿用每席三个私有候选，未扩大旧版将池。默认构建开关保持关闭。隔离测试副本在 content/ranked.ts 设置 enableRankedPilot 为 true、rankedVersion 为本版，执行 `nsh test RankedPilot.test.tsx --filter 'mode 10'`，从大厅进入并选将。仓库原配置执行 `nsh test RankedCaoRen.test.tsx`，用真实存档在第 14 和 57 步恢复并按下发动。另执行 `nsh test tests/ranked-cao-ren.test.ts` 核对异版、越权、过期、越界拒绝无变更，确认选择保密、放弃无收益无技能语音、发动后摸三翻面并跳过一回合。

| 种子 | 位置 | 步数 | 结算 | 据守发动步 | 生命周期 |
|---|---|---|---|---|---|
| 0 | 0 | 99 | 胜 | 15、58、80 | 入场、胜利 |
| 18 | 0 | 61 | 负 | 13、46 | 入场、死亡、失败 |
| 0 | 0 | 58 | 分支前缀 | 15，第 58 步放弃 | 入场 |

先在 formal 执行 `lake build rules` 和 `lake env lean -DautoImplicit=false -DwarningAsError=true Audit.lean`。回仓库根目录执行 `node tools/verify-ranked.mjs` 与 `node tools/verify-ranked-results.mjs`，分别核对[逐版回执](ranked/msgs-1990-classic.json)与[公开事件摘要](../../../tools/ranked-ren-reference.json)。回执含首次技能恢复、命令拒绝和按技能来源区分的地址，私有牌面与输入轨迹不入库。结算驱动对 #147 的 28 版 65 局及 #154 的 29 版 68 局保留独立断言，曹仁追加两局及一个放弃前缀。相同种子的前缀不另算终局。平局在当前本地双人终止规则下不可达，保留草案与伪平局拒绝测试。所有触发均为缺音事件。
