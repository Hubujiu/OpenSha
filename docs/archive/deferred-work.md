# 后续工作与精确提交

> 本页保留前一轮25将基线收敛时的历史状态。54版累计规则及其注册表、技能/事件基础已在后续成果整合中转为产品实现；当前范围见[统一接入记录](../milestones/completed-work-integration.md)。下表中的“后续/未进入”按原记录时间理解。

本索引保留五人本地试玩收敛时的工作状态。新局交付使用现有 25 将，下面的迁移、更多武将与模式、媒体及工具实验不作为本轮前置条件。原远端分支和 PR 继续保留；完整机器索引见 [deferred-work.json](deferred-work.json)，全部 222 个历史 PR 的头提交和状态见 [pull-requests-before-five-player.json](pull-requests-before-five-player.json)。

## Noname 交接已经完整归档

`handoff/noname-mapping-20261228` 的 `f0e21832552530b82dedf38b0250eaac10e9ebfe` 已保存为[完整补丁](noname-mapping-20261228.patch)，包含 #177、#203、#205–#208、#211–#212、#214–#217、#219–#221 中原交接列出的组件；以[原 blob 索引](noname-mapping-20261228.blob-index.json)为准确文件映射。恢复方法见[归档说明](README.md)。

原交接完成静态清点和部分受限能力验证，但完整技能、完整武将正式准入为 0，组合运行验证未完成。一键 importer 尚未实现。将它们保存到 main 不会改变这些原始状态。

## 未进入本轮运行链的关键 PR

| PR | 精确头提交 | 保留时状态与用途 |
| --- | --- | --- |
| [#17](https://github.com/Hubujiu/OpenSha/pull/17) | `d498b68fa7084f58cd0307f5b4b76dfc2ef7df8a` | 稳定版本键注册表候选，保留供后续补将使用。 |
| [#18](https://github.com/Hubujiu/OpenSha/pull/18) | `8d46dacb9d11378fd8ded07cb81d0eb9c249647a` | 逐武将公开事件与播放队列基础，当前使用主线已有资源。 |
| [#20](https://github.com/Hubujiu/OpenSha/pull/20) | `ca029bdc4e50c9d01c3dd1ae4dfe048931437c67` | 版本规则包基础；后续有实际武将需要时再接入。 |
| [#24](https://github.com/Hubujiu/OpenSha/pull/24) | `a869c8c4a4686a2a5f13f607f5e65cc2cb94a317` | 30 版五人身份候选，默认关闭；分支已有独立结果，完整角色交付尚未完成，按武将提取。 |
| [#41](https://github.com/Hubujiu/OpenSha/pull/41) | `cf89f7466c3b8e28fa99640d2edabdfc5f427911` | 全量逐将验收矩阵，保留资料，不要求本轮完成全量媒体。 |
| [#54](https://github.com/Hubujiu/OpenSha/pull/54) | `1bb1fd21e43c0ac2643a69b3f23cc21c2f0ca570` | 新武将语音接线，依赖试点分支，未纳入标准 25 将试玩。 |
| [#65](https://github.com/Hubujiu/OpenSha/pull/65) | `7e682b03940cd6d344d6f7c54657743199ff29ac` | 独立共享预算与证明实验，没有 live runtime/EndPlay/UI 接入，不是本轮前置修复。 |
| [#72](https://github.com/Hubujiu/OpenSha/pull/72) | `ed20c42f021a3b999a2b6c53f5e7db947d0921e0` | 独立生产补丁索引，按其精确版本寻找后续补将候选。 |
| [#109](https://github.com/Hubujiu/OpenSha/pull/109) | `a68cbc6ff2298af4008450e9cbde39489bcd293d` | 两行导航完成等待，原精确 CI 成功；本轮仍在整合树复验。 |
| [#114](https://github.com/Hubujiu/OpenSha/pull/114) | `08b91eb581ba98d91b3221ef20f22bb2be7d1384` | 失败 JUnit 摘要工具候选，不影响现有游戏规则。 |
| [#128](https://github.com/Hubujiu/OpenSha/pull/128) | `5344cdee8e83e0ca5f31bade8c831bfd0357206c` | 真实 Windows proof 性能采样，不能当作本轮成功记录。 |
| [#129](https://github.com/Hubujiu/OpenSha/pull/129) | `2a7e2925bd6a2c8aff5da11e0f4890638be539ad` | 同树冷热编译实验，结果不能外推到修改后的版本。 |
| [#134](https://github.com/Hubujiu/OpenSha/pull/134) | `876e247c80bbff8adae4678f98f90c2a35d82e5e` | 相邻真实版本增量编译实验，可供后续针对性优化。 |
| [#158](https://github.com/Hubujiu/OpenSha/pull/158) | `2927f595c21c2f6f0966c867698b2c5c43e60c9d` | 历史双人排位第 30 版候选；本轮只开放五人身份局。 |
| [#160](https://github.com/Hubujiu/OpenSha/pull/160) | `0e4568f17958e603f9d4dda75afa1f97fb6c429a` | 54 版累计身份候选，CI-only；不是新 Noname canonical 导入完成数，后续逐将采用。 |
| [#178](https://github.com/Hubujiu/OpenSha/pull/178) | `16a30a451582c39547059d76393de404d2eead57` | 原运行时观察与对照实验，不是本轮运行依赖。 |
| [#179](https://github.com/Hubujiu/OpenSha/pull/179) | `9ef604235c46c935c03c9b1c7f4d37f36efcfd25` | 原图元数据和几何工具，不等同于实际素材审核。 |
| [#181](https://github.com/Hubujiu/OpenSha/pull/181) | `e0cee9ce35459ac8d383ffacd94e26a3a2c85d1a` | 逐版原图证据队列。 |
| [#183](https://github.com/Hubujiu/OpenSha/pull/183) | `39804a4553028b2650c31d6e0d23ef7a45864c28` | 源事件只读观察与有限私有视图实验。 |
| [#184](https://github.com/Hubujiu/OpenSha/pull/184) | `5ce620f4cba480622dcc84a8a8fc71a4083aa8c7` | 离线逐版视觉评审工具。 |
| [#185](https://github.com/Hubujiu/OpenSha/pull/185) | `02b2ef46ee357ff515dd7e9cf93dd6b050dba141` | 浏览器调度器录放实验，完整 source App 等价仍未完成。 |
| [#186](https://github.com/Hubujiu/OpenSha/pull/186) | `6c6a2ccf853d0aed867bee3561dde9f8639d5908` | 独立门禁测试通过不等于完整运行准入；生产 gate 仍 HOLD。 |
| [#192](https://github.com/Hubujiu/OpenSha/pull/192) | `1253dd90316b556e19290ba5143a3a69ecbc3f91` | 原版终局观察已记录，严格回放与物理全局证据仍 HOLD。 |
| [#202](https://github.com/Hubujiu/OpenSha/pull/202) | `9b0c47d249981ec38ebde1e481ff76749f140650` | 133/133 范围门禁测试；生产 exit 2，十次 App 实验未达到完整验收。 |
| [#222](https://github.com/Hubujiu/OpenSha/pull/222) | `02825d36e1a85ab57c57c5b686ecb6a12670a147` | kernel.mjs:68 assert(end) 专项失败；需检查 pending 选择，尚未完成。 |

#109 的测试同步改动由本轮整合者提取并复验；它不是新增游戏功能。其他候选以后按实际补将需求提取，不整批激活。

## 未单独形成 PR 或需要额外定位的分支

| 分支 | 精确提交 | 保留时状态 |
| --- | --- | --- |
| `coord/noname-native-activation` | [`7d8346e956934663da916bcdc0925942fcbead7d`](https://github.com/Hubujiu/OpenSha/tree/7d8346e956934663da916bcdc0925942fcbead7d) | Host 82 步实验通过；完整 Lean 与整合回归未完成。 |
| `coord/noname-native-activation-audit` | [`435cf9fbd62476518199c1012ccac4ef37bdf08d`](https://github.com/Hubujiu/OpenSha/tree/435cf9fbd62476518199c1012ccac4ef37bdf08d) | Scoped checkout 缺 engine/tsconfig.json，TypeScript 检查失败；不能声明 Lean 验证完成。 |
| `coord/noname-native-activation-old-compat` | [`e61f48dc777426791adc5deaf04681396d0f93f7`](https://github.com/Hubujiu/OpenSha/tree/e61f48dc777426791adc5deaf04681396d0f93f7) | 一条 17 步旧 fixture 字节一致，不等于全部旧规则回归。 |
| `coord/noname-eligible-closure-rank` | [`c55480f6f87068e05d10eb3e8d2158e141e3ab2c`](https://github.com/Hubujiu/OpenSha/tree/c55480f6f87068e05d10eb3e8d2158e141e3ab2c) | 仅 schema/机制交接；get.type 第三参 false 的最小修正尚未复验；尚无运行通过的 importer。 |
| `collab/hero-portraits` | [`4d5a7f8818a6e0cbc9510f2f4c5373bc1a039a8f`](https://github.com/Hubujiu/OpenSha/tree/4d5a7f8818a6e0cbc9510f2f4c5373bc1a039a8f) | 逐版立绘任务与既有成果保留；不继续全量生产，不把元数据视为成品。 |
| `collab/hero-voices` | [`edf693c9cc7ee519720523c818842034c5b2596a`](https://github.com/Hubujiu/OpenSha/tree/edf693c9cc7ee519720523c818842034c5b2596a) | 逐版语音任务与来源资料保留；本轮使用主线已有资源。 |

失败原因和旧通过记录来自[原交接](noname-mapping-20261228.handoff.md)及机器索引中的实际 run URL。它们绑定原候选，不代表当前产品提交；例如 activation 的缺配置失败不能被描述成已定位的引擎语义错误。

## 后续采用方法

从精确提交在独立分支提取一个武将或一组必要共享机制，明确版本后在当前五人基线上完成实际选将、技能、AI、恢复与终局验证。已有媒体和模型边界按原来源保留。未经当前整合树复验的旧证据不能自动升级成新版本完成。
