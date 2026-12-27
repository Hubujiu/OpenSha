# 6 / 9 页组配置压力小测（不真实写、不真实发）

2026-12-27 · 使用最新可读固定来源：#15 `09523af7da093e94d98c7906faf096faf236aa09`（含甘夫人冲突hold），#19 `4d5a7f8818a6e0cbc9510f2f4c5373bc1a039a8f`，#41 `cf89f7466c3b8e28fa99640d2edabdfc5f427911`，#71 `a75f45a15aa17ef1f2d25caf551b1ffe9936a247`，#73 `3cd994ee6aa68b71f190896e4f2c79fef9715b99`。原始 `occupancy-20261227-2311.json` 仍是 blocked admission，个人额度无新增。测试全程内存中模拟正常释放、admission、CAS及发送回执，仅评估控制路径，不代表额度恢复或 Agent 完成开发。

## 结果

三批60页，保持47候选/13硬拒：H1 18页29键、H2 10页20键、H3 16页24键、H4 3页4键。H4/H4B在制，P0失败不可发送；甘夫人经典版等13页仍冻结。每页最多2版，所以按真实情况配置 `maxVersions=2*maxGroups`，完整伴生版计入版本预算。

| 串行登记控制路径 | 第一轮H1/H2/H3 | 第一轮页 / 版 / 伴生 | 第二轮H1/H2/H3 | 第二轮页 / 版 / 伴生 | 累计 mock CAS / receipt |
|---|---|---|---|---|---|
| 每线6页 | 6 / 6 / 6 | 18 / 30 / 12 | 6 / 4 / 6 | 16 / 26 / 10 | 68 / 34 |
| 每线9页 | 9 / 9 / 9 | 27 / 45 / 18 | 9 / 1 / 7 | 17 / 28 / 11 | 88 / 44 |

H2 初始10页，首轮6/9后第二轮严格只取余下4/1；9页配置第二轮H3也仅剩7。不得用特殊、已领、伴生版、同名另一版或H4占用来凑数。9页两轮覆盖全部44个非占用候选，剩3个H4仍不派。每次实际调用测试的 planner、executor、纯CSV blob补丁；全表非目标行逐字节比对；每组选中所有版共同变更，国战/巅峰标 `claimed-deferred-mode`，未计完成。下一组重新解析两表、计算新的模拟ref/blob和下一个未用batch标签，旧邻组预案拒绝，已登记组不再被规划。每个scope模拟send回执一次，taskId不重复。

存档 [pressure-result-20261227.json](pressure-result-20261227.json) 为实际运行输出（含固定源摘要、配置、逐组选中公开版键、模拟CAS/receipt数量、时间及异常结果）。连续两次运行去掉非确定的 `elapsedMs` 后完全一致，确定性 JSON SHA256 `5b80e883680a0182211e97865cbf8345ac9e54c4ae88ff8c4043315be43710d2`。保存样本6页两轮4037/1732ms，9页2771/1747ms；复测3228/1507ms、3042/1810ms。仅本机Node控制路径，不能用这些毫秒推算真实GitHub、云任务、Lean、立绘/声音或验收速度，也不声称9页比6页实测生产更快。

故障还原：第二账本CAS模拟失败时第一侧已一写，0 mock sends，当前组需核对，持有的原任务不会重新出现；send超时不确定时1个模拟待发提案、0确认、0重发；模拟占用H1 running后新提案为0。**实测 planner 独立重跑会继续给其他18页候选，因为它不是全局事务执行器。** 因此实际协调者必须将同一私有journal目录中任何待写/待发/需核对状态作为全局串行登记阻断，不得绕开未决状态改下一组。`pressure.mjs` 的串行测试明确在未决时停止，不能宣称#73已实现跨分支原子事务或全局服务锁。

## 重跑/实际使用的最小配置

无需Lean/NSH/GPU，已有本地Git对象即可运行（缺固定对象会失败，不静默跳过）：

```sh
# 与 #71 README 相同的两个gate parser固定字节
mkdir -p .nsh/dispatch-gate
git archive cf89f7466c3b8e28fa99640d2edabdfc5f427911 tools/hero-acceptance/index.mjs tools/hero-matrix/index.mjs | tar -x -C .nsh/dispatch-gate
node tools/hero-dispatch-executor/pressure.mjs --gate-root .nsh/dispatch-gate --groups 6,9 > .nsh/dispatch-pressure.json
```

建议额度和实际接单能力恢复后，**先用真实最新occupancy**，三个空闲lane可用6组（较小批）或9组（较大批）预热规划。`initialLaneProfiles` 可直接取配置示例：H1/H2/H3当前下一批tag分别13/11/06，`maxGroups:6,maxVersions:12` 或 `maxGroups:9,maxVersions:18`。任何一次已登记后都须重新对照本lane最新batch标签和两表，下一组使用新CAS预案；quota实际blocked/unknown一律不执行。具体CLI见 #71和#73 README，必须刷新精确三ref、最新源与占用、获得整页独立释放确认、实时正常admission和精确send capability，绝不拿本次模拟摘要当实际申请。

真实生产工作不是mock receipt即完成：本测试为测控制路径，让模拟任务立即获得虚构回执并停止占用；真实running lane仍会被#71阻挡，不能据此声称一条lane可同时真实运行9个云任务。多人生产可在确认现有任务完成/合法容量后继续；若需要一个现存会话承接多页组，应由协调方明确批次能力及任务范围，不能把本压测误作外部并发发单适配器。实际账本写=0、实际发单=0、正式验收=0，不合main、不部署。
