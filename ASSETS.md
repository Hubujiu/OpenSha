# 许可与署名

OpenSha 的程序、构建脚本和 Lean 源码的现行项目许可为 [GNU General Public License v3.0 only（GPL-3.0-only）](LICENSE)，适用于有权依 GPLv3 分发的项目代码及其组合程序，不自动重新授权第三方素材。项目原创的美术与音效采用 [Creative Commons 署名 4.0 国际](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，仓库附有[许可全文](LICENSES/CC-BY-4.0.txt)。

## 代码许可迁移与分发

- 本次迁移保留[此前 MIT 许可全文及版权署名](LICENSES/MIT.txt)。此前已按 MIT 发布的代码和文档仍可依原 MIT 授权取得和使用；本次迁移不撤回旧授权，也不更改历史提交或贡献者署名。含 MIT 代码的 GPLv3 组合程序应继续保留原 MIT 版权和许可通知。
- 除已有明确独立授权的材料外，迁移后的新增项目代码采用 GPL-3.0-only（仅第 3 版，不默认授权后续版本）。
- 分发 GPLv3 覆盖的程序（包括修改版和二进制版）时，按 GPLv3 保留相应版权、许可及修改通知，提供许可文本，并按相应条款向接收者提供对应源码或符合许可要求的获取方式。独立作品、素材、依赖和其他第三方内容的许可各自保留；合并、链接或重新分发前应先审核兼容性与权利来源。
- 本次仅变更项目许可及声明，不导入 Noname 或其他第三方实现、音频、插画，也不赋予任何未获授权素材的分发权。未来引入第三方代码应记录明确版本和许可来源、原版权与修改记录，并另行核对额外声明及许可兼容性。

## 素材范围

- 原创插画、纸纹、图标、纹理、样牌和预览图包括 `art/` 中的图像、`style-review/masters/`、`style-review/assets/`、美术 skill 中的参考图，以及根目录的宴饮图、标题和开始按钮图。
- `art/sfx/` 存放原创短音效，`art/voice/` 存放普通话装备语音，`art/music/` 存放原创配乐《江雾》和《渡阵》。
- 图像和声音的创作使用了生成式工具。第五稿的图像母稿用内置 ImageGen 制作，[提示词记录](style-review/prompts.json)与制版脚本分开存放。短音效、语音和配乐由 Sound 生成后剪辑、调整响度并导出。运行时直接使用仓库里的成品，无需生成服务。新音频的[处理脚本](tools/sound.mjs)和[资源索引](art/score.ts)随代码维护，私有声线和母带未随仓库分发。

可按以下示例注明来源，并根据实际情况说明修改。

> 《OpenSha · 江山弈》美术与音效，Hubujiu 和 OpenSha 贡献者，[项目链接](https://github.com/Hubujiu/OpenSha)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本版本已调整裁切与音量。

## 第三方内容

[Studio 图鉴转绘](docs/art-studio/README.md)和美术 skill 中的 `studio-sun.png`、`breakout-preview.png` 是参考既有形象制作的评审样图，不列入上述原创素材授权范围。原画与角色设计的权利归各自权利人。样图未接入游戏，使用前需另行核对授权。

制版用字形分别来自 [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) 与 [ZCOOL XiaoWei](https://github.com/googlefonts/zcool-xiaowei)，字体软件沿用 SIL Open Font License 1.1。保留了 [Ma Shan Zheng 声明](LICENSES/mashanzheng-OFL.txt)与 [ZCOOL XiaoWei 声明](LICENSES/zcoolxiaowei-OFL.txt)。应用没有内嵌这两套完整字体。

第三方框架、工具及依赖各自沿用原许可。上述授权范围只涵盖贡献者有权授权的内容。未收录商业游戏的参考截图，第三方商标与原作素材不在本项目授权范围内。
