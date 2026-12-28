# 既有成果统一接入五人产品

## 目标与来源

在五人基线 `e4466b5c61d128b788fe03b0efc9bed2adc7150b` 上，把已有可用成果真正接入应用。

| 成果 | 来源 | 本次采用 |
| --- | --- | --- |
| 五人基础与旧档保护 | [PR #223](https://github.com/Hubujiu/OpenSha/pull/223) | 保留实际开局、201步整局用例、Windows/Web 打包 |
| 54 个扩展武将版本 | [PR #160](https://github.com/Hubujiu/OpenSha/pull/160)，`0e4568f17958e603f9d4dda75afa1f97fb6c429a` | 复用累计引擎、模块、注册表、Lean 和回归；新增产品选择与恢复入口 |
| 新水墨启动页 | [原 PR #3](https://github.com/Hubujiu/OpenSha/pull/3)，`29084a08e9402f9ea2e4f8d3eda649a6f729f5f2` | 复用9张运行贴图、5张母稿和响应式组件，保留现有业务流程 |
| 第五稿牌桌 | main 中已有的独立 Paper 组件 | 接入真实手牌与座位的公开数据，保留交互、真实素材与身份可见边界 |
| Studio 重绘 | [原 PR #5](https://github.com/Hubujiu/OpenSha/pull/5) 后已在 main 的21张 PNG | 新增可见图鉴、精确版别和来源展示，不更改原评审与使用状态 |
| B01 原创立绘 | [原 PR #7](https://github.com/Hubujiu/OpenSha/pull/7)，`934944d798fdde58328caa35fea0d5584272c7ec` | 找回4张母稿、8张人物/纸底层、4张卡位预览，图鉴可查看母稿与分层 |
| 既有原创试音 | [PR #21](https://github.com/Hubujiu/OpenSha/pull/21)、[PR #22](https://github.com/Hubujiu/OpenSha/pull/22) | 找回4个版本的34条实际WAV，保留来源、字幕、摘要与待听审状态 |

原54版累计分支的[完整CI](https://github.com/Hubujiu/OpenSha/actions/runs/52202959183)为成功；本次合并后仍必须验证新的整合树，旧结果不代替新验收。

## 数量与玩法边界

产品目录共79个可选版本：25个基础版本、54个新增扩展版本。相同历史人物的不同版本分别计数。扩展版本以现有的一扩展五人场景运行：真人直接选择扩展角色，其他四席使用基础武将AI。未将独立场景成功推断为任意多扩展组合已经验证。

立绘图鉴共有25张合成稿：21张Studio重绘稿和4张B01原创稿，均复用原PNG。B01另有人物层和纸底层。Studio稿保留评审与来源状态；B01的神陆逊、神吕布、神司马懿、神张辽精确版本未列入当前可玩目录，没有借用给普通同名角色。

C11–C13的75条记录中，69条只有本地选稿摘要而没有图像文件，另6条没有选稿；这75条不计入成图。详见[逐项清单](../art-studio/unavailable-selections.csv)。

34条原创试音均核对原交付SHA-256和24kHz单声道PCM16文件头。它们作为真实文件保存，沿用原`approved=false`听审状态；当前未当作已验收配音自动播放。详见[语音成果说明](../media/README.md)。

## 本次修复

- 吴懿：判定阶段响应无懈可击后进入出牌阶段，保留奔袭本回合累计次数。
- 陈群：重铸支付不再误计为弃置锦囊；同一次结算中真正的弃牌仍接受原校验。宿主与 Lean 同步修正。
- 长局恢复：存档每32个动作让出一次事件循环，复用同一逐动作与规范性检查，全部成功后才发布局面；避免836步长局在单次同步执行预算内中断。
- 展示：纸面竖排姓名的断行保留完整人物名称；窄屏选将列表按实际可用宽度排列。

## 本次整合验证与下载

整合 [PR #225](https://github.com/Hubujiu/OpenSha/pull/225) 已合入 main，功能合并提交为 [`3bcff83ef952684d2b3b92e5cd1461bc581fd378`](https://github.com/Hubujiu/OpenSha/commit/3bcff83ef952684d2b3b92e5cd1461bc581fd378)。

| 对应关系 | 标识 |
| --- | --- |
| PR 功能提交 | `db02d9966315ac472d72ccd99b726d1ab0a9b011` |
| CI 实际检出的 PR 合并提交 | `32fbe110e6debbfdb7787711e14bc7bcc66dbeec` |
| CI 构建和功能合入 main 的相同文件树 | `ce257fe289fb8d17c78b68adffc328aa21f8fab2` |
| 完整 CI | [运行 52247829468：成功](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468) |
| 原始测试与素材报告 | [opensha-review](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468/artifacts/18030374789) |

后续交付文档更新不改变应用代码和素材。下载包中的 `build.json` 记录上述 CI 实际源码提交与文件树，避免把 PR 头、CI 临时合并提交和最终 main 合并提交混为同一个 Git 对象。

| 检查 | 结果与范围 |
| --- | --- |
| 全库类型与 headless 回归 | 1045/1045 通过，0 失败、0 跳过 |
| 产品武将目录 | 79 个版本的实际选择与恢复、54 个扩展版本的普通 AI 完整终局与恢复均通过；包含在全库回归内 |
| Lean 与正反回放 | 完整检查通过；审计 2578 条定理声明，包含生成引理；吴懿、陈群修复及历史回放兼容检查通过 |
| 实际 Windows 完整对局 | 基础五人局 1/1、指定扩展武将保存/冷恢复/终局 1/1，全部通过 |
| 实际浏览器完整对局 | 基础五人局 1/1、指定扩展武将保存/冷恢复/终局 1/1，全部通过 |
| App 与选将流程 | App 14/14、HeroSelection 5/5；覆盖旧档保护、取消、重新开局与窄屏 |
| 长局恢复 | 本地 4 个并发实例，各完成 836 步对局与精确恢复；同一校验器分块执行，保留规则及规范性检查 |
| 存档回归 | 5/5，通过同步/异步完整状态相等、让出事件循环、分块后非法命令仍拒绝等检查 |
| 素材 | 18/18 工具测试；37 个原 PNG 文件完整性通过，9 张启动贴图重印与既有成品逐字节相同；34 条候选试音按原摘要与文件头核对 |
| 真实 Web 三种窗口 | 1280×720、390×844、844×390 均通过；实际进入启动页、79 版本选将、25 张立绘馆与五人牌桌 |
| 实际静态 Web 包 | 79 个唯一武将选项、25 张立绘及 8 个 B01 分层全部打开；76 次图片请求无 404，浏览器无未捕获异常 |
| 打包与源码一致性 | Windows、Web 与对应源码均从本次成功 CI 的同一文件树生成；源码未被验证或打包过程改写 |

本地静态包实测基于 `055617dcefa56785404ee1ffd73184a4ffde0351`、树 `14bef042c1d58143140a13048e7cbd38a0c63c2a`。其后两次提交调整整局回归调度、历史驱动输出标签及 CI 执行顺序，应用代码及素材没有变化。最终交付包以成功 CI 的构建清单为准。

这些检查验证当前实现与所列场景，不代表已经证明全部 Noname 武将等价或任意多个扩展版本混搭正确。

### 下载与启动

| 产物 | 用法 |
| --- | --- |
| [opensha-five-player-windows](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468/artifacts/18032210422) | 完整解压后运行 `OpenSha.exe`，保留旁边的 `nsh` 目录；无需安装开发工具链 |
| [opensha-five-player-web](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468/artifacts/18032355169) | 解压后在目录执行 `python -m http.server 8080`，访问 `http://localhost:8080` |
| [opensha-five-player-source](https://github.com/Hubujiu/OpenSha/actions/runs/52247829468/artifacts/18030738942) | 同一提交的完整源码、许可与构建清单 |

便携包中的 `build.json` 还记录 25+54 武将数量、21+4 立绘数量、五人模式和固定 NSH 版本。下载 Actions Artifacts 需要登录 GitHub；三个交付产物保留 14 天，报告保留 7 天。源码和整合结果保存在 main，之后可按固定工具链重新构建。这是开发试玩构建，未创建新 Release。

## 后续

后续从统一main补新武将和修复实际游玩问题。旧实验分支留作来源追溯，已有可用成果不再以仅归档代替实际接入。
