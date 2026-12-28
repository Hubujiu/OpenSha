# 许可与署名

OpenSha 的程序、构建脚本和 Lean 源码采用 [MIT](LICENSE)。项目原创的美术与音效采用 [Creative Commons 署名 4.0 国际](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，仓库附有[许可全文](LICENSES/CC-BY-4.0.txt)。

## 素材范围

- 原创插画、纸纹、图标、纹理、样牌和预览图包括 `art/` 中的图像、`style-review/masters/`、`style-review/assets/`、美术 skill 中的参考图，以及根目录的宴饮图、标题和开始按钮图。
- 开场沿用宴饮原画。ImageGen 补绘了 `art/ui/toast-plate.webp` 中的闭眼表情和手臂、发带后方的景物，并绘制了启动键及横竖屏大厅背景 `pavilion.webp`、`pavilion-tall.webp`。模式入口使用项目原有武将图。动画由 [宴饮场景](ui/banquet.tsx) 和 [光尘层](ui/atmosphere.tsx) 实时合成，关闭动效时显示静态原画。
- `art/sfx/` 存放原创短音效，`art/voice/` 存放普通话装备语音，`art/music/` 存放原创配乐《江雾》和《渡阵》。
- 图像和声音的创作使用了生成式工具。第五稿的图像母稿用内置 ImageGen 制作，[提示词记录](style-review/prompts.json)与制版脚本分开存放。短音效、语音和配乐由 Sound 生成后剪辑、调整响度并导出。运行时直接使用仓库里的成品，无需生成服务。新音频的[处理脚本](tools/sound.mjs)和[资源索引](art/score.ts)随代码维护，私有声线和母带未随仓库分发。

可按以下示例注明来源，并根据实际情况说明修改。

> 《OpenSha · 江山弈》美术与音效，Hubujiu 和 OpenSha 贡献者，[项目链接](https://github.com/Hubujiu/OpenSha)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本版本已调整裁切与音量。

## 第三方内容

[Studio 图鉴转绘](docs/art-studio/README.md)和美术 skill 中的 `studio-sun.png`、`breakout-preview.png` 是参考既有形象制作的评审样图，不列入上述原创素材授权范围。原画与角色设计的权利归各自权利人。样图未接入游戏，使用前需另行核对授权。

制版用字形分别来自 [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) 与 [ZCOOL XiaoWei](https://github.com/googlefonts/zcool-xiaowei)，字体软件沿用 SIL Open Font License 1.1。保留了 [Ma Shan Zheng 声明](LICENSES/mashanzheng-OFL.txt)与 [ZCOOL XiaoWei 声明](LICENSES/zcoolxiaowei-OFL.txt)。应用没有内嵌这两套完整字体。

第三方框架、工具及依赖各自沿用原许可。上述授权范围只涵盖贡献者有权授权的内容。未收录商业游戏的参考截图，第三方商标与原作素材不在本项目授权范围内。
