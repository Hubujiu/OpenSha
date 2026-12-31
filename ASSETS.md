# 许可与署名

OpenSha 的程序、构建脚本和 Lean 源码的现行项目许可为 [GNU General Public License v3.0 only（GPL-3.0-only）](LICENSE)，适用于有权依 GPLv3 分发的项目代码及其组合程序，不自动重新授权第三方素材。项目原创的美术与音效采用 [Creative Commons 署名 4.0 国际](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，仓库附有[许可全文](LICENSES/CC-BY-4.0.txt)。

## 代码许可迁移与分发

- 本次迁移保留[此前 MIT 许可全文及版权署名](LICENSES/MIT.txt)。此前已按 MIT 发布的代码和文档仍可依原 MIT 授权取得和使用；本次迁移不撤回旧授权，也不更改历史提交或贡献者署名。含 MIT 代码的 GPLv3 组合程序应继续保留原 MIT 版权和许可通知。
- 除已有明确独立授权的材料外，迁移后的新增项目代码采用 GPL-3.0-only（仅第 3 版，不默认授权后续版本）。
- 分发 GPLv3 覆盖的程序（包括修改版和二进制版）时，按 GPLv3 保留相应版权、许可及修改通知，提供许可文本，并按相应条款向接收者提供对应源码或符合许可要求的获取方式。独立作品、素材、依赖和其他第三方内容的许可各自保留；合并、链接或重新分发前应先审核兼容性与权利来源。
- 项目许可不赋予任何未获授权第三方实现、音频或插画的分发权。未来引入第三方代码应记录明确版本和许可来源、原版权与修改记录，并另行核对额外声明及许可兼容性。

## 素材范围

- 原创插画、纸纹、图标、纹理、样牌和预览图包括 `art/` 中的图像、`style-review/masters/`、`style-review/assets/`、美术 skill 中的参考图，以及根目录的宴饮图、标题和开始按钮图。
- `art/sfx/` 存放原创短音效，`art/voice/` 存放普通话装备语音，`art/music/` 存放原创配乐《江雾》和《渡阵》。
- 图像和声音的创作使用了生成式工具。第五稿的图像母稿用内置 ImageGen 制作，[提示词记录](style-review/prompts.json)与制版脚本分开存放。短音效、语音和配乐由 Sound 生成后剪辑、调整响度并导出。运行时直接使用仓库里的成品，无需生成服务。新音频的[处理脚本](tools/sound.mjs)和[资源索引](art/score.ts)随代码维护，私有声线和母带未随仓库分发。
- 水墨启动页的三幅临江图、「江山弈」题字和朱砂笔触复用 [PR #3](https://github.com/Hubujiu/OpenSha/pull/3) 已有的 ImageGen 成稿。[母稿与提示词](style-review/masters/opening/prompts.json)和[字版导出脚本](tools/art/opening.mjs)随项目提供。按钮、声音纸印和「三国」印使用下方列出的 Ma Shan Zheng 字形。本次接入没有重新生成图像或音频。

可按以下示例注明来源，并根据实际情况说明修改。

> 《OpenSha · 江山弈》美术与音效，Hubujiu 和 OpenSha 贡献者，[项目链接](https://github.com/Hubujiu/OpenSha)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本版本已调整裁切与音量。

### 武将原创试音

恢复原 [PR #21](https://github.com/Hubujiu/OpenSha/pull/21) 与 [PR #22](https://github.com/Hubujiu/OpenSha/pull/22) 已生成的 34 条 WAV，版本为王濬、羊祜、界周仓、界张嶷。沿用原交付中 Sound 原创虚构普通话声线、CC BY 4.0 的记录和项目署名；未添加外部游戏录音，未重新生成声音。原文件保留在 `art/voice/hero/`；逐条字幕、摘要和授权记录链接见[语音清单](docs/media/voice-candidates.json)。文件仍处于待听审状态，不把取回文件视为正式录音验收。

### B01 武将立绘

从 [PR #7 的原始提交 `934944d798fdde58328caa35fea0d5584272c7ec`](https://github.com/Hubujiu/OpenSha/commit/934944d798fdde58328caa35fea0d5584272c7ec) 恢复神陆逊、神吕布、神司马懿、神张辽经典版的 4 张母稿、8 张人物/纸底层及 4 张卡位预览，保留原文件字节。这批人物按 B01 文字工单由 Codex / OpenAI ImageGen 制作，图鉴只核对页名、版本与武将包，未取用图鉴插图；纸底沿用 OpenSha 第五稿纸纹。

沿用该提交已有的 **CC BY 4.0** 素材登记，署名为「OpenSha 贡献者（人物由 Codex / OpenAI ImageGen 生成，纸纹来自 OpenSha 第五稿）」。原制作包含等比缩放透明人物、裁切既有纸纹、合成无字母稿和缩小卡位，本次未再次改图。它们只在独立评审入口 `tests/Studio.tsx` 作为原创候审稿展示，可切换合成稿、人物层和纸底层；尚不宣称美术验收完成。对应武将版本尚未在当前可玩选择中开放，因此没有借用于普通同名武将。

逐文件提交、blob、SHA-256 与许可见 [B01 来源登记](art/b01-records.ts)，历史制作与验收状态见 [B01 交付记录](docs/tasks/hero-portraits/deliveries/B01-codex.csv)。

## 第三方内容

[Studio 图鉴转绘](docs/art-studio/README.md)和美术 skill 中的 `studio-sun.png`、`breakout-preview.png` 是参考既有形象制作的评审样图，不列入上述原创素材授权范围。原画与角色设计的权利归各自权利人。现有 21 张选稿只在独立评审入口 `tests/Studio.tsx` 展示，保留版本、原画师、出处和待核状态；未替换对局立绘，也未据此取得或声明新的改编、分发许可。正式采用前仍需另行核对授权。

独立测试入口的评审页直接引用 `docs/art-studio/portraits/` 中原有 PNG，没有重绘、换脸、裁切或重新署名。[逐图来源登记](art/studio-records.ts)记录原始提交、Git blob、SHA-256、图鉴出处及提示词路径；[整合说明与缺文件清单](docs/art-studio/runtime-review.md)区分已可见的 21 张文件与只有本地选稿摘要的后续批次。

制版用字形分别来自 [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) 与 [ZCOOL XiaoWei](https://github.com/googlefonts/zcool-xiaowei)，字体软件沿用 SIL Open Font License 1.1。保留了 [Ma Shan Zheng 声明](LICENSES/mashanzheng-OFL.txt)与 [ZCOOL XiaoWei 声明](LICENSES/zcoolxiaowei-OFL.txt)。应用没有内嵌这两套完整字体。

第三方框架、工具及依赖各自沿用原许可。上述授权范围只涵盖贡献者有权授权的内容。未收录商业游戏的参考截图，第三方商标与原作素材不在本项目授权范围内。
