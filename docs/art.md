# 武将立绘与纸牌制版

武将立绘默认使用 [Studio 制图流程](../.agents/skills/opensha-art/references/studio.md)和[孙尚香疾跑定稿](../.agents/skills/opensha-art/references/studio-sun.png)。试画记录见 [Studio 交接](art-studio/HANDOFF.md)和[图鉴试稿目录](art-studio/README.md)。

## 第五稿纸牌布局

以下截图供核对纸底、卡位和状态组件。武将画风以 Studio 定稿为准。

使用 `nsh run Paper.tsx` 进入独立样牌。对局页可点中间的夏侯惇切换护甲，点装备读取名称与作用。在纸牌原样页可切换点数花色、查看原画或缩到 112×160。拆层页能分别开关 15 个武将图层和 7 个手牌图层。这里的演示局面与真实存档隔离。

![纸牌基座、雷杀和夏侯惇](../.agents/skills/opensha-art/references/layout/stock.webp)
![未公开、忠臣和虎队的印签细节](../.agents/skills/opensha-art/references/layout/impressions.webp)

## 加一张牌或一名武将

1. 读 [opensha-art](../.agents/skills/opensha-art/SKILL.md)。为武将记录骨相、体型、动作、配色及与最近似角色的差异。对照姓名遮挡后的剪影。原型 25 人中只有夏侯惇经过这一版的审查。
2. 交付无字原画。分离身份证明、队伍、势力与战斗状态。用 [project.ts](../ui/paper/project.ts) 从玩家能看的局面填入独立模型。图层不读取完整游戏、存档或事件总线。自然语言效果说明与规则执行分开。
3. 用 [ink.ts](../style-review/ink.ts) 注册资源。角色角印的纸坯、字图和实时投影可分别替换。压印颜色和索引由 [imprints.ts](../style-review/imprints.ts) 定义。对局内的护甲值与防具装备占用不同位置。
4. 对照角色原画与新稿确认人物辨识、动作和武器比例，对照 Studio 定稿检查平滑度、体积和破框。登记资源时另看 CI 的 Studio 对照和来源许可。只有改动布局时才按需在本地查看相关状态。

## 制版

应用直接读取已经提交的 WebP 与 WAV。开发工具用于重印和检查。

```powershell
pnpm --dir tools/art install --frozen-lockfile --ignore-scripts
node tools/art/fonts.mjs
node style-review/paper.mjs --check
```

工具链见 [CI 说明](ci.md)。首次下载的两套字体保存在被忽略的 `.nsh/art-tools`，校验散列后使用。断网时可复用已验证的本地文件。`--check` 在临时路径中重印样牌，逐字节比对全部 19 张纹理，保留已提交版本。需要主动重印时去掉该参数，检查运行资产的差异。完整 SVG、PNG 和桌布展示图输出到仓库旁的 `dist/style-review/v5`。

原型的 [print.mjs](../tools/print.mjs) 与 [foley.mjs](../tools/foley.mjs) 是早期批量制图和剪辑工具，依赖本地源图集与录音卷。仓库提供可运行的原型成品与第五稿制版所用的完整原画。扩展第五稿从独立分层组件开始。

## 色彩、纹理与成本

审查界面的两枚纸坯图复用在各种身份与队伍上，四档字图按屏幕像素密度选择。飞鸟、薄雾和电光用 NSH Canvas 独立叠加。未将逐帧序列或整套字体打进样牌包。19 张纹理与 3 段音效共 638,910 字节。若每张纹理都按 RGBA8 同时解码一份，像素共 16,951,880 字节。这项估算不含渲染器、字体、显存副本和应用其余进程开销。
