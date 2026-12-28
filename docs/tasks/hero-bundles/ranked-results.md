# 十二版双人排位结算复验

范围为 #39 原十二个经典版，复用本地历史试点。基线 [1895bc8](https://github.com/Hubujiu/OpenSha/actions/runs/52178665387) 的标准 CI 仅覆盖基线。此次定向复验从实际 `rankedPairs` 选将、提交指令，经 `perspective` 和 `pilotSpeech` 到终局。不开联机、积分或新将池。

## 正式名单和本地版本

[2026 S12 公告](https://www.sanguosha.cn/pc/news-detail-2438.html)的[双人排位正式将池](https://www.sanguosha.cn/storage/uploads/images/aofdzET6sdBLNR4y2bC3sMQ3ful9w2Ij87qpe4sR.png)原图 SHA-256 为 `93741a9fa8a2f182812efa087ca81a3bbd1437bd57ead9e90abda36e70c4967a`。表中行列均从各分区左上角起按 1 计。仅六个名称在列，公告未给出技能修订号。未列只表示该图未见同版名称。历史换入、移除来源见各链接的 eligibility 和[来源记录](ranked-sources.md)。未核实当前服务器可选资格，不把同名、标版、界版、谋版或不同赛季互换。

胜负栏为种子 / 提交步数 / 公开 result 事件序号。星号表示目标已阵亡后团队取胜。原局保留，另找相反结果，程昱保留两条原胜局。

| 原回执及修订 | S12 名称位置 | 胜局 | 负局 |
| --- | --- | --- | --- |
| [王濬](ranked/msgs-4743-classic.json) 35663 | 未列 | 9/165/366 | 1/131/301 |
| [裴秀](ranked/msgs-4367-classic.json) 33910 | SP 6行5列 | 130/299/784 ★ | 5/325/724 |
| [界张嶷](ranked/msgs-13237-classic.json) 38562 | 未列 | 5/76/157 | 135/93/223 |
| [羊祜](ranked/msgs-3670-classic.json) 38095 | 未列 | 5/87/241 | 9/314/998 |
| [SP蔡文姬](ranked/msgs-3807-classic.json) 41430 | SP 6行6列 | 2/119/301 ★ | 17/118/254 |
| [界吴懿](ranked/msgs-12409-classic.json) 35968 | 界一将成名 2行1列 | 0/90/199 | 4/162/344 |
| [谋郭攸之](ranked/msgs-17464-classic.json) 40681 | 谋攻篇 4行4列 | 8/40/78 | 4/136/249 |
| [SP曹仁](ranked/msgs-3833-classic.json) 41427 | 未列 | 9/81/200 ★ | 5/129/274 |
| [程昱](ranked/msgs-3998-classic.json) 31044 | SP 2行3列 | 0/132/305、4/141/319 | 5/168/434 |
| [界周仓](ranked/msgs-2973-classic.json) 27963 | 未列 | 5/61/162 | 1/223/519 |
| [谋黄忠](ranked/msgs-3525-classic.json) 38004 | 未列 | 5/62/155 | 9/75/189 |
| [谋马超](ranked/msgs-3521-classic.json) 38176 | 谋攻篇 1行8列 | 5/133/283 ★ | 51/126/291 |

## 本地平局不可达

[本地双人规则](../../modes/teams.md#L23)采用 ABBA 两队，无候补。未阵亡的濒死席仍属在场。[阵亡](../../../engine/identity.ts#L105-L127)每次仅移除一席，[判胜](../../../engine/contest/verdict.ts#L96-L122)紧随其后，先于队友补牌。进行中有两队，每次阵亡最多减少一队。若只余一队，当即清空待处理效果并终局，不能再执行下一次阵亡。即使一条命令触发多次伤害也逐人判断。此规则没有超时或牌堆耗尽判和的入口。结论仅适用于本地排位试点。

[Lean](../../../formal/OpenSha/ContestReplay.lean) 的 ranked_death_preserves_side 在一次至多减少一队的前提下排除空集。驱动逐一按公开阵亡事件重建在场席，核对每次阵亡前确有两队，首次只剩一队后立即出现对应结果。ranked_history_no_draw 证明通过加强后有效性检查的排位历史不能以平局结束。Lean 检查回放投影，未形式化整个 TypeScript 调度器。

基线用裴秀种子 5 终局的副本伪造全员阵亡，单独调用 checkContest 未拒绝，resultVoices 还生成了 draw 地址。未发现真实玩法或读档能产生该状态。现拒绝仍有胜队却填平局、全员阵亡两类负例，伪造平局不产生地址。保留十二条 draw 台词草案，实局平局不适用。

## 定向复跑

```sh
(cd formal && lake build rules && lake env lean -DautoImplicit=false -DwarningAsError=true Audit.lean)
nsh check
nsh test tests/ranked-pilot.test.ts
nsh test tests/hero-voice-route.test.ts
node tools/verify-ranked-results.mjs
```

逐版结果见本地 `.nsh/ci/reports/ranked-results.json`，含提交、树、工作区状态和公开事件，临时私有投影用后删除。25 局 3486 步中有 142 次技能、25 次登场、16 次阵亡、13 次胜利及 12 次失败取址。另 9 段分支 278 步有 20 次技能和 9 次登场。每个完整回放另测两种非法平局，Lean 合计拒绝 50 份。原局与原分支的技能序列按已有回执逐项核对。

按版本、类型、来源、分支和技能核对台词。登场与结算仅本人取址，阵亡对其他席可见。实测隐藏或错配静默、恢复终局前最后一步得到相同状态、终局不再接受操作、游标恢复不重播。谋马超马术仅修正距离。清单有地址但缺文件及未录音两类均无获批可播音频。真实发声、同步字幕、听审、立绘授权、Windows 原生和独立验收待核。
