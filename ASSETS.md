# 许可与署名

OpenSha 的程序、构建脚本和 Lean 源码采用 [MIT](LICENSE)。项目原创的美术与音效采用 [Creative Commons 署名 4.0 国际](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，仓库附有[许可全文](LICENSES/CC-BY-4.0.txt)。

## 素材范围

- 原创插画、纸纹、图标、纹理、样牌和预览图包括 `art/` 中的图像、`style-review/masters/`、`style-review/assets/`、美术 skill 中的参考图，以及根目录的宴饮图、标题和开始按钮图。
- `art/sfx/` 存放原创短音效。
- 图像和声音的创作使用了生成式工具。第五稿的图像母稿用内置 ImageGen 制作，[提示词记录](style-review/prompts.json)与制版脚本分开存放。短音效由 Sound 生成后剪辑、调整响度并导出。游戏运行时无需这些服务。

可按以下示例注明来源，并根据实际情况说明修改。

> 《OpenSha · 江山弈》美术与音效，Hubujiu 和 OpenSha 贡献者，[项目链接](https://github.com/Hubujiu/OpenSha)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本版本已调整裁切与音量。

### B01 武将立绘

神陆逊、神吕布、神司马懿、神张辽的经典版人物由 OpenSha 贡献流程中的 Codex 使用 OpenAI ImageGen 根据 [B01 文字工单](docs/tasks/hero-portraits/batches/B01.csv) 制作。图鉴只用于核对页名、版本和所属武将包。图层使用原创输出和仓库第五稿纸纹，未取用图鉴插图。

四幅候审稿按项目原创素材的 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 记录，署名为「OpenSha 贡献者（人物由 Codex / OpenAI ImageGen 生成，纸纹来自 OpenSha 第五稿）」。制作时等比缩放透明人物、裁切既有纸纹并合成无字母稿，再按实战卡位缩小。发布前须按任务书进行美术和权利复核。逐图版本与交付链接见 [B01 交付记录](docs/tasks/hero-portraits/deliveries/B01-codex.csv)。

## 第三方内容

制版用字形分别来自 [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) 与 [ZCOOL XiaoWei](https://github.com/googlefonts/zcool-xiaowei)，字体软件沿用 SIL Open Font License 1.1。保留了 [Ma Shan Zheng 声明](LICENSES/mashanzheng-OFL.txt)与 [ZCOOL XiaoWei 声明](LICENSES/zcoolxiaowei-OFL.txt)。应用没有内嵌这两套完整字体。

第三方框架、工具及依赖各自沿用原许可。上述授权范围只涵盖贡献者有权授权的内容。未收录商业游戏的参考截图，第三方商标与原作素材不在本项目授权范围内。
